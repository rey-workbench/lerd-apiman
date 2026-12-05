'use strict';

const { normalizeRequest } = require('../../models/requestSchema');
const { executeNodeHttp } = require('./nodeHttp');
const { hasHeader, applySyncAuth, executeWithDynamicAuth } = require('../auth/apply');
const { applyPathParams, buildMultipartBody, buildBinaryBody } = require('./multipart');

function buildFetchInit(rawReq, resolvedUrl = '') {
  const r = normalizeRequest(rawReq);
  const headers = { ...r.headers };
  let body;

  const method = r.protocol === 'graphql' ? 'POST' : r.method;
  if (r.protocol === 'graphql') {
    let vars = {};
    if (r.variables && r.variables.trim()) vars = JSON.parse(r.variables);
    if (!hasHeader(headers, 'content-type')) headers['Content-Type'] = 'application/json';
    body = JSON.stringify({ query: r.query, variables: vars });
  } else if (!['GET', 'HEAD'].includes(method)) {
    if (r.bodyMode === 'form') {
      const enabledForm = r.form.filter((f) => f.enabled && f.key);
      if (enabledForm.length) {
        if (!hasHeader(headers, 'content-type')) headers['Content-Type'] = 'application/x-www-form-urlencoded';
        body = new URLSearchParams(enabledForm.map((f) => [f.key, f.value])).toString();
      }
    } else if (r.bodyMode === 'multipart') {
      const mp = buildMultipartBody(r.multipart);
      headers['Content-Type'] = mp.contentType;
      body = mp.body;
    } else if (r.bodyMode === 'binary') {
      const bin = buildBinaryBody(r.binaryPath, r.binaryBase64, r.binaryName);
      if (!hasHeader(headers, 'content-type')) headers['Content-Type'] = bin.contentType;
      body = bin.body;
    } else if (r.bodyMode !== 'none' && r.body) {
      if (!hasHeader(headers, 'content-type') && r.contentType) headers['Content-Type'] = r.bodyMode === 'xml' ? 'application/xml' : r.contentType;
      body = r.body;
    }
  }

  applySyncAuth(method, resolvedUrl || r.url, headers, body, r.auth);
  return { method, headers, body };
}

function dedupeAppendParams(searchParams, params = []) {
  const existing = new Map();
  for (const [k, v] of searchParams.entries()) {
    const key = `${k}\0${v}`;
    existing.set(key, (existing.get(key) || 0) + 1);
  }
  for (const p of params) {
    if (!p || !p.enabled || !p.key) continue;
    const key = `${p.key}\0${p.value}`;
    const count = existing.get(key) || 0;
    if (count > 0) existing.set(key, count - 1);
    else searchParams.append(p.key, p.value);
  }
}

function prepareHttpRequest(rawReq) {
  const r = normalizeRequest(rawReq);
  const parsed = new URL(applyPathParams(r.url, r.pathParams));
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error(`Unsupported URL protocol: ${parsed.protocol}`);
  }
  dedupeAppendParams(parsed.searchParams, r.params);
  if (r.auth.type === 'apikey' && r.auth.in === 'query' && r.auth.key) {
    parsed.searchParams.set(r.auth.key, r.auth.value);
  }
  const finalUrl = parsed.toString();
  return { req: r, url: finalUrl, init: buildFetchInit(r, finalUrl) };
}

async function executeHttp(rawReq, timeoutOverride) {
  const { req, url, init } = prepareHttpRequest(rawReq);
  const options = {
    timeoutMs: timeoutOverride || req.options.timeoutMs || 30000,
    followRedirects: req.options.followRedirects !== false,
    insecure: Boolean(req.options.insecure),
    ...(req.options.cert ? { cert: req.options.cert } : {}),
    ...(req.options.key ? { key: req.options.key } : {}),
    ...(req.options.certPath ? { certPath: req.options.certPath } : {}),
    ...(req.options.keyPath ? { keyPath: req.options.keyPath } : {})
  };
  return executeWithDynamicAuth(executeNodeHttp, { req, url, init, options });
}

module.exports = { buildFetchInit, prepareHttpRequest, executeHttp };
