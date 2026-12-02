'use strict';

const { uid, normalizeRequest } = require('./requestSchema');
const { normalizePrefs } = require('./workspace');
const { readJson, writeJson } = require('./storage');

function loadHistory(site = '') {
  const parsed = readJson('history.json', { history: [] });
  const list = Array.isArray(parsed.history) ? parsed.history : [];
  return site ? list.filter((h) => !h.site || h.site === site) : list;
}

function addHistoryEntry(entry) {
  const parsed = readJson('history.json', { history: [] });
  const list = Array.isArray(parsed.history) ? parsed.history : [];
  const item = {
    id: uid('hist'),
    timestamp: new Date().toISOString(),
    site: String(entry.site || ''),
    protocol: String(entry.protocol || 'http'),
    method: String(entry.method || 'GET'),
    url: String(entry.url || ''),
    status: Number(entry.status || 0),
    statusText: String(entry.statusText || ''),
    durationMs: Number(entry.durationMs || 0),
    size: Number(entry.size || 0),
    ok: Boolean(entry.ok),
    request: normalizeRequest(entry.request)
  };
  const next = [item, ...list].slice(0, 50);
  writeJson('history.json', { history: next });
  return item;
}

function clearHistory(site = '') {
  const parsed = readJson('history.json', { history: [] });
  const list = Array.isArray(parsed.history) ? parsed.history : [];
  const next = site ? list.filter((h) => h.site && h.site !== site) : [];
  writeJson('history.json', { history: next });
  return next;
}

function loadPrefs() {
  return normalizePrefs(readJson('prefs.json', {}));
}

function savePrefs(patch) {
  const next = normalizePrefs({ ...loadPrefs(), ...(patch || {}) });
  writeJson('prefs.json', next);
  return next;
}

module.exports = { loadHistory, addHistoryEntry, clearHistory, loadPrefs, savePrefs };
