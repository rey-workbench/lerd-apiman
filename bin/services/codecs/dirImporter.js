'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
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

function findEocd(buf) {
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) return i;
  }
  throw new Error('Invalid zip archive (missing EOCD)');
}

function extractZip(zipFile, destDir) {
  const buf = fs.readFileSync(zipFile);
  const realDest = fs.realpathSync(destDir);
  const eocd = findEocd(buf);
  const totalEntries = buf.readUInt16LE(eocd + 10);
  if (totalEntries > 500) throw new Error('Zip has too many entries');
  let cdOff = buf.readUInt32LE(eocd + 16);
  let totalOut = 0;
  const maxOut = 20 * 1024 * 1024;
  for (let idx = 0; idx < totalEntries; idx++) {
    if (buf.readUInt32LE(cdOff) !== 0x02014b50) throw new Error('Invalid zip central directory');
    const method = buf.readUInt16LE(cdOff + 10);
    const compSize = buf.readUInt32LE(cdOff + 20);
    const nameLen = buf.readUInt16LE(cdOff + 28);
    const extraLen = buf.readUInt16LE(cdOff + 30);
    const commentLen = buf.readUInt16LE(cdOff + 32);
    const extAttr = buf.readUInt32LE(cdOff + 38);
    const localOff = buf.readUInt32LE(cdOff + 42);
    const rawName = buf.toString('utf8', cdOff + 46, cdOff + 46 + nameLen);
    cdOff += 46 + nameLen + extraLen + commentLen;
    if (((extAttr >>> 16) & 0o170000) === 0o120000 || rawName.startsWith('/') || rawName.includes('\\') || rawName.split('/').includes('..')) {
      throw new Error('Unsafe zip entry');
    }
    const target = path.resolve(realDest, rawName);
    if (target !== realDest && !target.startsWith(realDest + path.sep)) throw new Error('Zip slip');
    if (rawName.endsWith('/')) { fs.mkdirSync(target, { recursive: true }); continue; }
    if (buf.readUInt32LE(localOff) !== 0x04034b50) throw new Error('Invalid zip local header');
    const lNameLen = buf.readUInt16LE(localOff + 26);
    const lExtraLen = buf.readUInt16LE(localOff + 28);
    const dataStart = localOff + 30 + lNameLen + lExtraLen;
    const compBuf = buf.subarray(dataStart, dataStart + compSize);
    const remaining = maxOut - totalOut;
    let outBuf;
    if (method === 0) {
      if (compBuf.length > remaining) throw new Error('Zip exceeds 20MB limit');
      outBuf = compBuf;
    } else if (method === 8) {
      outBuf = zlib.inflateRawSync(compBuf, { maxOutputLength: remaining });
    } else {
      throw new Error(`Unsupported zip compression method: ${method}`);
    }
    totalOut += outBuf.length;
    if (totalOut > maxOut) throw new Error('Zip exceeds 20MB limit');
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, outBuf);
  }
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
