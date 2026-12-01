'use strict';

const { normalizeEnvironment } = require('./workspace');
const { readJson, writeJson } = require('./storage');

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

module.exports = {
  loadEnvironments,
  upsertEnvironment,
  deleteEnvironment,
  setActiveEnvironment
};
