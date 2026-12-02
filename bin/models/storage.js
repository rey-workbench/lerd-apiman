'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { normalizeCollection } = require('./tree');

const dataDir = () => process.env.LERD_PLUGIN_DATA || path.join(__dirname, '..', '..', '.data');
const filePath = (name) => path.join(dataDir(), name);

function readJson(name, fallback) {
  try {
    return JSON.parse(fs.readFileSync(filePath(name), 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJson(name, data) {
  fs.mkdirSync(dataDir(), { recursive: true });
  const file = filePath(name);
  const tmp = `${file}.tmp.${process.pid}`;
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
