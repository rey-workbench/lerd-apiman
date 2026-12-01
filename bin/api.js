#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const { getWorkspaceState, runRequest, handleEnv, handlePrefs } = require('./controllers/workspaceController');
const { handleSave, handleDelete, handleImport, handleExport, handleGithub } = require('./controllers/collectionController');

async function main() {
  const raw = fs.readFileSync(0, 'utf8').trim();
  const body = raw ? JSON.parse(raw) : {};
  const query = new URLSearchParams(process.env.LERD_QUERY || '');
  const site = query.get('site') || process.env.LERD_SITE || body.site || '';
  const pathArg = (process.env.LERD_API_PATH || query.get('action') || '').replace(/^\/+/, '');
  const action = pathArg || body._action || (process.env.LERD_METHOD === 'GET' ? (query.get('collectionId') ? 'export' : 'list') : '');

  let result;
  if (action === 'list') result = getWorkspaceState(site);
  else if (action === 'send') result = await runRequest({ ...body, site });
  else if (action === 'save') result = handleSave({ ...body, site });
  else if (action === 'delete') result = handleDelete({ ...body, site });
  else if (action === 'import') result = await handleImport({ ...body, site });
  else if (action === 'export') {
    result = handleExport({
      collectionId: query.get('collectionId') || body.collectionId,
      requestId: query.get('requestId') || body.requestId,
      format: query.get('format') || body.format || 'postman'
    });
  } else if (action === 'github') result = await handleGithub({ ...body, site });
  else if (action === 'env') result = handleEnv(body);
  else if (action === 'prefs') result = handlePrefs(body);
  else throw new Error(`Unknown API action: ${action || '(empty)'}`);

  process.stdout.write(JSON.stringify(result));
}

main().catch((err) => {
  process.stderr.write(err.message || String(err));
  process.exit(1);
});
