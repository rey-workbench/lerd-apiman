'use strict';

const { uid } = require('./requestSchema');
const { normalizeCollection, normalizeFolder, findFolder, findRequestInTree } = require('./tree');
const { loadStore, saveStore } = require('./storage');

function listCollections(site = '') {
  const { collections } = loadStore();
  return site ? collections.filter((c) => !c.site || c.site === site) : collections;
}

function upsertCollection(col) {
  const store = loadStore();
  const norm = normalizeCollection(col);
  const idx = store.collections.findIndex((c) => c.id === norm.id);
  if (idx >= 0) store.collections[idx] = norm;
  else store.collections.push(norm);
  saveStore(store);
  return norm;
}

function upsertCollectionMeta({ id, name, site = '', auth }) {
  const store = loadStore();
  const existing = id ? store.collections.find((c) => c.id === id) : null;
  if (existing) {
    if (name) existing.name = String(name).slice(0, 120);
    if (auth !== undefined) {
      const norm = normalizeCollection({ ...existing, auth });
      if (norm.auth) existing.auth = norm.auth;
      else delete existing.auth;
    }
    saveStore(store);
    return existing;
  }
  const col = normalizeCollection({ id: id || uid('col'), name: name || 'New Collection', site, ...(auth ? { auth } : {}) });
  store.collections.push(col);
  saveStore(store);
  return col;
}

function upsertFolder({ collectionId, parentFolderId = '', folderId = '', name }) {
  const store = loadStore();
  const col = store.collections.find((c) => c.id === collectionId);
  if (!col) throw new Error('Collection not found');
  if (folderId) {
    const existing = findFolder(col, folderId);
    if (existing) {
      if (name) existing.folder.name = String(name).slice(0, 120);
      saveStore(store);
      return { collection: col, folder: existing.folder };
    }
  }
  const parent = parentFolderId ? (findFolder(col, parentFolderId)?.folder || col) : col;
  const folder = normalizeFolder({ id: folderId || uid('fld'), name: name || 'New Folder' });
  parent.folders.push(folder);
  saveStore(store);
  return { collection: col, folder };
}

function deleteItem({ target, collectionId, folderId, requestId }) {
  const store = loadStore();
  const col = collectionId && store.collections.find((c) => c.id === collectionId);
  if (requestId && col) {
    const found = findRequestInTree(col, requestId);
    if (found) found.container.requests = found.container.requests.filter((r) => r.id !== requestId);
  } else if (folderId && col && target !== 'request') {
    const found = findFolder(col, folderId);
    if (found) found.parent.folders = found.parent.folders.filter((f) => f.id !== folderId);
  } else if (collectionId && (!target || target === 'collection')) {
    store.collections = store.collections.filter((c) => c.id !== collectionId);
  }
  saveStore(store);
  return store.collections;
}

module.exports = { listCollections, upsertCollection, upsertCollectionMeta, upsertFolder, deleteItem };
