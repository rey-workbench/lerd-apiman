'use strict';

const { normalizeRequest } = require('../models/request');
const { applyVariables } = require('../models/workspace');
const { listCollections } = require('../models/collectionModel');
const {
  loadEnvironments,
  upsertEnvironment,
  deleteEnvironment,
  setActiveEnvironment
} = require('../models/envModel');
const { loadHistory, addHistoryEntry, loadPrefs, savePrefs } = require('../models/historyModel');
const { executeRequest } = require('../services/protocolClient');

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

function resolveEnvVars({ envId, site = '', domain = '' } = {}) {
  const vars = {};
  if (site) vars.site = site;
  if (domain) {
    vars.domain = domain;
    vars.base_url = `https://${domain}`;
  }
  const { activeEnvId, environments } = loadEnvironments();
  const targetId = envId !== undefined ? envId : activeEnvId;
  const env = environments.find((e) => e.id === targetId);
  if (env) {
    for (const v of env.variables) {
      if (v.enabled && v.key) vars[v.key] = v.value;
    }
  }
  return vars;
}

async function runRequest(payload) {
  const { envId, site = '', domain = '' } = payload || {};
  const templateReq = normalizeRequest(payload && payload.request ? payload.request : payload);
  const vars = resolveEnvVars({
    envId,
    site: site || process.env.LERD_SITE || '',
    domain: domain || process.env.LERD_DOMAIN || ''
  });
  const resolvedReq = applyVariables(templateReq, vars);
  const res = await executeRequest(resolvedReq);
  const historyEntry = addHistoryEntry({
    site: site || process.env.LERD_SITE || '',
    protocol: resolvedReq.protocol,
    method: resolvedReq.protocol === 'graphql' ? 'POST' : resolvedReq.method,
    url: resolvedReq.url,
    status: res.status,
    statusText: res.statusText,
    durationMs: res.durationMs,
    size: res.size,
    ok: res.ok,
    request: templateReq
  });
  return { ...res, historyEntry };
}

function handleEnv(payload = {}) {
  const { action = 'list', env, id } = payload;
  if (action === 'upsert') return upsertEnvironment(env || payload);
  if (action === 'delete') return deleteEnvironment(id);
  if (action === 'activate') return setActiveEnvironment(id || '');
  return loadEnvironments();
}

function handlePrefs(payload = {}) {
  return savePrefs(payload);
}

module.exports = { getWorkspaceState, runRequest, handleEnv, handlePrefs };
