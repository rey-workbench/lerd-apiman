'use strict';

const { readJson, writeJson } = require('./storage');

function loadJar() {
  const data = readJson('cookies.json', { cookies: [] });
  return Array.isArray(data.cookies) ? data.cookies : [];
}

function saveJar(cookies) {
  writeJson('cookies.json', { cookies: cookies.slice(-200) });
}

function parseCookieAttrs(rawAttrs = '', reqHost = '') {
  const parts = String(rawAttrs).split(';').map((s) => s.trim()).filter(Boolean);
  let cookiePath = '/';
  let explicitDomain = '';
  let secure = false;
  let expiresAt = 0;
  let expired = false;
  for (const part of parts) {
    const eq = part.indexOf('=');
    const k = (eq === -1 ? part : part.slice(0, eq)).trim().toLowerCase();
    const v = eq === -1 ? '' : part.slice(eq + 1).trim();
    if (k === 'path' && v.startsWith('/')) cookiePath = v;
    else if (k === 'domain' && v) {
      const dom = v.replace(/^\.+/, '').toLowerCase();
      if (dom && (reqHost === dom || reqHost.endsWith(`.${dom}`))) explicitDomain = dom;
    } else if (k === 'secure') secure = true;
    else if (k === 'max-age') {
      const sec = Number(v);
      if (Number.isFinite(sec)) {
        if (sec <= 0) expired = true;
        else expiresAt = Date.now() + sec * 1000;
      }
    } else if (k === 'expires' && !expiresAt) {
      const ts = Date.parse(v);
      if (Number.isFinite(ts)) {
        if (ts <= Date.now()) expired = true;
        else expiresAt = ts;
      }
    }
  }
  return { cookiePath, explicitDomain, secure, expiresAt, expired };
}

function storeCookiesFromResponse(urlStr, setCookies = []) {
  if (!setCookies.length) return loadJar();
  const host = new URL(urlStr).hostname.toLowerCase();
  const jar = loadJar();
  for (const c of setCookies) {
    if (!c || !c.name) continue;
    const { cookiePath, explicitDomain, secure, expiresAt, expired } = parseCookieAttrs(c.attrs, host);
    const domain = explicitDomain || host;
    const hostOnly = !explicitDomain;
    const idx = jar.findIndex((x) => x.domain === domain && x.path === cookiePath && x.name === c.name);
    if (expired) {
      if (idx >= 0) jar.splice(idx, 1);
      continue;
    }
    const entry = { domain, hostOnly, path: cookiePath, secure, expiresAt, name: c.name, value: c.value, updatedAt: new Date().toISOString() };
    if (idx >= 0) jar[idx] = entry;
    else jar.push(entry);
  }
  saveJar(jar);
  return jar;
}

function getCookieHeaderForUrl(urlStr) {
  const parsed = new URL(urlStr);
  const host = parsed.hostname.toLowerCase();
  const reqPath = parsed.pathname || '/';
  const isHttps = parsed.protocol === 'https:';
  const now = Date.now();
  const matches = loadJar().filter((c) => {
    if (c.expiresAt && now > c.expiresAt) return false;
    if (c.secure && !isHttps) return false;
    const domOk = c.hostOnly === false
      ? (host === c.domain || host.endsWith(`.${c.domain}`))
      : host === c.domain;
    if (!domOk) return false;
    const p = c.path || '/';
    return reqPath === p || (p.endsWith('/') ? reqPath.startsWith(p) : reqPath.startsWith(`${p}/`));
  });
  return matches.map((c) => `${c.name}=${c.value}`).join('; ');
}

function clearCookies(domain = '') {
  const next = domain ? loadJar().filter((c) => c.domain !== domain.toLowerCase()) : [];
  saveJar(next);
  return next;
}

module.exports = { loadJar, storeCookiesFromResponse, getCookieHeaderForUrl, clearCookies };