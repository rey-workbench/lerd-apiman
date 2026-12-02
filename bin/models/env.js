'use strict';

const { normalizeEnvironment } = require('./workspace');
const { readJson, writeJson } = require('./storage');
const { resolveVaultDeep } = require('../services/auth/vault');

function loadEnvironments() {
  const parsed = readJson('environments.json', { activeEnvId: '', environments: [] });
  const environments = Array.isArray(parsed.environments) ? parsed.environments.map(normalizeEnvironment) : [];
  const activeEnvId = environments.some((e) => e.id === parsed.activeEnvId) ? parsed.activeEnvId : '';
  return { activeEnvId, environments };
}

function saveEnvironments(state) {
  writeJson('environments.json', {
    activeEnvId: state.activeEnvId || '',
    environments: (state.environments || []).map(normalizeEnvironment)
  });
}

function upsertEnvironment(env) {
  const state = loadEnvironments();
  const norm = normalizeEnvironment(env);
  const idx = state.environments.findIndex((e) => e.id === norm.id);
  if (idx >= 0) state.environments[idx] = norm;
  else state.environments.push(norm);
  saveEnvironments(state);
  return state;
}

function deleteEnvironment(id) {
  const state = loadEnvironments();
  state.environments = state.environments.filter((e) => e.id !== id);
  if (state.activeEnvId === id) state.activeEnvId = '';
  saveEnvironments(state);
  return state;
}

function setActiveEnvironment(id) {
  const state = loadEnvironments();
  state.activeEnvId = state.environments.some((e) => e.id === id) ? id : '';
  saveEnvironments(state);
  return state;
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

async function resolveEnvVarsWithVault({ envId, site = '', domain = '' } = {}) {
  const { activeEnvId, environments } = loadEnvironments();
  const targetId = envId !== undefined ? envId : activeEnvId;
  const env = environments.find((e) => e.id === targetId);
  const vars = resolveEnvVars({ envId, site, domain });
  if (!env || env.imported) return vars;
  const extracted = new Set(env.variables.filter((v) => v.extracted).map((v) => v.key));
  const out = { ...vars };
  for (const [k, v] of Object.entries(vars)) if (!extracted.has(k)) out[k] = await resolveVaultDeep(v);
  return out;
}

module.exports = {
  loadEnvironments,
  upsertEnvironment,
  deleteEnvironment,
  setActiveEnvironment,
  resolveEnvVars,
  resolveEnvVarsWithVault
};
