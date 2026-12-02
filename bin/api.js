#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const { getWorkspaceState, runRequest, handleEnv, handlePrefs, handleAuthFetch, handleCookies } = require('./controllers/workspace');
const { handleSave, handleDelete, handleImport, handleExport, handleGithub } = require('./controllers/collection');
const { runCollection } = require('./services/runner');
const { listLocalTargets } = require('./services/lerd');
const { exportWorkspaceBackup, importWorkspaceBackup } = require('./services/codecs/exporters');
const { isProcPath } = require('./services/auth/vault');

async function dispatch(action, { body = {}, query = new URLSearchParams(), site = '' } = {}) {
  if (action === 'list') return getWorkspaceState(site);
  if (action === 'send') return runRequest({ ...body, site });
  if (action === 'save') return handleSave({ ...body, site });
  if (action === 'delete') return handleDelete({ ...body, site });
  if (action === 'import') return handleImport({ ...body, site });
  if (action === 'export') {
    return handleExport({
      collectionId: query.get('collectionId') || body.collectionId,
      requestId: query.get('requestId') || body.requestId,
      format: query.get('format') || body.format || 'postman'
    });
  }
  if (action === 'github') return handleGithub({ ...body, site });
  if (action === 'env') return handleEnv(body);
  if (action === 'prefs') return handlePrefs(body);
  if (action === 'auth') return handleAuthFetch(body);
  if (action === 'cookies') return handleCookies(body);
  if (action === 'runner') return runCollection({ ...body, site });
  if (action === 'lerd') return listLocalTargets();
  if (action === 'backup') {
    if (body.bundlePath) {
      if (isProcPath(body.bundlePath)) throw new Error('Reading /proc/* is forbidden');
      return importWorkspaceBackup(fs.readFileSync(body.bundlePath, 'utf8'));
    }
    return body.bundle ? importWorkspaceBackup(body.bundle) : exportWorkspaceBackup();
  }
  throw new Error(`Unknown API action: ${action || '(empty)'}`);
}

async function run(action) {
  const raw = fs.readFileSync(0, 'utf8').trim();
  const body = raw ? JSON.parse(raw) : {};
  const query = new URLSearchParams(process.env.LERD_QUERY || '');
  const site = query.get('site') || process.env.LERD_SITE || body.site || '';
  const result = await dispatch(action, { body, query, site });
  process.stdout.write(JSON.stringify(result));
}

function main(action) {
  return run(action).catch((err) => {
    process.stderr.write(err.message || String(err));
    process.exit(1);
  });
}

if (require.main === module) main(process.argv[2]);

module.exports = { dispatch, main };
