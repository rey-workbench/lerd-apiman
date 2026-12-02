'use strict';

const { listCollections } = require('../models/collection');
const { loadEnvironments, upsertEnvironment, resolveEnvVarsWithVault } = require('../models/env');
const { findFolder } = require('../models/tree');
const { executeRequest } = require('./transport/protocol');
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
    const actual = a.type === 'status' ? res.status : a.type === 'duration' ? res.durationMs
      : a.type === 'header' ? (res.headers || {})[String(a.target || '').toLowerCase()] : evalJsonPath(json, a.target);
    const op = a.op || 'eq', exp = a.expected;
    const ok = op === 'exists' ? (actual !== undefined && actual !== null && actual !== '')
      : op === 'eq' ? String(actual ?? '') === String(exp ?? '')
      : op === 'ne' ? String(actual ?? '') !== String(exp ?? '')
      : op === 'contains' ? String(actual ?? '').includes(String(exp ?? ''))
      : op === 'lt' ? Number(actual) < Number(exp) : false;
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

async function runCollection({ collectionId, folderId = '', envId = '', site = '', domain = '', iterations = 1, concurrency = 1 }) {
  const col = listCollections(site).find((c) => c.id === collectionId || c.name === collectionId);
  if (!col) throw new Error('Collection not found');
  const root = folderId ? (findFolder(col, folderId) || {}).folder : col;
  if (!root) throw new Error('Folder not found');
  const queue = collectRequests(root);
  const vars = await resolveEnvVarsWithVault({ envId: envId || undefined, site, domain });
  const jobs = [], iters = Math.min(Math.max(1, Number(iterations) || 1), 20);
  for (let i = 0; i < iters; i++) for (const r of queue) jobs.push(r);
  const results = [], conc = Math.min(Math.max(1, Number(concurrency) || 1), 10), t0 = performance.now();
  for (let i = 0; i < jobs.length; i += conc) {
    results.push(...await Promise.all(jobs.slice(i, i + conc).map(async (r) => {
      const resolved = applyVariables(r, vars);
      try {
        const res = await executeRequest(resolved);
        const assertions = runAssertions(r.assertions || [], res);
        return { name: r.name, method: r.method, url: resolved.url, status: res.status, durationMs: res.durationMs, ok: res.ok && assertions.every((a) => a.ok), assertions };
      } catch (err) {
        return { name: r.name, method: r.method, url: resolved.url, status: 0, durationMs: 0, ok: false, error: err.message, assertions: [] };
      }
    })));
  }
  const times = results.map((r) => r.durationMs).sort((a, b) => a - b);
  const pct = (p) => times[Math.min(times.length - 1, Math.floor((p / 100) * times.length))] || 0;
  const totalMs = Math.max(1, Math.round(performance.now() - t0));
  return { total: results.length, passed: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length, totalMs, rps: Number(((results.length * 1000) / totalMs).toFixed(2)), p50: pct(50), p95: pct(95), p99: pct(99), results };
}

module.exports = { evalJsonPath, runAssertions, applyExtracts, runCollection };