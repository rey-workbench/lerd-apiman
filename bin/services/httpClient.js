'use strict';

const { normalizeRequest } = require('../models/request');
const { formatBody, parseCookies, executeNodeHttp } = require('./nodeHttpClient');

function hasHeader(headers, targetName) {
  const lower = targetName.toLowerCase();
  return Object.keys(headers).some((k) => k.toLowerCase() === lower);
}

function buildFetchInit(rawReq) {
  const r = normalizeRequest(rawReq);
  const headers = { ...r.headers };
  let body;

  if (r.auth.type === 'bearer' && r.auth.token && !hasHeader(headers, 'authorization')) {
    headers.Authorization = `Bearer ${r.auth.token}`;
  } else if (r.auth.type === 'basic' && (r.auth.username || r.auth.password) && !hasHeader(headers, 'authorization')) {
    headers.Authorization = `Basic ${Buffer.from(`${r.auth.username}:${r.auth.password}`, 'utf8').toString('base64')}`;
  } else if (r.auth.type === 'apikey' && r.auth.in !== 'query' && r.auth.key && !hasHeader(headers, r.auth.key)) {
    headers[r.auth.key] = r.auth.value;
  }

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
    } else if (r.bodyMode !== 'none' && r.body) {
      if (!hasHeader(headers, 'content-type') && r.contentType) headers['Content-Type'] = r.contentType;
      body = r.body;
    }
  }

  return { method, headers, body };
}

function prepareHttpRequest(rawReq) {
  const r = normalizeRequest(rawReq);
  const parsed = new URL(r.url);
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error(`Unsupported URL protocol: ${parsed.protocol}`);
  }
  for (const p of r.params) {
    if (p.enabled && p.key) parsed.searchParams.append(p.key, p.value);
  }
  if (r.auth.type === 'apikey' && r.auth.in === 'query' && r.auth.key) {
    parsed.searchParams.set(r.auth.key, r.auth.value);
  }
  return { req: r, url: parsed.toString(), init: buildFetchInit(r) };
}

async function executeHttp(rawReq, timeoutOverride) {
  const { req, url, init } = prepareHttpRequest(rawReq);
  const options = {
    timeoutMs: timeoutOverride || req.options.timeoutMs || 30000,
    followRedirects: req.options.followRedirects !== false,
    insecure: Boolean(req.options.insecure)
  };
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
      ok: res.ok,
      status: res.status,
      statusText: res.statusText,
      durationMs: Math.round(performance.now() - start),
      headers,
      cookies: parseCookies(setCookies),
      contentType: headers['content-type'] || '',
      ...formatBody(text)
    };
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { buildFetchInit, prepareHttpRequest, executeHttp };
