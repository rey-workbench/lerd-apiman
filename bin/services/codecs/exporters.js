'use strict';

const { loadStore, saveStore, readJson, writeJson } = require('../../models/storage');
const { loadEnvironments, upsertEnvironment, setActiveEnvironment } = require('../../models/env');
const { savePrefs } = require('../../models/history');
const { countRequests } = require('../../models/tree');
const { stripImportedLocalPaths } = require('./autoDetect');

function toMarkdownDocs(col) {
  const lines = [`# ${col.name}`, '', `Total requests: ${countRequests(col)}`, ''];
  const dumpReq = (r, prefix = '') => {
    lines.push(`### ${prefix}${r.method} \`${r.url}\` — ${r.name}`);
    if (r.notes) lines.push('', r.notes);
    if (Object.keys(r.headers || {}).length) {
      lines.push('', '**Headers:**', ...Object.entries(r.headers).map(([k, v]) => `- \`${k}\`: \`${v}\``));
    }
    if (r.body) lines.push('', '```json', r.body, '```');
    lines.push('');
  };
  for (const r of col.requests || []) dumpReq(r);
  const walk = (f, depth = '') => {
    const title = depth ? `${depth} / ${f.name}` : f.name;
    lines.push(`## ${title}`, '');
    for (const r of f.requests || []) dumpReq(r);
    for (const sf of f.folders || []) walk(sf, title);
  };
  for (const f of col.folders || []) walk(f);
  return lines.join('\n');
}

function exportWorkspaceBackup() {
  return {
    apimanBackup: 1,
    exportedAt: new Date().toISOString(),
    ...loadStore(),
    ...loadEnvironments(),
    cookies: readJson('cookies.json', { cookies: [] }).cookies || [],
    prefs: readJson('prefs.json', {})
  };
}

function importWorkspaceBackup(bundle, { trusted = false } = {}) {
  const data = typeof bundle === 'string' ? JSON.parse(bundle) : bundle;
  if (Array.isArray(data.collections)) saveStore({ collections: data.collections.map((c) => stripImportedLocalPaths(c)) });
  if (Array.isArray(data.environments)) {
    for (const env of data.environments) upsertEnvironment(trusted ? env : { ...env, imported: true });
  }
  if (typeof data.activeEnvId === 'string' && data.activeEnvId) setActiveEnvironment(data.activeEnvId);
  if (data.prefs && typeof data.prefs === 'object') savePrefs(data.prefs);
  if (Array.isArray(data.cookies)) {
    const validCookies = data.cookies
      .filter((c) => c && typeof c.domain === 'string' && typeof c.name === 'string' && typeof c.value === 'string')
      .slice(-200);
    writeJson('cookies.json', { cookies: validCookies });
  }
  return { ok: true, collections: (data.collections || []).length, environments: (data.environments || []).length };
}

function toOpenApi(col) {
  const paths = {};
  const addReq = (r, tag) => {
    let p = '/';
    try {
      const normalized = String(r.url || '').replace(/^\{\{[^}]+\}\}/, 'https://api.test').replace(/\{\{([^}]+)\}\}/g, '{$1}');
      p = new URL(normalized, 'https://api.test').pathname || '/';
    } catch { /* ignore */ }
    if (!paths[p]) paths[p] = {};
    paths[p][(r.method || 'GET').toLowerCase()] = {
      summary: r.name,
      ...(tag ? { tags: [tag] } : {}),
      responses: { '200': { description: 'OK' } }
    };
  };
  for (const r of col.requests || []) addReq(r, '');
  const walk = (f) => { for (const r of f.requests || []) addReq(r, f.name); for (const sf of f.folders || []) walk(sf); };
  for (const f of col.folders || []) walk(f);
  return { openapi: '3.0.3', info: { title: col.name, version: '1.0.0' }, paths };
}

module.exports = { toMarkdownDocs, toOpenApi, exportWorkspaceBackup, importWorkspaceBackup };