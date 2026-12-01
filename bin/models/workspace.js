'use strict';

const { uid, clamp, normalizeRequest } = require('./request');

const FONT_SIZES = [12, 13, 14, 15];

function normalizeEnvironment(raw = {}) {
  const vars = Array.isArray(raw.variables)
    ? raw.variables
        .filter((v) => v && typeof v === 'object' && (String(v.key ?? '') || String(v.value ?? '')))
        .map((v) => ({
          key: String(v.key ?? ''),
          value: String(v.value ?? ''),
          secret: Boolean(v.secret),
          enabled: v.enabled !== false && v.disabled !== true
        }))
    : [];
  return {
    id: String(raw.id || uid('env')),
    name: String(raw.name || 'Environment').slice(0, 80),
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

function interpolate(str, vars = {}) {
  if (typeof str !== 'string' || !str.includes('{{')) return str;
  return str.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (match, key) => (
    Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : match
  ));
}

function applyVariables(rawReq, vars = {}) {
  const r = normalizeRequest(rawReq);
  const headers = {};
  for (const [k, v] of Object.entries(r.headers)) {
    const nk = interpolate(k, vars);
    if (nk) headers[nk] = interpolate(v, vars);
  }
  return {
    ...r,
    url: interpolate(r.url, vars),
    params: r.params.map((p) => ({ ...p, key: interpolate(p.key, vars), value: interpolate(p.value, vars) })),
    headers,
    auth: {
      ...r.auth,
      token: interpolate(r.auth.token, vars),
      username: interpolate(r.auth.username, vars),
      password: interpolate(r.auth.password, vars),
      key: interpolate(r.auth.key, vars),
      value: interpolate(r.auth.value, vars)
    },
    body: interpolate(r.body, vars),
    form: r.form.map((f) => ({ ...f, key: interpolate(f.key, vars), value: interpolate(f.value, vars) })),
    query: interpolate(r.query, vars),
    variables: interpolate(r.variables, vars)
  };
}

module.exports = { normalizeEnvironment, normalizePrefs, interpolate, applyVariables };
