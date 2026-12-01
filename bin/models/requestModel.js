'use strict';

const { uid, normalizeRequest } = require('./request');
const { normalizeCollection, findFolder, findRequestInTree } = require('./tree');
const { loadStore, saveStore } = require('./storage');

function upsertRequest({ collectionId, collectionName, folderId, site = '', request }) {
  const store = loadStore();
  let col = store.collections.find((c) => c.id === collectionId);
  if (!col) {
    col = normalizeCollection({ id: collectionId || uid('col'), name: collectionName || (site ? `${site} API` : 'Default'), site });
    store.collections.push(col);
  }
  const req = normalizeRequest(request);
  const existing = findRequestInTree(col, req.id);
  let resolvedFolderId = '';
  if (folderId !== undefined) {
    const target = folderId ? (findFolder(col, folderId)?.folder || col) : col;
    resolvedFolderId = target === col ? '' : target.id;
    if (existing && existing.container !== target) {
      existing.container.requests = existing.container.requests.filter((r) => r.id !== req.id);
      target.requests.push(req);
    } else if (existing) {
      target.requests[target.requests.findIndex((r) => r.id === req.id)] = req;
    } else {
      target.requests.push(req);
    }
  } else if (existing) {
    resolvedFolderId = existing.folderId;
    existing.container.requests[existing.container.requests.findIndex((r) => r.id === req.id)] = req;
  } else {
    col.requests.push(req);
  }
  saveStore(store);
  return { collection: col, request: req, folderId: resolvedFolderId };
}

function duplicateRequest({ collectionId, requestId }) {
  const store = loadStore();
  const col = store.collections.find((c) => c.id === collectionId);
  if (!col) throw new Error('Collection not found');
  const found = findRequestInTree(col, requestId);
  if (!found) throw new Error('Request not found');
  const copy = normalizeRequest({ ...found.request, id: uid('req'), name: `${found.request.name} (Copy)` });
  found.container.requests.splice(found.container.requests.findIndex((r) => r.id === requestId) + 1, 0, copy);
  saveStore(store);
  return { collection: col, request: copy, folderId: found.folderId };
}

module.exports = { upsertRequest, duplicateRequest };
