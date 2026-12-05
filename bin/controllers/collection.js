'use strict';

const { normalizeCollection, findRequestInTree, firstRequestInTree } = require('../models/tree');
const { loadStore } = require('../models/storage');
const { upsertCollection, upsertCollectionMeta, upsertFolder, deleteItem } = require('../models/collection');
const { upsertRequest, duplicateRequest, saveExample, deleteExample } = require('../models/request');
const { clearHistory } = require('../models/history');
const { parseBru } = require('../services/codecs/bru/parser');
const { toBru } = require('../services/codecs/bru/serializer');
const { parsePostman } = require('../services/codecs/postman/parser');
const { toPostman } = require('../services/codecs/postman/serializer');
const { parseCurl } = require('../services/codecs/curl/parser');
const { toCurl } = require('../services/codecs/curl/serializer');
const { fetchPostmanSource, githubSync } = require('../services/github');
const { parseOpenApi, parseHar, parseInsomnia, parseDotEnv, parseThunder, parseHoppscotch } = require('../services/codecs/importers');
const { toMarkdownDocs, toOpenApi } = require('../services/codecs/exporters');
const { discoverOpenApi } = require('../services/lerd');
const { resolveLocalFile, detectImportFormat, fetchAutoUrl, stripImportedLocalPaths } = require('../services/codecs/autoDetect');
const { importDirectory, importZip } = require('../services/codecs/dirImporter');
const { upsertEnvironment } = require('../models/env');

const { isProcPath } = require('../services/auth/vault');

function handleSave(payload = {}) {
  const { mode, site = '', collectionId, collectionName, parentFolderId, folderId, name, requestId, request, auth } = payload;
  if (mode === 'collection') return { collection: upsertCollectionMeta({ id: collectionId, name: name || collectionName, site, auth }) };
  if (mode === 'folder') return upsertFolder({ collectionId, parentFolderId, folderId, name });
  if (mode === 'duplicate') return duplicateRequest({ collectionId, requestId });
  if (mode === 'example') return saveExample(payload);
  return upsertRequest({ collectionId, collectionName, folderId, site, request });
}
function handleDelete({ target, site = '', collectionId, folderId, requestId, exampleId } = {}) {
  if (target === 'history') return { history: clearHistory(site) };
  if (target === 'example') return deleteExample({ collectionId, requestId, exampleId });
  if (target === 'request' && !requestId) throw new Error('requestId is required to delete a request');
  if (target === 'folder' && !folderId) throw new Error('folderId is required to delete a folder');
  if (target === 'collection' && !collectionId) throw new Error('collectionId is required to delete a collection');
  return { collections: deleteItem({ target, collectionId, folderId, requestId }) };
}

async function handleImport({ format = 'auto', content = '', zipBase64 = '', fileName = '', name, site = '', fromMcp = false }) {
  const fs = require('node:fs');
  if (zipBase64) return upsertCollection(stripImportedLocalPaths(importZip({ zipBase64, fileName, name, site })));
  if (!content) throw new Error('content is required');
  const trimmedIn = String(content).trim();
  if (!trimmedIn.includes('\n') && !/^https?:\/\//i.test(trimmedIn)) {
    if (isProcPath(trimmedIn)) throw new Error('Reading /proc/* is forbidden');
    if (fs.existsSync(trimmedIn)) {
      if (fromMcp) throw new Error('Local filesystem import is forbidden over MCP');
      const st = fs.statSync(trimmedIn);
      if (st.isDirectory()) return upsertCollection(stripImportedLocalPaths(importDirectory(trimmedIn, { name, site })));
      if (st.isFile() && /\.zip$/i.test(trimmedIn)) return upsertCollection(stripImportedLocalPaths(importZip({ zipPath: trimmedIn, name, site })));
    }
  }
  let raw = fromMcp ? content : (resolveLocalFile(content) ?? content);
  let fmt = format || 'auto';
  const trimmed = String(raw).trim();
  if (/^https?:\/\//i.test(trimmed) && fmt !== 'openapi_url' && fmt !== 'postman_url') {
    const fetched = await fetchAutoUrl(trimmed);
    if (fetched.fallbackOpenApi) fmt = 'openapi_url';
    else raw = fetched.text;
  }
  if (fmt === 'auto') fmt = detectImportFormat(raw);
  let col;
  if (fmt === 'bru') {
    const req = parseBru(raw, name || 'Imported .bru');
    col = normalizeCollection({ name: name || req.name, site, source: 'bru', requests: [req] });
  } else if (fmt === 'postman') col = parsePostman(raw, { name, site, source: 'postman' });
  else if (fmt === 'postman_url') col = await fetchPostmanSource(raw.trim(), { name, site });
  else if (fmt === 'curl') {
    const req = parseCurl(raw, name || 'Imported cURL');
    col = normalizeCollection({ name: name || req.name, site, source: 'curl', requests: [req] });
  } else if (fmt === 'openapi') col = parseOpenApi(raw, { name, site });
  else if (fmt === 'openapi_url') { const found = await discoverOpenApi(raw.trim()); col = parseOpenApi(found.spec, { name, site, source: found.foundUrl }); }
  else if (fmt === 'har') col = parseHar(raw, { name, site });
  else if (fmt === 'insomnia') col = parseInsomnia(raw, { name, site });
  else if (fmt === 'thunder') col = parseThunder(raw, { name, site });
  else if (fmt === 'hoppscotch') col = parseHoppscotch(raw, { name, site });
  else if (fmt === 'dotenv') return upsertEnvironment({ name: name || '.env Import', imported: true, variables: parseDotEnv(raw) });
  else throw new Error(`Unsupported import format: ${fmt}`);
  return upsertCollection(stripImportedLocalPaths(col));
}

function handleExport({ collectionId, requestId, format = 'postman' }) {
  const { collections } = loadStore();
  const col = collections.find((c) => c.id === collectionId);
  if (!col) throw new Error('Collection not found');
  if (format === 'bru' || format === 'curl') {
    const req = requestId ? (findRequestInTree(col, requestId) || {}).request : firstRequestInTree(col);
    if (!req) throw new Error('Request not found');
    const safeName = req.name.replace(/[^a-z0-9_-]+/gi, '_');
    return format === 'curl' ? { filename: `${safeName}.sh`, content: toCurl(req) } : { filename: `${safeName}.bru`, content: toBru(req) };
  }
  if (format === 'markdown') return { filename: `${col.name.replace(/[^a-z0-9_-]+/gi, '_')}.md`, content: toMarkdownDocs(col) };
  if (format === 'openapi') return { filename: `${col.name.replace(/[^a-z0-9_-]+/gi, '_')}.openapi.json`, content: JSON.stringify(toOpenApi(col), null, 2) };
  return { filename: `${col.name.replace(/[^a-z0-9_-]+/gi, '_')}.postman_collection.json`, content: JSON.stringify(toPostman(col), null, 2) };
}
async function handleGithub(payload) {
  const { action, collectionId } = payload;
  if (action === 'pull') return upsertCollection(stripImportedLocalPaths(await githubSync(payload)));
  if (action === 'push') {
    const collection = loadStore().collections.find((c) => c.id === collectionId);
    if (!collection) throw new Error('Collection not found');
    return githubSync({ ...payload, collection });
  }
  throw new Error(`Unknown github action: ${action}`);
}

module.exports = { handleSave, handleDelete, handleImport, handleExport, handleGithub };
