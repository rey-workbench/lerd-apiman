'use strict';

const { normalizeCollection, findRequestInTree, firstRequestInTree } = require('../models/tree');
const { loadStore } = require('../models/storage');
const {
  upsertCollection,
  upsertCollectionMeta,
  upsertFolder,
  deleteItem
} = require('../models/collectionModel');
const { upsertRequest, duplicateRequest } = require('../models/requestModel');
const { clearHistory } = require('../models/historyModel');
const { parseBru } = require('../services/bruParser');
const { toBru } = require('../services/bruSerializer');
const { parsePostman } = require('../services/postmanImport');
const { toPostman } = require('../services/postmanExport');
const { parseCurl } = require('../services/curlParser');
const { toCurl } = require('../services/curlSerializer');
const { fetchPostmanSource, githubSync } = require('../services/githubService');

function handleSave(payload = {}) {
  const { mode, site = '', collectionId, collectionName, parentFolderId, folderId, name, requestId, request } = payload;
  if (mode === 'collection') return { collection: upsertCollectionMeta({ id: collectionId, name: name || collectionName, site }) };
  if (mode === 'folder') return upsertFolder({ collectionId, parentFolderId, folderId, name });
  if (mode === 'duplicate') return duplicateRequest({ collectionId, requestId });
  return upsertRequest({ collectionId, collectionName, folderId, site, request });
}

function handleDelete(payload = {}) {
  const { target, site = '', collectionId, folderId, requestId } = payload;
  if (target === 'history') return { history: clearHistory(site) };
  return { collections: deleteItem({ collectionId, folderId, requestId }) };
}

async function handleImport({ format, content, name, site = '' }) {
  if (!content) throw new Error('content is required');
  let col;
  if (format === 'bru') {
    const req = parseBru(content, name || 'Imported .bru');
    col = normalizeCollection({ name: name || req.name, site, source: 'bru', requests: [req] });
  } else if (format === 'postman') {
    col = parsePostman(content, { name, site, source: 'postman' });
  } else if (format === 'postman_url') {
    col = await fetchPostmanSource(content.trim(), { name, site });
  } else if (format === 'curl') {
    const req = parseCurl(content, name || 'Imported cURL');
    col = normalizeCollection({ name: name || req.name, site, source: 'curl', requests: [req] });
  } else {
    throw new Error(`Unsupported import format: ${format}`);
  }
  return upsertCollection(col);
}

function handleExport({ collectionId, requestId, format = 'postman' }) {
  const { collections } = loadStore();
  const col = collections.find((c) => c.id === collectionId);
  if (!col) throw new Error('Collection not found');
  if (format === 'bru' || format === 'curl') {
    const req = requestId ? (findRequestInTree(col, requestId) || {}).request : firstRequestInTree(col);
    if (!req) throw new Error('Request not found');
    const safeName = req.name.replace(/[^a-z0-9_-]+/gi, '_');
    return format === 'curl'
      ? { filename: `${safeName}.sh`, content: toCurl(req) }
      : { filename: `${safeName}.bru`, content: toBru(req) };
  }
  return {
    filename: `${col.name.replace(/[^a-z0-9_-]+/gi, '_')}.postman_collection.json`,
    content: JSON.stringify(toPostman(col), null, 2)
  };
}

async function handleGithub(payload) {
  const { action, collectionId } = payload;
  if (action === 'pull') return upsertCollection(await githubSync(payload));
  if (action === 'push') {
    const { collections } = loadStore();
    const collection = collections.find((c) => c.id === collectionId);
    if (!collection) throw new Error('Collection not found');
    return githubSync({ ...payload, collection });
  }
  throw new Error(`Unknown github action: ${action}`);
}

module.exports = { handleSave, handleDelete, handleImport, handleExport, handleGithub };
