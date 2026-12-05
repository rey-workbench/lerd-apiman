'use strict';

const { inferBodyMode, normalizeRequest } = require('../../../models/requestSchema');
const { normalizeFolder, normalizeCollection } = require('../../../models/tree');

function parsePostmanAuth(rawAuth) {
  if (!rawAuth || typeof rawAuth !== 'object') return { type: 'none' };
  const kv = (list) => Object.fromEntries(
    (Array.isArray(list) ? list : []).filter((i) => i && i.key).map((i) => [i.key, String(i.value ?? '')])
  );
  if (rawAuth.type === 'bearer') return { type: 'bearer', token: kv(rawAuth.bearer).token || '' };
  if (rawAuth.type === 'basic') {
    const m = kv(rawAuth.basic);
    return { type: 'basic', username: m.username || '', password: m.password || '' };
  }
  if (rawAuth.type === 'apikey') {
    const m = kv(rawAuth.apikey);
    return { type: 'apikey', key: m.key || '', value: m.value || '', in: m.in === 'query' ? 'query' : 'header' };
  }
  return { type: 'none' };
}

function parsePostmanRequest(item) {
  const req = item.request;
  const urlObj = typeof req.url === 'string' ? { raw: req.url } : (req.url || {});
  const rawUrl = urlObj.raw || '';
  const params = Array.isArray(urlObj.query)
    ? urlObj.query.map((q) => ({ key: String(q.key || ''), value: String(q.value ?? ''), enabled: q.disabled !== true }))
    : [];
  const url = params.length ? rawUrl.split('?')[0] : rawUrl;
  const headersDisabled = {};
  for (const h of Array.isArray(req.header) ? req.header : []) {
    if (h && h.key && h.disabled === true) headersDisabled[String(h.key)] = String(h.value ?? '');
  }
  const body = req.body || {};
  const isGql = body.mode === 'graphql' && body.graphql;
  let rawBody = '';
  let bodyMode = 'none';
  let form = [];
  if (!isGql) {
    if (body.mode === 'raw') {
      rawBody = body.raw || '';
      bodyMode = inferBodyMode(rawBody);
    } else if (body.mode === 'urlencoded' && Array.isArray(body.urlencoded)) {
      bodyMode = 'form';
      form = body.urlencoded.map((p) => ({ key: String(p.key || ''), value: String(p.value ?? ''), enabled: p.disabled !== true }));
    }
  }
  return normalizeRequest({
    name: item.name || url,
    protocol: isGql ? 'graphql' : 'http',
    method: req.method || 'GET',
    url,
    params,
    headers: req.header,
    headersDisabled,
    auth: parsePostmanAuth(req.auth),
    bodyMode,
    body: rawBody,
    form,
    query: isGql ? (body.graphql.query || '') : '',
    variables: isGql ? (body.graphql.variables || '') : ''
  });
}

function parsePostmanTree(items = []) {
  const folders = [];
  const requests = [];
  for (const item of items) {
    if (!item) continue;
    if (Array.isArray(item.item)) {
      const sub = parsePostmanTree(item.item);
      folders.push(normalizeFolder({ name: item.name || 'Folder', folders: sub.folders, requests: sub.requests }));
    } else if (item.request) {
      requests.push(parsePostmanRequest(item));
    }
  }
  return { folders, requests };
}

/** Parse Postman Collection v2.0/v2.1 JSON into a canonical collection. */
function parsePostman(json, { name, site = '', source = 'postman' } = {}) {
  const data = typeof json === 'string' ? JSON.parse(json) : json;
  const col = data.collection || data;
  if (!col || !Array.isArray(col.item)) throw new Error('Invalid Postman Collection JSON (missing item[])');
  const tree = parsePostmanTree(col.item);
  return normalizeCollection({
    name: name || (col.info && col.info.name) || 'Postman Collection',
    site,
    source,
    folders: tree.folders,
    requests: tree.requests
  });
}

module.exports = { parsePostman };
