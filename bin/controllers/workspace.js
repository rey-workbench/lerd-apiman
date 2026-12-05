'use strict';

const { normalizeRequest, isLocalTlsUrl } = require('../models/requestSchema');
const { applyVariables } = require('../models/workspace');
const { listCollections } = require('../models/collection');
const { saveExample } = require('../models/request');
const { loadEnvironments, upsertEnvironment, deleteEnvironment, setActiveEnvironment, resolveEnvVarsWithVault } = require('../models/env');
const { loadHistory, addHistoryEntry, loadPrefs, savePrefs } = require('../models/history');
const { loadJar, storeCookiesFromResponse, getCookieHeaderForUrl, clearCookies } = require('../models/cookie');
const { executeRequest } = require('../services/transport/protocol');
const { executeNodeHttp } = require('../services/transport/nodeHttp');
const { fetchOAuth2Token } = require('../services/auth/signer');
const { fetchGcpToken } = require('../services/auth/cloud');
const { resolveInheritedAuth } = require('../services/auth/apply');
const { resolvePemValue } = require('../services/auth/vault');
const { runAssertions, applyExtracts } = require('../services/runner');

function getWorkspaceState(site = '') {
  const { activeEnvId, environments } = loadEnvironments();
  return {
    collections: listCollections(site),
    environments,
    activeEnvId,
    history: loadHistory(site),
    prefs: loadPrefs(),
    site
  };
}

async function runRequest(payload) {
  const { envId, site = '', domain = '', collectionId = '' } = payload || {};
  const rawTemplate = normalizeRequest(payload && payload.request ? payload.request : payload);
  const templateReq = rawTemplate.auth && rawTemplate.auth.type === 'inherit'
    ? resolveInheritedAuth(rawTemplate, listCollections(site), collectionId)
    : rawTemplate;
  const vars = await resolveEnvVarsWithVault({
    envId,
    site: site || process.env.LERD_SITE || '',
    domain: domain || process.env.LERD_DOMAIN || ''
  });
  const resolvedReq = applyVariables(templateReq, vars);
  if (resolvedReq.options.certPath) resolvedReq.options.cert = await resolvePemValue(resolvedReq.options.certPath);
  if (resolvedReq.options.keyPath) resolvedReq.options.key = await resolvePemValue(resolvedReq.options.keyPath);
  if (resolvedReq.options.useCookies && resolvedReq.url.startsWith('http') && !Object.keys(resolvedReq.headers).some((k) => k.toLowerCase() === 'cookie')) {
    const jarHdr = getCookieHeaderForUrl(resolvedReq.url);
    if (jarHdr) resolvedReq.headers.Cookie = jarHdr;
  }
  const res = await executeRequest(resolvedReq);
  if (resolvedReq.options.useCookies) {
    for (const hop of res.cookieHops || []) {
      if (hop.cookies && hop.cookies.length && String(hop.url || '').startsWith('http')) {
        storeCookiesFromResponse(hop.url, hop.cookies);
      }
    }
    const finalTarget = res.finalUrl || resolvedReq.url;
    if (res.cookies && res.cookies.length && String(finalTarget).startsWith('http')) {
      storeCookiesFromResponse(finalTarget, res.cookies);
    }
  }
  const assertions = runAssertions(templateReq.assertions, res);
  const extracted = templateReq.extracts && templateReq.extracts.length
    ? applyExtracts(templateReq.extracts, res, envId || loadEnvironments().activeEnvId)
    : [];
  const historyEntry = addHistoryEntry({
    site: site || process.env.LERD_SITE || '', protocol: resolvedReq.protocol,
    method: resolvedReq.protocol === 'graphql' ? 'POST' : resolvedReq.method, url: resolvedReq.url,
    status: res.status, statusText: res.statusText, durationMs: res.durationMs, size: res.size, ok: res.ok, request: templateReq
  });
  if (payload && payload.saveExampleName && collectionId && templateReq.id) {
    try { saveExample({ collectionId, requestId: templateReq.id, example: { name: payload.saveExampleName, status: res.status, statusText: res.statusText, contentType: res.contentType, headers: res.headers, body: res.body, durationMs: res.durationMs } }); } catch { /* ignore if unsaved */ }
  }
  return { ...res, assertions, extracted, historyEntry };
}

function handleEnv(payload = {}) {
  const { action = 'list', env, id } = payload;
  if (action === 'upsert') return upsertEnvironment(env || payload);
  if (action === 'delete') return deleteEnvironment(id);
  if (action === 'activate') return setActiveEnvironment(id || '');
  return loadEnvironments();
}

function handleCookies(payload = {}) {
  if (payload.action === 'clear') return { cookies: clearCookies(payload.domain || '') };
  return { cookies: loadJar() };
}

function handlePrefs(payload = {}) { return savePrefs(payload); }

async function handleAuthFetch(payload = {}) {
  const auth = payload.auth || payload;
  const insecure = payload.insecure !== undefined ? Boolean(payload.insecure) : isLocalTlsUrl(auth.tokenUrl || '');
  const execFn = (u, i) => executeNodeHttp(u, i, { timeoutMs: 20000, followRedirects: true, insecure });
  if (auth.type === 'gcp') return fetchGcpToken(auth, execFn);
  return fetchOAuth2Token(auth, execFn);
}

module.exports = { getWorkspaceState, runRequest, handleEnv, handlePrefs, handleAuthFetch, handleCookies };
