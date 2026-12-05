'use strict';

const { listCollections } = require('../models/collection');
const { loadEnvironments, upsertEnvironment, resolveEnvVarsWithVault } = require('../models/env');
const { getCookieHeaderForUrl, storeCookiesFromResponse } = require('../models/cookie');
const { findFolder } = require('../models/tree');
const { executeRequest } = require('./transport/protocol');
const { resolveInheritedAuth } = require('./auth/apply');
const { resolvePemValue } = require('./auth/vault');
const { applyVariables } = require('../models/workspace');

function evalJsonPath(obj, expr) {
  if (obj === null || obj === undefined || !expr) return undefined;
  let cur = obj;
  for (const p of String(expr).replace(/^\$\.?/, '').replace(/\[(\d+)\]/g, '.$1').split('.').filter(Boolean)) {
    if (cur === null || cur === undefined) return undefined;
    cur = cur[p];
  }
  return cur;
}

function runAssertions(assertions = [], res = {}) {
  let json = null;
  try { json = res.isJson ? JSON.parse(res.body) : null; } catch { /* ignore */ }
  return assertions.filter((a) => a && a.enabled !== false).map((a) => {
    const actual = a.type === 'status' ? res.status
      : a.type === 'duration' ? res.durationMs
        : a.type === 'header' ? (res.headers || {})[String(a.target || '').toLowerCase()]
          : (res.isJson ? evalJsonPath(json, a.target) : (a.target ? undefined : res.body));
    const op = a.op || 'eq', exp = a.expected;
    const ok = op === 'exists' ? (actual !== undefined && actual !== null && actual !== '')
      : op === 'eq' ? String(actual ?? '') === String(exp ?? '')
        : op === 'ne' ? String(actual ?? '') !== String(exp ?? '')
          : op === 'contains' ? String(actual ?? '').includes(String(exp ?? ''))
            : op === 'lt' ? (actual !== undefined && actual !== null && actual !== '' && Number.isFinite(Number(actual)) && Number(actual) < Number(exp)) : false;
    return { label: `${a.type}:${a.target || ''} ${op} ${exp ?? ''}`.trim(), ok, actual, expected: exp };
  });
}

function applyExtracts(extracts = [], res = {}, envId = '') {
  const active = extracts.filter((x) => x && x.enabled !== false && x.varName);
  if (!active.length || !envId) return [];
  let json = null;
  try { json = res.isJson ? JSON.parse(res.body) : null; } catch { /* ignore */ }
  const { environments } = loadEnvironments();
  const env = environments.find((e) => e.id === envId);
  if (!env) return [];
  const updated = [];
  for (const ex of active) {
    const val = ex.source === 'header' ? (res.headers || {})[String(ex.path || '').toLowerCase()] : evalJsonPath(json, ex.path);
    if (val === undefined || val === null) continue;
    const strVal = typeof val === 'string' ? val : JSON.stringify(val);
    const row = env.variables.find((v) => v.key === ex.varName);
    if (row) { row.value = strVal; row.extracted = true; }
    else env.variables.push({ key: ex.varName, value: strVal, secret: false, enabled: true, extracted: true });
    updated.push({ key: ex.varName, value: strVal });
  }
  if (updated.length) upsertEnvironment(env);
  return updated;
}

function collectRequests(node, out = []) {
  for (const r of node.requests || []) out.push(r);
  for (const f of node.folders || []) collectRequests(f, out);
  return out;
}

const sleep = (ms) => (ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve());

async function runSingleIteration(queue, col, baseVars, envId, delay) {
  const iterVars = { ...baseVars };
  const iterResults = [];
  for (let idx = 0; idx < queue.length; idx++) {
    const rawReq = queue[idx];
    const reqWithAuth = rawReq.auth && rawReq.auth.type === 'inherit'
      ? resolveInheritedAuth(rawReq, [col], col.id)
      : rawReq;
    const resolved = applyVariables(reqWithAuth, iterVars);
    try {
      if (resolved.options.certPath) resolved.options.cert = await resolvePemValue(resolved.options.certPath);
      if (resolved.options.keyPath) resolved.options.key = await resolvePemValue(resolved.options.keyPath);
      if (resolved.options.useCookies && resolved.url.startsWith('http') && !Object.keys(resolved.headers).some((k) => k.toLowerCase() === 'cookie')) {
        const jarHdr = getCookieHeaderForUrl(resolved.url);
        if (jarHdr) resolved.headers.Cookie = jarHdr;
      }
      const res = await executeRequest(resolved);
      if (resolved.options.useCookies) {
        for (const hop of res.cookieHops || []) if (hop.cookies && hop.cookies.length && String(hop.url || '').startsWith('http')) storeCookiesFromResponse(hop.url, hop.cookies);
        const finalTarget = res.finalUrl || resolved.url;
        if (res.cookies && res.cookies.length && String(finalTarget).startsWith('http')) storeCookiesFromResponse(finalTarget, res.cookies);
      }
      const assertions = runAssertions(rawReq.assertions || [], res);
      if (rawReq.extracts && rawReq.extracts.length) {
        for (const ex of applyExtracts(rawReq.extracts, res, envId)) iterVars[ex.key] = ex.value;
      }
      iterResults.push({ name: rawReq.name, method: rawReq.method, url: resolved.url, status: res.status, durationMs: res.durationMs, ok: res.ok && assertions.every((a) => a.ok), assertions });
    } catch (err) {
      iterResults.push({ name: rawReq.name, method: rawReq.method, url: resolved.url, status: 0, durationMs: 0, ok: false, error: err.message, assertions: [] });
    }
    if (delay > 0 && idx < queue.length - 1) await sleep(delay);
  }
  return iterResults;
}

async function runCollection({ collectionId, folderId = '', envId = '', site = '', domain = '', iterations = 1, concurrency = 1, delayMs = 0 }) {
  const col = listCollections(site).find((c) => c.id === collectionId || c.name === collectionId);
  if (!col) throw new Error('Collection not found');
  const root = folderId ? (findFolder(col, folderId) || {}).folder : col;
  if (!root) throw new Error('Folder not found');
  const queue = collectRequests(root);
  const vars = await resolveEnvVarsWithVault({ envId: envId || undefined, site, domain });
  const effectiveEnvId = envId || loadEnvironments().activeEnvId;
  const iters = Math.min(Math.max(1, Number(iterations) || 1), 20);
  const conc = Math.min(Math.max(1, Number(concurrency) || 1), 10);
  const delay = Math.min(Math.max(0, Number(delayMs) || 0), 10000);
  const results = [], t0 = performance.now();
  for (let i = 0; i < iters; i += conc) {
    const batchCount = Math.min(conc, iters - i);
    const batch = await Promise.all(Array.from({ length: batchCount }, () => runSingleIteration(queue, col, vars, effectiveEnvId, delay)));
    for (const r of batch) results.push(...r);
  }
  const times = results.map((r) => r.durationMs).sort((a, b) => a - b);
  const pct = (p) => times[Math.min(times.length - 1, Math.max(0, Math.ceil((p / 100) * times.length) - 1))] || 0;
  const totalMs = Math.max(1, Math.round(performance.now() - t0));
  return { total: results.length, passed: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length, totalMs, rps: Number(((results.length * 1000) / totalMs).toFixed(2)), p50: pct(50), p95: pct(95), p99: pct(99), results };
}

module.exports = { evalJsonPath, runAssertions, applyExtracts, runCollection };