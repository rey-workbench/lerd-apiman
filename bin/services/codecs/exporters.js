'use strict';

const { loadStore, saveStore, readJson, writeJson } = require('../../models/storage');
const { loadEnvironments, upsertEnvironment } = require('../../models/env');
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

function importWorkspaceBackup(bundle) {
  const data = typeof bundle === 'string' ? JSON.parse(bundle) : bundle;
  if (Array.isArray(data.collections)) saveStore({ collections: data.collections.map((c) => stripImportedLocalPaths(c)) });
  if (Array.isArray(data.environments)) for (const env of data.environments) upsertEnvironment({ ...env, imported: true });
  if (Array.isArray(data.cookies)) writeJson('cookies.json', { cookies: data.cookies });
  return { ok: true, collections: (data.collections || []).length, environments: (data.environments || []).length };
}

function toOpenApi(col) {
  const paths = {};
  const addReq = (r, tag) => {
    let p = '/';
    try { p = new URL(String(r.url || '').replace(/\{\{[^}]+\}\}/g, 'https://api.test')).pathname || '/'; } catch { /* ignore */ }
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