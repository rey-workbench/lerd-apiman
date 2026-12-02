'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { normalizeCollection } = require('../../models/tree');
const { parseBru } = require('./bru/parser');
const { parseCurl } = require('./curl/parser');
const { parsePostman } = require('./postman/parser');
const { parseOpenApi, parseHar, parseInsomnia, parseThunder, parseHoppscotch } = require('./importers');
const { detectImportFormat } = require('./autoDetect');

const SKIP_DIRS = new Set(['.git', 'node_modules', '.DS_Store', '__MACOSX']);
const SKIP_BRU = new Set(['collection.bru', 'folder.bru', 'bruno.json']);

function parseJsonCollection(raw, fallbackName, site) {
  const fmt = detectImportFormat(raw);
  if (fmt === 'openapi') return parseOpenApi(raw, { name: fallbackName, site });
  if (fmt === 'har') return parseHar(raw, { name: fallbackName, site });
  if (fmt === 'insomnia') return parseInsomnia(raw, { name: fallbackName, site });
  if (fmt === 'thunder') return parseThunder(raw, { name: fallbackName, site });
  if (fmt === 'hoppscotch') return parseHoppscotch(raw, { name: fallbackName, site });
  return parsePostman(raw, { name: fallbackName, site, source: 'dir' });
}

function walkDir(dir, rootReal, site, depth = 0) {
  if (depth > 10) return { folders: [], requests: [] };
  const folders = [];
  const requests = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const ent of entries) {
    if (SKIP_DIRS.has(ent.name) || ent.name.startsWith('.')) continue;
    const full = path.join(dir, ent.name);
    const real = fs.realpathSync(full);
    if (!real.startsWith(rootReal)) continue;
    if (ent.isDirectory()) {
      const sub = walkDir(full, rootReal, site, depth + 1);
      if (sub.folders.length || sub.requests.length) folders.push({ name: ent.name, folders: sub.folders, requests: sub.requests });
      continue;
    }
    const lower = ent.name.toLowerCase();
    if (SKIP_BRU.has(lower)) continue;
    if (lower.endsWith('.bru')) requests.push(parseBru(fs.readFileSync(full, 'utf8'), ent.name.replace(/\.bru$/i, '')));
    else if (lower.endsWith('.sh') || lower.endsWith('.curl')) {
      const txt = fs.readFileSync(full, 'utf8');
      if (/^\s*curl\b/i.test(txt)) requests.push(parseCurl(txt, ent.name.replace(/\.(sh|curl)$/i, '')));
    } else if (lower.endsWith('.json')) {
      try {
        const col = parseJsonCollection(fs.readFileSync(full, 'utf8'), ent.name.replace(/\.json$/i, ''), site);
        if ((col.requests && col.requests.length) || (col.folders && col.folders.length)) folders.push({ name: col.name || ent.name.replace(/\.json$/i, ''), folders: col.folders || [], requests: col.requests || [] });
      } catch { /* ignore non-collection json */ }
    }
  }
  return { folders, requests };
}

function importDirectory(dirPath, { name, fallbackName, site = '' } = {}) {
  const realRoot = fs.realpathSync(dirPath);
  let colName = name || '';
  const brunoMeta = path.join(realRoot, 'bruno.json');
  if (!colName && fs.existsSync(brunoMeta)) {
    try { colName = JSON.parse(fs.readFileSync(brunoMeta, 'utf8')).name || ''; } catch { /* ignore */ }
  }
  colName = colName || fallbackName || path.basename(realRoot);
  const tree = walkDir(realRoot, realRoot, site);
  if (!tree.requests.length && !tree.folders.length) throw new Error(`No importable requests found in folder: ${dirPath}`);
  return normalizeCollection({ name: colName, site, source: `dir:${path.basename(realRoot)}`, folders: tree.folders, requests: tree.requests });
}

function extractZip(zipFile, destDir) {
  try { execFileSync('unzip', ['-qq', '-o', zipFile, '-d', destDir], { stdio: 'ignore' }); }
  catch { execFileSync('python3', ['-m', 'zipfile', '-e', zipFile, destDir], { stdio: 'ignore' }); }
}

function importZip({ zipPath, zipBase64, fileName, name, site = '' }) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'apiman-zip-'));
  try {
    let targetZip = zipPath;
    if (zipBase64) {
      targetZip = path.join(tmp, 'upload.zip');
      fs.writeFileSync(targetZip, Buffer.from(zipBase64, 'base64'));
    }
    const outDir = path.join(tmp, 'out');
    fs.mkdirSync(outDir);
    extractZip(targetZip, outDir);
    const top = fs.readdirSync(outDir).filter((n) => !SKIP_DIRS.has(n) && !n.startsWith('.'));
    const root = top.length === 1 && fs.statSync(path.join(outDir, top[0])).isDirectory() ? path.join(outDir, top[0]) : outDir;
    const fallbackName = fileName ? fileName.replace(/\.zip$/i, '') : path.basename(zipPath || root, '.zip');
    return importDirectory(root, { name, fallbackName, site });
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

module.exports = { importDirectory, importZip };
