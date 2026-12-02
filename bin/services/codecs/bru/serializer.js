'use strict';

const { normalizeRequest } = require('../../../models/requestSchema');

/** Serialize a canonical request to Bruno (.bru) text. */
function toBru(req) {
  const r = normalizeRequest(req);
  const indent = (s) => String(s || '').split(/\r?\n/).map((l) => `  ${l}`).join('\n');
  const bruBodyType = r.protocol === 'graphql'
    ? 'graphql'
    : (r.bodyMode === 'form' ? 'formUrlEncoded' : (r.bodyMode === 'raw' ? 'text' : (r.body ? 'json' : 'none')));
  const headBlock = (r.protocol === 'ws' || r.protocol === 'grpc')
    ? `${r.protocol} {\n  url: ${r.url}${r.protocol === 'grpc' && r.query ? `\n  method: ${r.query}` : ''}\n}`
    : `${r.method.toLowerCase()} {\n  url: ${r.url}\n  body: ${bruBodyType}${r.auth.type !== 'none' ? `\n  auth: ${r.auth.type}` : ''}\n}`;
  const out = [`meta {\n  name: ${r.name}\n  type: ${r.protocol}\n}`, headBlock];

  if (r.params.length) {
    out.push(`params:query {\n${r.params.map((p) => `  ${p.enabled ? '' : '~'}${p.key}: ${p.value}`).join('\n')}\n}`);
  }
  const hdrs = Object.entries(r.headers);
  const disHdrs = Object.entries(r.headersDisabled || {});
  if (hdrs.length || disHdrs.length) {
    out.push(`headers {\n${[...hdrs.map(([k, v]) => `  ${k}: ${v}`), ...disHdrs.map(([k, v]) => `  ~${k}: ${v}`)].join('\n')}\n}`);
  }
  if (r.auth.type === 'bearer') out.push(`auth:bearer {\n  token: ${r.auth.token}\n}`);
  else if (r.auth.type === 'basic') out.push(`auth:basic {\n  username: ${r.auth.username}\n  password: ${r.auth.password}\n}`);
  else if (r.auth.type === 'apikey') out.push(`auth:apikey {\n  key: ${r.auth.key}\n  value: ${r.auth.value}\n  placement: ${r.auth.in === 'query' ? 'queryparams' : 'header'}\n}`);

  if (r.protocol === 'graphql' && r.query) {
    out.push(`body:graphql {\n${indent(r.query)}\n}`);
    if (r.variables) out.push(`body:graphql:vars {\n${indent(r.variables)}\n}`);
  } else if (r.bodyMode === 'form' && r.form.length) {
    out.push(`body:form-urlencoded {\n${r.form.map((f) => `  ${f.enabled ? '' : '~'}${f.key}: ${f.value}`).join('\n')}\n}`);
  } else if (r.body) {
    out.push(`${r.bodyMode === 'raw' ? 'body:text' : 'body:json'} {\n${indent(r.body)}\n}`);
  }
  return out.join('\n\n') + '\n';
}

module.exports = { toBru };
