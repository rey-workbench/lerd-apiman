'use strict';

const { readJson, writeJson } = require('./storage');

function loadJar() {
  const data = readJson('cookies.json', { cookies: [] });
  return Array.isArray(data.cookies) ? data.cookies : [];
}

function saveJar(cookies) {
  writeJson('cookies.json', { cookies: cookies.slice(0, 200) });
}

function storeCookiesFromResponse(urlStr, setCookies = []) {
  if (!setCookies.length) return loadJar();
  const host = new URL(urlStr).hostname.toLowerCase();
  const jar = loadJar();
  for (const c of setCookies) {
    if (!c || !c.name) continue;
    const pathMatch = String(c.attrs || '').match(/path=([^;]+)/i);
    const cookiePath = pathMatch ? pathMatch[1].trim() : '/';
    const idx = jar.findIndex((x) => x.domain === host && x.path === cookiePath && x.name === c.name);
    const entry = { domain: host, path: cookiePath, name: c.name, value: c.value, updatedAt: new Date().toISOString() };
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
  const matches = loadJar().filter((c) => (host === c.domain || host.endsWith(`.${c.domain}`)) && reqPath.startsWith(c.path || '/'));
  return matches.map((c) => `${c.name}=${c.value}`).join('; ');
}

function clearCookies(domain = '') {
  const next = domain ? loadJar().filter((c) => c.domain !== domain.toLowerCase()) : [];
  saveJar(next);
  return next;
}

module.exports = { loadJar, storeCookiesFromResponse, getCookieHeaderForUrl, clearCookies };