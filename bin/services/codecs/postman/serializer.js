'use strict';

const { normalizeCollection } = require('../../../models/tree');

function toPostmanAuth(auth) {
  if (!auth || auth.type === 'none') return undefined;
  if (auth.type === 'bearer') return { type: 'bearer', bearer: [{ key: 'token', value: auth.token, type: 'string' }] };
  if (auth.type === 'basic') {
    return {
      type: 'basic',
      basic: [
        { key: 'username', value: auth.username, type: 'string' },
        { key: 'password', value: auth.password, type: 'string' }
      ]
    };
  }
  if (auth.type === 'apikey') {
    return {
      type: 'apikey',
      apikey: [
        { key: 'key', value: auth.key, type: 'string' },
        { key: 'value', value: auth.value, type: 'string' },
        { key: 'in', value: auth.in === 'query' ? 'query' : 'header', type: 'string' }
      ]
    };
  }
  return undefined;
}

function toPostmanRequestItem(r) {
  const auth = toPostmanAuth(r.auth);
  const header = [
    ...Object.entries(r.headers).map(([key, value]) => ({ key, value })),
    ...Object.entries(r.headersDisabled || {}).map(([key, value]) => ({ key, value, disabled: true }))
  ];
  const urlObj = r.params.length
    ? { raw: r.url, query: r.params.map((p) => ({ key: p.key, value: p.value, ...(p.enabled ? {} : { disabled: true }) })) }
    : { raw: r.url };
  let bodyPart = {};
  if (r.protocol === 'graphql') {
    bodyPart = { body: { mode: 'graphql', graphql: { query: r.query, variables: r.variables } } };
  } else if (r.bodyMode === 'form' && r.form.length) {
    bodyPart = { body: { mode: 'urlencoded', urlencoded: r.form.map((f) => ({ key: f.key, value: f.value, ...(f.enabled ? {} : { disabled: true }) })) } };
  } else if (r.body) {
    bodyPart = { body: { mode: 'raw', raw: r.body } };
  }
  return { name: r.name, request: { method: r.method, header, url: urlObj, ...(auth ? { auth } : {}), ...bodyPart } };
}

function toPostmanItems(node) {
  const out = [];
  for (const f of node.folders || []) out.push({ name: f.name, item: toPostmanItems(f) });
  for (const r of node.requests || []) out.push(toPostmanRequestItem(r));
  return out;
}

/** Export a canonical collection to Postman Collection v2.1 JSON. */
function toPostman(collection) {
  const c = normalizeCollection(collection);
  return {
    info: {
      _postman_id: c.id,
      name: c.name,
      schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json'
    },
    item: toPostmanItems(c)
  };
}

module.exports = { toPostman };
