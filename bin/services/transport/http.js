'use strict';

const { normalizeRequest } = require('../../models/requestSchema');
const { formatBody, parseCookies, executeNodeHttp } = require('./nodeHttp');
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

function prepareHttpRequest(rawReq) {
  const r = normalizeRequest(rawReq);
  const parsed = new URL(applyPathParams(r.url, r.pathParams));
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error(`Unsupported URL protocol: ${parsed.protocol}`);
  }
  for (const p of r.params) {
    if (p.enabled && p.key) parsed.searchParams.append(p.key, p.value);
  }
  if (r.auth.type === 'apikey' && r.auth.in === 'query' && r.auth.key) {
    parsed.searchParams.set(r.auth.key, r.auth.value);
  }
  const finalUrl = parsed.toString();
  return { req: r, url: finalUrl, init: buildFetchInit(r, finalUrl) };
}

async function runSingleHttp(url, init, options) {
  if (options.insecure || !options.followRedirects) return executeNodeHttp(url, init, options);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs);
  const start = performance.now();
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    const text = await res.text();
    const setCookies = typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : (res.headers.get('set-cookie') ? [res.headers.get('set-cookie')] : []);
    const headers = Object.fromEntries(res.headers.entries());
    return {
      ok: res.ok, status: res.status, statusText: res.statusText,
      durationMs: Math.round(performance.now() - start), headers,
      cookies: parseCookies(setCookies), contentType: headers['content-type'] || '', ...formatBody(text)
    };
  } finally {
    clearTimeout(timer);
  }
}

async function executeHttp(rawReq, timeoutOverride) {
  const { req, url, init } = prepareHttpRequest(rawReq);
  const options = {
    timeoutMs: timeoutOverride || req.options.timeoutMs || 30000,
    followRedirects: req.options.followRedirects !== false,
    insecure: Boolean(req.options.insecure)
  };
  return executeWithDynamicAuth(runSingleHttp, { req, url, init, options });
}

module.exports = { buildFetchInit, prepareHttpRequest, executeHttp };
