'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { evalJsonPath, runAssertions } = require('../../bin/services/runner');
const { collectMockRoutes } = require('../../bin/services/mock');
const { normalizeRequest } = require('../../bin/models/requestSchema');
const { normalizePrefs } = require('../../bin/models/workspace');

test('unit/runner: evalJsonPath and runAssertions cover eq, ne, contains, exists, lt', () => {
  const res = { status: 200, durationMs: 40, isJson: true, headers: { 'x-req': 'ok-val' }, body: '{"data":{"id":9,"items":["a","b"]}}' };
  assert.equal(evalJsonPath(JSON.parse(res.body), '$.data.id'), 9);
  assert.equal(evalJsonPath(JSON.parse(res.body), 'data.items[1]'), 'b');
  const checks = runAssertions([
    { type: 'status', op: 'eq', expected: '200' },
    { type: 'status', op: 'ne', expected: '500' },
    { type: 'duration', op: 'lt', expected: '100' },
    { type: 'header', target: 'X-Req', op: 'contains', expected: 'ok' },
    { type: 'jsonpath', target: 'data.id', op: 'exists' }
  ], res);
  assert.ok(checks.every((c) => c.ok));
});

test('unit/runner: collectMockRoutes uses saved examples and normalizeRequest/Prefs clamps defaults', () => {
  const routes = collectMockRoutes({
    requests: [{ method: 'GET', url: '{{base_url}}/users', examples: [{ status: 201, contentType: 'application/json', body: '{"ok":1}' }] }],
    folders: [{ name: 'Sub', requests: [{ method: 'POST', url: 'https://api.test/items', body: '{"id":2}' }] }]
  });
  assert.deepEqual(routes.map((r) => [r.method, r.path, r.status]), [['GET', '/users', 201], ['POST', '/items', 200]]);
  assert.equal(normalizeRequest({ url: 'https://demo.test' }).options.insecure, true);
  assert.equal(normalizeRequest({ url: 'https://demo.test', options: { insecure: false } }).options.insecure, false);
  assert.equal(normalizePrefs({ windowHeight: 50, sidebarWidth: 999 }).sidebarWidth, 520);
  assert.equal(normalizePrefs({ windowHeight: 50 }).windowHeight, 420);
});
