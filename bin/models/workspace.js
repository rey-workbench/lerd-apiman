'use strict';

const crypto = require('node:crypto');
const { uid, clamp, normalizeRequest } = require('./requestSchema');

const FONT_SIZES = [12, 13, 14, 15];

function normalizeEnvironment(raw = {}) {
  const vars = Array.isArray(raw.variables)
    ? raw.variables
        .filter((v) => v && typeof v === 'object' && (String(v.key ?? '') || String(v.value ?? '')))
        .map((v) => ({
          key: String(v.key ?? ''),
          value: String(v.value ?? ''),
          secret: Boolean(v.secret),
          enabled: v.enabled !== false && v.disabled !== true,
          ...(v.extracted ? { extracted: true } : {})
        }))
    : [];
  return {
    id: String(raw.id || uid('env')),
    name: String(raw.name || 'Environment').slice(0, 80),
    ...(raw.imported ? { imported: true } : {}),
    variables: vars
  };
}

function normalizePrefs(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const wh = Number(src.windowHeight);
  const fs = Number(src.fontSize);
  return {
    layout: src.layout === 'horizontal' ? 'horizontal' : 'vertical',
    sidebarOpen: src.sidebarOpen !== false,
    sidebarSide: src.sidebarSide === 'right' ? 'right' : 'left',
    sidebarWidth: clamp(src.sidebarWidth, 200, 520, 280),
    splitRatio: clamp(src.splitRatio, 22, 78, 50),
    windowHeight: wh > 0 ? clamp(wh, 420, 1400, 720) : 0,
    density: src.density === 'compact' ? 'compact' : 'comfortable',
    fontSize: FONT_SIZES.includes(fs) ? fs : 13,
    wordWrap: src.wordWrap !== false
  };
}

function dynamicVar(key) {
  if (key === '$uuid') return crypto.randomUUID();
  if (key === '$timestamp') return String(Math.floor(Date.now() / 1000));
  if (key === '$isoTimestamp') return new Date().toISOString();
  if (key === '$randomInt') return String(Math.floor(Math.random() * 100000));
  if (key === '$randomEmail') return `user_${crypto.randomBytes(3).toString('hex')}@example.test`;
  if (key === '$randomString') return crypto.randomBytes(6).toString('hex');
  return null;
}

function interpolate(str, vars = {}) {
  if (typeof str !== 'string' || !str.includes('{{')) return str;
  return str.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (match, key) => {
    if (key.startsWith('$')) { const dyn = dynamicVar(key); if (dyn !== null) return dyn; }
    return Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : match;
  });
}

function applyVariables(rawReq, vars = {}) {
  const r = normalizeRequest(rawReq);
  const headers = {};
  for (const [k, v] of Object.entries(r.headers)) {
    const nk = interpolate(k, vars);
    if (nk) headers[nk] = interpolate(v, vars);
  }
  const auth = { ...r.auth };
  for (const [k, v] of Object.entries(auth)) {
    if (typeof v === 'string' && !['type', 'in', 'grantType'].includes(k)) auth[k] = interpolate(v, vars);
  }
  const options = { ...r.options };
  if (options.certPath) options.certPath = interpolate(options.certPath, vars);
  if (options.keyPath) options.keyPath = interpolate(options.keyPath, vars);
  return {
    ...r,
    url: interpolate(r.url, vars),
    params: r.params.map((p) => ({ ...p, key: interpolate(p.key, vars), value: interpolate(p.value, vars) })),
    headers,
    auth,
    options,
    body: interpolate(r.body, vars),
    form: r.form.map((f) => ({ ...f, key: interpolate(f.key, vars), value: interpolate(f.value, vars) })),
    pathParams: r.pathParams.map((p) => ({ ...p, value: interpolate(p.value, vars) })),
    multipart: r.multipart.map((m) => (m.type === 'file' ? m : { ...m, key: interpolate(m.key, vars), value: interpolate(m.value, vars) })),
    query: interpolate(r.query, vars),
    variables: interpolate(r.variables, vars)
  };
}

module.exports = { normalizeEnvironment, normalizePrefs, interpolate, applyVariables };
