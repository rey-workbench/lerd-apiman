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
    if (SKIP_DIRS.has(ent.name) || ent.name.startsWith('.') || ent.isSymbolicLink()) continue;
    const full = path.join(dir, ent.name);
    const real = fs.realpathSync(full);
    if (real !== rootReal && !real.startsWith(rootReal + path.sep)) continue;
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

const PY_UNZIP = "import os,sys,zipfile;z=zipfile.ZipFile(sys.argv[1]);d=os.path.realpath(sys.argv[2]);ns=z.infolist();t=0\nif len(ns)>500: raise SystemExit('Zip has too many entries')\nfor i in ns:\n if (i.external_attr>>16)&0o170000==0o120000 or i.filename.startswith('/') or '..' in i.filename.split('/'): raise SystemExit('Unsafe zip entry')\n t+=i.file_size\n if t>20*1024*1024: raise SystemExit('Zip exceeds 20MB limit')\n p=os.path.realpath(os.path.join(d,i.filename))\n if p!=d and not p.startswith(d+os.sep): raise SystemExit('Zip slip')\n if not i.is_dir(): os.makedirs(os.path.dirname(p),exist_ok=True); open(p,'wb').write(z.read(i))";

function extractZip(zipFile, destDir) {
  execFileSync('python3', ['-c', PY_UNZIP, zipFile, destDir], { stdio: 'pipe' });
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
