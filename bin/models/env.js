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

function buildBaseUrl(domain) {
  const d = String(domain || '').trim();
  if (!d) return '';
  if (/^https?:\/\//i.test(d)) return d;
  const host = d.split(':')[0].toLowerCase();
  const scheme = (host === 'localhost' || host.endsWith('.localhost') || host === '127.0.0.1') ? 'http' : 'https';
  return `${scheme}://${d}`;
}

function resolveEnvVars({ envId, site = '', domain = '' } = {}, preloaded) {
  const vars = {};
  if (site) vars.site = site;
  if (domain) {
    vars.domain = domain;
    vars.base_url = buildBaseUrl(domain);
  }
  const { activeEnvId, environments } = preloaded || loadEnvironments();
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
  const loaded = loadEnvironments();
  const targetId = envId !== undefined ? envId : loaded.activeEnvId;
  const env = loaded.environments.find((e) => e.id === targetId);
  const baseVars = {};
  if (site) baseVars.site = site;
  if (domain) {
    baseVars.domain = domain;
    baseVars.base_url = buildBaseUrl(domain);
  }
  if (!env) return baseVars;
  const envVars = {};
  for (const v of env.variables) {
    if (!v.enabled || !v.key) continue;
    envVars[v.key] = (!env.imported && !v.extracted) ? await resolveVaultDeep(v.value) : v.value;
  }
  return { ...baseVars, ...envVars };
}

module.exports = {
  loadEnvironments,
  upsertEnvironment,
  deleteEnvironment,
  setActiveEnvironment,
  resolveEnvVars,
  resolveEnvVarsWithVault
};
