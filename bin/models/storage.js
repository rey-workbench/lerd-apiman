'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { normalizeCollection } = require('./tree');

const dataDir = () => process.env.LERD_PLUGIN_DATA || path.join(__dirname, '..', '..', '.data');
const filePath = (name) => path.join(dataDir(), name);

function readJson(name, fallback) {
  const file = filePath(name);
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    if (err && err.code === 'ENOENT') return fallback;
    try {
      if (fs.existsSync(file)) fs.copyFileSync(file, `${file}.corrupt.${Date.now()}`);
    } catch { /* ignore backup error */ }
    throw new Error(`Failed to read ${name}: ${err.message}`);
  }
}

function writeJson(name, data) {
  fs.mkdirSync(dataDir(), { recursive: true });
  const file = filePath(name);
  const tmp = `${file}.tmp.${process.pid}.${crypto.randomBytes(4).toString('hex')}`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file);
}

function loadStore() {
  const parsed = readJson('collections.json', { collections: [] });
  return { collections: Array.isArray(parsed.collections) ? parsed.collections.map(normalizeCollection) : [] };
}

function saveStore(store) {
  writeJson('collections.json', { collections: store.collections.map(normalizeCollection) });
}

module.exports = { readJson, writeJson, loadStore, saveStore };
