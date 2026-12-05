'use strict';

const crypto = require('node:crypto');
const { normalizeAuth } = require('./auth');

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];
const PROTOCOLS = ['http', 'graphql', 'ws', 'grpc', 'sse', 'jsonrpc', 'mqtt', 'socketio'];
const BODY_MODES = ['none', 'json', 'form', 'multipart', 'binary', 'raw', 'xml'];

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

function isLocalTlsUrl(urlStr) {
  const raw = String(urlStr || '').trim();
  if (!raw || raw.startsWith('{{')) return true;
  try {
    const host = new URL(raw).hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]'
      || host.endsWith('.test') || host.endsWith('.localhost');
  } catch {
    return false;
  }
}

function normalizeOptions(raw = {}, url = '') {
  const s = raw && typeof raw === 'object' ? raw : {};
  return {
    timeoutMs: clamp(s.timeoutMs, 1000, 120000, 30000),
    followRedirects: s.followRedirects !== false,
    insecure: s.insecure !== undefined ? Boolean(s.insecure) : isLocalTlsUrl(url),
    useCookies: s.useCookies !== false,
    ...(s.certPath ? { certPath: String(s.certPath) } : {}),
    ...(s.keyPath ? { keyPath: String(s.keyPath) } : {}),
    ...(s.cert ? { cert: s.cert } : {}),
    ...(s.key ? { key: s.key } : {})
  };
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
    multipart: Array.isArray(raw.multipart) ? raw.multipart.filter((m) => m && (m.key || m.value || m.contentBase64)).map((m) => ({
      key: String(m.key || ''), value: String(m.value || ''), type: m.type === 'file' ? 'file' : 'text',
      ...(m.fileName ? { fileName: String(m.fileName) } : {}),
      ...(m.contentBase64 ? { contentBase64: String(m.contentBase64) } : {}),
      enabled: m.enabled !== false
    })) : [],
    binaryPath: String(raw.binaryPath || ''),
    ...(raw.binaryBase64 ? { binaryBase64: String(raw.binaryBase64), binaryName: String(raw.binaryName || 'upload.bin') } : {}),
    pathParams: normalizeKvRows(raw.pathParams),
    query: String(raw.query || ''),
    variables: String(raw.variables || ''),
    assertions: Array.isArray(raw.assertions) ? raw.assertions : [],
    extracts: Array.isArray(raw.extracts) ? raw.extracts : [],
    notes: String(raw.notes || ''),
    examples: Array.isArray(raw.examples) ? raw.examples.slice(0, 10) : [],
    options: normalizeOptions(raw.options, String(raw.url || ''))
  };
}

module.exports = { METHODS, PROTOCOLS, uid, clamp, inferBodyMode, isLocalTlsUrl, normalizeRequest };
