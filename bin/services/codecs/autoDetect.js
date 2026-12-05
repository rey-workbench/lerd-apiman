'use strict';

const fs = require('node:fs');
const { isProcPath } = require('../auth/vault');

function resolveLocalFile(raw) {
  const s = String(raw || '').trim();
  if (!s || s.includes('\n') || /^https?:\/\//i.test(s) || s.startsWith('{') || s.startsWith('[')) return null;
  if (isProcPath(s)) throw new Error('Reading /proc/* is forbidden');
  try {
    if (fs.existsSync(s) && fs.statSync(s).isFile()) return fs.readFileSync(s, 'utf8');
  } catch { /* ignore */ }
  return null;
}

function detectImportFormat(text) {
  const s = String(text || '').trim();
  if (/^curl\b/i.test(s)) return 'curl';
  if (/meta\s*\{/.test(s) && /(get|post|put|patch|delete|head|options|http)\s*\{/i.test(s)) return 'bru';
  if (s.startsWith('{') || s.startsWith('[')) {
    try {
      const d = JSON.parse(s);
      if (d && typeof d === 'object') {
        if (d.openapi || d.swagger) return 'openapi';
        if (d.log && Array.isArray(d.log.entries)) return 'har';
        if (d._type === 'export' && Array.isArray(d.resources)) return 'insomnia';
        if (d.client === 'Thunder Client' || d.colName) return 'thunder';
        if (d.v !== undefined && (Array.isArray(d.folders) || Array.isArray(d.requests))) return 'hoppscotch';
        return 'postman';
      }
    } catch { /* fall through */ }
  }
  if (/^[A-Za-z_][A-Za-z0-9_]*=/m.test(s)) return 'dotenv';
  return 'postman';
}

function rewriteImportUrl(rawUrl) {
  const u = new URL(rawUrl);
  if (!['http:', 'https:'].includes(u.protocol)) throw new Error('Invalid URL protocol');
  const doc = u.hostname === 'documenter.getpostman.com' && u.pathname.match(/\/view\/(\d+)\/([^/?#]+)/);
  if (doc) return `https://documenter.gw.postman.com/api/collections/${doc[2]}/${doc[1]}?segregateAuth=true&versionTag=latest`;
  const gh = u.hostname === 'github.com' && u.pathname.match(/^\/([^/]+)\/([^/]+)\/blob\/(.+)$/);
  return gh ? `https://raw.githubusercontent.com/${gh[1]}/${gh[2]}/${gh[3]}` : rawUrl;
}

async function fetchAutoUrl(rawUrl) {
  const res = await fetch(rewriteImportUrl(rawUrl), { headers: { Accept: 'application/json, text/plain, */*' } });
  if (!res.ok) throw new Error(`Import URL fetch failed: HTTP ${res.status}`);
  const text = await res.text();
  if (/^\s*<!doctype|^\s*<html/i.test(text)) return { fallbackOpenApi: true };
  return { text };
}

function stripImportedLocalPaths(node) {
  if (!node || typeof node !== 'object') return node;
  for (const r of node.requests || []) {
    r.binaryPath = '';
    if (r.options) { delete r.options.certPath; delete r.options.keyPath; }
    for (const m of r.multipart || []) if (m.type === 'file' && !m.contentBase64) m.value = '';
  }
  for (const f of node.folders || []) stripImportedLocalPaths(f);
  return node;
}

module.exports = { resolveLocalFile, detectImportFormat, rewriteImportUrl, fetchAutoUrl, stripImportedLocalPaths };
