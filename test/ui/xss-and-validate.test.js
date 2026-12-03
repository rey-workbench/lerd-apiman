'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const UI_DIR = path.join(__dirname, '..', '..', 'ui');

function loadUiHelpers() {
  const sandbox = { window: null, document: { body: {}, documentElement: {} }, console, JSON, Object, Array, String, Number, Boolean, RegExp, URL };
  sandbox.window = sandbox;
  sandbox.window.UI = {};
  const ctx = vm.createContext(sandbox);
  for (const rel of ['components/common/Dom.js', 'models/validate.js', 'components/common/UrlInput.js', 'components/snippets/SyntaxHighlight.js']) {
    vm.runInContext(fs.readFileSync(path.join(UI_DIR, rel), 'utf8'), ctx, { filename: rel });
  }
  return sandbox.window.UI;
}

test('ui/security: escapeHtml, highlightUrl & highlightSnippet neutralize XSS payloads', () => {
  const UI = loadUiHelpers();
  const xss = '<script>alert(1)</script>"\'><img src=x onerror=alert(1)>';
  const esc = UI.escapeHtml(xss);
  assert.equal(esc.includes('<script>'), false);
  assert.equal(esc.includes('<img'), false);
  const hlUrl = UI.highlightUrl(`https://api.test/${xss}?q={{var}}`, { var: '1' });
  assert.equal(hlUrl.includes('<script>'), false);
  assert.equal(hlUrl.includes('<img'), false);
  const hlCode = UI.highlightSnippet(`curl "https://a.test/${xss}"`, 'curl');
  assert.equal(hlCode.includes('<script>'), false);
  assert.equal(hlCode.includes('<img'), false);
});

test('ui/validate: validateRequest catches missing URL, invalid protocol, and missing bearer token', () => {
  const UI = loadUiHelpers();
  assert.ok(UI.validateRequest({ protocol: 'http', url: '' }));
  assert.ok(UI.validateRequest({ protocol: 'http', url: 'example.test/no-scheme' }));
  assert.ok(UI.validateRequest({ protocol: 'http', url: 'https://api.test', auth: { type: 'bearer', token: '' } }));
  assert.equal(UI.validateRequest({ protocol: 'http', url: 'https://api.test', auth: { type: 'bearer', token: 'ok' } }), null);
});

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
