'use strict';

const { normalizeAuth } = require('./auth');
const { uid, normalizeRequest } = require('./requestSchema');

function normalizeFolder(raw = {}) {
  return {
    id: String(raw.id || uid('fld')),
    name: String(raw.name || 'Folder').slice(0, 120),
    folders: Array.isArray(raw.folders) ? raw.folders.map(normalizeFolder) : [],
    requests: Array.isArray(raw.requests) ? raw.requests.map(normalizeRequest) : []
  };
}

function normalizeCollection(raw = {}) {
  return {
    id: String(raw.id || uid('col')),
    name: String(raw.name || 'Collection').slice(0, 120),
    site: String(raw.site || ''),
    source: String(raw.source || 'local'),
    ...(raw.auth && raw.auth.type && raw.auth.type !== 'none' ? { auth: normalizeAuth(raw.auth) } : {}),
    github: raw.github && raw.github.repo
      ? { repo: String(raw.github.repo), path: String(raw.github.path || 'apiman.json'), branch: String(raw.github.branch || 'main') }
      : null,
    folders: Array.isArray(raw.folders) ? raw.folders.map(normalizeFolder) : [],
    requests: Array.isArray(raw.requests) ? raw.requests.map(normalizeRequest) : []
  };
}

function findFolder(node, folderId) {
  if (!node || !folderId) return null;
  for (const f of node.folders || []) {
    if (f.id === folderId) return { folder: f, parent: node };
    const hit = findFolder(f, folderId);
    if (hit) return hit;
  }
  return null;
}

function findRequestInTree(node, requestId, currentFolderId = '') {
  if (!node || !requestId) return null;
  for (const r of node.requests || []) {
    if (r.id === requestId) return { request: r, container: node, folderId: currentFolderId };
  }
  for (const f of node.folders || []) {
    const hit = findRequestInTree(f, requestId, f.id);
    if (hit) return hit;
  }
  return null;
}

function firstRequestInTree(node) {
  if (!node) return null;
  if (Array.isArray(node.requests) && node.requests.length) return node.requests[0];
  for (const f of node.folders || []) {
    const hit = firstRequestInTree(f);
    if (hit) return hit;
  }
  return null;
}

function countRequests(node) {
  if (!node) return 0;
  let total = Array.isArray(node.requests) ? node.requests.length : 0;
  for (const f of node.folders || []) total += countRequests(f);
  return total;
}

module.exports = {
  normalizeFolder,
  normalizeCollection,
  findFolder,
  findRequestInTree,
  firstRequestInTree,
  countRequests
};
