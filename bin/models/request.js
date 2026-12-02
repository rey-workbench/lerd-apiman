'use strict';

const crypto = require('node:crypto');

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];
const PROTOCOLS = ['http', 'graphql', 'ws', 'grpc'];
const AUTH_TYPES = ['none', 'bearer', 'basic', 'apikey'];
const BODY_MODES = ['none', 'json', 'form', 'raw'];

const uid = (prefix = 'req') => `${prefix}_${crypto.randomBytes(5).toString('hex')}`;

function clamp(n, min, max, fallback) {
  const num = Number(n);
  return Number.isFinite(num) ? Math.min(max, Math.max(min, Math.round(num))) : fallback;
}

function normalizeHeaders(headers) {
  if (!headers) return {};
  const entries = Array.isArray(headers)
    ? headers.filter((h) => h && h.key && h.disabled !== true && h.enabled !== false).map((h) => [String(h.key), String(h.value ?? '')])
    : Object.entries(headers).filter(([k]) => Boolean(k)).map(([k, v]) => [String(k), String(v ?? '')]);
  return Object.fromEntries(entries);
}

function normalizeKvRows(rows) {
  if (!Array.isArray(rows)) return [];
  return rows.reduce((out, r) => {
    if (!r || typeof r !== 'object') return out;
    const key = String(r.key ?? '');
    const value = String(r.value ?? '');
    if (key || value) out.push({ key, value, enabled: r.enabled !== false && r.disabled !== true });
    return out;
  }, []);
}

function normalizeAuth(raw = {}) {
  const s = raw && typeof raw === 'object' ? raw : {};
  return {
    type: AUTH_TYPES.includes(s.type) ? s.type : 'none',
    token: String(s.token || ''),
    username: String(s.username || ''),
    password: String(s.password || ''),
    key: String(s.key || ''),
    value: String(s.value || ''),
    in: s.in === 'query' ? 'query' : 'header'
  };
}

function normalizeOptions(raw = {}) {
  const s = raw && typeof raw === 'object' ? raw : {};
  return { timeoutMs: clamp(s.timeoutMs, 1000, 120000, 30000), followRedirects: s.followRedirects !== false, insecure: s.insecure !== false };
}

function inferBodyMode(rawBody, bodyMode) {
  if (BODY_MODES.includes(bodyMode)) return bodyMode;
  const trimmed = String(rawBody || '').trim();
  if (!trimmed) return 'none';
  return (trimmed.startsWith('{') || trimmed.startsWith('[')) ? 'json' : 'raw';
}

function normalizeRequest(raw = {}) {
  const protocol = PROTOCOLS.includes(raw.protocol) ? raw.protocol : 'http';
  const method = METHODS.includes(String(raw.method || '').toUpperCase())
    ? String(raw.method).toUpperCase()
    : (protocol === 'graphql' ? 'POST' : 'GET');
  const body = typeof raw.body === 'string' ? raw.body : (raw.body ? JSON.stringify(raw.body, null, 2) : '');
  const bodyMode = inferBodyMode(body, raw.bodyMode);
  const contentType = raw.contentType ? String(raw.contentType) : (bodyMode === 'raw' ? 'text/plain' : 'application/json');

  return {
    id: String(raw.id || uid('req')),
    name: String(raw.name || raw.url || 'Untitled Request').slice(0, 120),
    protocol,
    method,
    url: String(raw.url || ''),
    params: normalizeKvRows(raw.params),
    headers: normalizeHeaders(raw.headers),
    headersDisabled: normalizeHeaders(raw.headersDisabled),
    auth: normalizeAuth(raw.auth),
    bodyMode,
    contentType,
    body,
    form: normalizeKvRows(raw.form),
    query: String(raw.query || ''),
    variables: String(raw.variables || ''),
    options: normalizeOptions(raw.options)
  };
}

module.exports = { METHODS, PROTOCOLS, uid, clamp, inferBodyMode, normalizeRequest };
