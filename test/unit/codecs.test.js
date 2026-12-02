'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { countRequests, firstRequestInTree } = require('../../bin/models/tree');
const { parseBru } = require('../../bin/services/codecs/bru/parser');
const { toBru } = require('../../bin/services/codecs/bru/serializer');
const { parsePostman } = require('../../bin/services/codecs/postman/parser');
const { toPostman } = require('../../bin/services/codecs/postman/serializer');
const { parseCurl } = require('../../bin/services/codecs/curl/parser');
const { toCurl } = require('../../bin/services/codecs/curl/serializer');
const { parseOpenApi, parseHar, parseInsomnia, parseDotEnv, parseThunder, parseHoppscotch } = require('../../bin/services/codecs/importers');
const { detectImportFormat, rewriteImportUrl } = require('../../bin/services/codecs/autoDetect');
const { toMarkdownDocs, toOpenApi } = require('../../bin/services/codecs/exporters');

test('unit/codecs: .bru round-trip (REST + Auth + Params)', () => {
  const bru = 'meta {\n  name: Create User\n  type: http\n}\n\npost {\n  url: https://api.example.test/users\n  body: json\n  auth: bearer\n}\n\nparams:query {\n  page: 2\n}\n\nheaders {\n  X-Trace: abc\n}\n\nauth:bearer {\n  token: tok123\n}\n\nbody:json {\n  {"name": "Ada"}\n}\n';
  const parsed = parseBru(bru);
  assert.deepEqual([parsed.name, parsed.method, parsed.url, parsed.headers['X-Trace'], parsed.auth.type, parsed.auth.token, parsed.params[0].key], ['Create User', 'POST', 'https://api.example.test/users', 'abc', 'bearer', 'tok123', 'page']);
  const out = toBru(parsed);
  assert.match(out, /post \{/);
  assert.match(out, /auth:bearer \{/);
});

test('unit/codecs: Postman v2.1 nested round-trip', () => {
  const col = parsePostman({
    info: { name: 'Demo' },
    item: [{ name: 'Users', item: [{ name: 'Admin', item: [{ name: 'List', request: { method: 'GET', url: { raw: 'https://example.test/users', query: [{ key: 'limit', value: '10' }] }, auth: { type: 'bearer', bearer: [{ key: 'token', value: 'secret' }] }, header: [{ key: 'Accept', value: 'application/json' }] } }] }] }]
  });
  const nested = col.folders[0].folders[0].requests[0];
  assert.deepEqual([col.name, col.folders[0].name, nested.name, nested.auth.type, countRequests(col), firstRequestInTree(col).id], ['Demo', 'Users', 'List', 'bearer', 1, nested.id]);
  const exp = toPostman(col);
  assert.equal(exp.item[0].item[0].item[0].request.url.raw, 'https://example.test/users');
});

test('unit/codecs: cURL parse & serialize round-trip', () => {
  const req = parseCurl(`curl -X POST 'https://api.example.test/items' -k -H 'Authorization: Bearer tok_1' -H 'X-App: lerd' -d '{"title":"Demo"}'`);
  assert.deepEqual([req.method, req.url, req.auth.type, req.auth.token, req.headers['X-App'], req.options.insecure, req.bodyMode], ['POST', 'https://api.example.test/items', 'bearer', 'tok_1', 'lerd', true, 'json']);
  const out = toCurl(req);
  assert.match(out, /curl -X POST 'https:\/\/api\.example\.test\/items'/);
  assert.match(out, /-k/);
});

test('unit/codecs: OpenAPI, HAR, Insomnia, Thunder, Hoppscotch, .env, autoDetect & exporters', () => {
  const oa = parseOpenApi({ openapi: '3.0.0', info: { title: 'Users API' }, servers: [{ url: 'https://api.test' }], paths: { '/users': { get: { summary: 'List', tags: ['Users'] } } } });
  assert.equal(oa.folders[0].name, 'Users');
  assert.match(toMarkdownDocs(oa), /# Users API/);
  assert.equal(toOpenApi(oa).openapi, '3.0.3');
  assert.equal(parseHar({ log: { entries: [{ request: { method: 'GET', url: 'https://api.test/ping', headers: [] } }] } }).requests[0].url, 'https://api.test/ping');
  assert.equal(parseInsomnia({ resources: [{ _type: 'request', method: 'POST', url: 'https://api.test/items', name: 'Create' }] }).requests[0].method, 'POST');
  assert.equal(parseThunder({ collectionName: 'T', requests: [{ method: 'GET', url: 'https://t.test/a' }] }).requests[0].url, 'https://t.test/a');
  assert.equal(parseHoppscotch({ name: 'H', requests: [{ method: 'POST', endpoint: 'https://h.test/b' }] }).requests[0].method, 'POST');
  const envVars = parseDotEnv('APP_KEY=123\nAPI_SECRET=xyz\n# comment');
  assert.deepEqual([envVars.length, envVars[1].secret], [2, true]);
  assert.equal(detectImportFormat('curl https://a.test'), 'curl');
  assert.equal(detectImportFormat('APP_KEY=123'), 'dotenv');
  assert.equal(rewriteImportUrl('https://github.com/o/r/blob/main/a.json'), 'https://raw.githubusercontent.com/o/r/main/a.json');
});
