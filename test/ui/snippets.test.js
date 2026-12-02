'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const UI_DIR = path.join(__dirname, '..', '..', 'ui');

test('ui/snippets: generates valid code snippets across all supported languages', () => {
  const sandbox = { window: null, console, JSON, Object, Array, String, Number, Boolean, URLSearchParams, encodeURIComponent, btoa: (s) => Buffer.from(s).toString('base64') };
  sandbox.window = sandbox;
  sandbox.window.UI = { interpolate: (s, v) => String(s || '').replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (m, k) => (k in v ? v[k] : m)) };
  const ctx = vm.createContext(sandbox);
  for (const rel of ['components/snippets/Targets.js', 'components/snippets/Generator.js']) {
    vm.runInContext(fs.readFileSync(path.join(UI_DIR, rel), 'utf8'), ctx, { filename: rel });
  }
  const req = { method: 'POST', url: '{{base}}/items', headers: { 'X-App': 'apiman' }, auth: { type: 'bearer', token: 'tok1' }, bodyMode: 'json', body: '{"a":1}' };
  const vars = { base: 'https://api.test' };
  const gen = sandbox.window.UI.generateSnippet;
  assert.match(gen('curl', req, vars), /curl -X POST 'https:\/\/api\.test\/items'/);
  assert.match(gen('fetch', req, vars), /fetch\("https:\/\/api\.test\/items"/);
  assert.match(gen('laravel', req, vars), /Http::withHeaders/);
  assert.match(gen('python_requests', req, vars), /requests\.request\("POST"/);
  assert.match(gen('go', req, vars), /http\.NewRequest/);
  for (const t of Object.keys(sandbox.window.UI.SnippetTargets)) assert.ok(gen(t, req, vars).includes('https://api.test/items'));
});
