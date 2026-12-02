'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { countRequests, firstRequestInTree } = require('../bin/models/tree');
const { parseBru } = require('../bin/services/codecs/bru/parser');
const { toBru } = require('../bin/services/codecs/bru/serializer');
const { parsePostman } = require('../bin/services/codecs/postman/parser');
const { toPostman } = require('../bin/services/codecs/postman/serializer');
const { parseCurl } = require('../bin/services/codecs/curl/parser');
const { toCurl } = require('../bin/services/codecs/curl/serializer');

test('.bru round-trip (REST + GraphQL + Auth)', () => {
  const bru = `meta {\n  name: Create User\n  type: http\n}\n\npost {\n  url: https://api.example.test/users\n  body: json\n  auth: bearer\n}\n\nparams:query {\n  page: 2\n}\n\nheaders {\n  X-Trace: abc\n}\n\nauth:bearer {\n  token: tok123\n}\n\nbody:json {\n  {"name": "Ada"}\n}\n`;
  const parsed = parseBru(bru);
  assert.equal(parsed.name, 'Create User');
  assert.equal(parsed.method, 'POST');
  assert.equal(parsed.url, 'https://api.example.test/users');
  assert.equal(parsed.headers['X-Trace'], 'abc');
  assert.equal(parsed.auth.type, 'bearer');
  assert.equal(parsed.auth.token, 'tok123');
  assert.equal(parsed.params[0].key, 'page');
  const out = toBru(parsed);
  assert.match(out, /post \{/);
  assert.match(out, /auth:bearer \{/);
});

test('Postman v2.1 import & export round-trip with nested folders, auth & params', () => {
  const col = parsePostman({
    info: { name: 'Demo' },
    item: [{
      name: 'Users',
      item: [{
        name: 'Admin',
        item: [{
          name: 'List',
          request: {
            method: 'GET',
            url: { raw: 'https://example.test/users', query: [{ key: 'limit', value: '10' }] },
            auth: { type: 'bearer', bearer: [{ key: 'token', value: 'secret' }] },
            header: [{ key: 'Accept', value: 'application/json' }]
          }
        }]
      }]
    }]
  });
  assert.equal(col.name, 'Demo');
  assert.equal(col.folders[0].name, 'Users');
  assert.equal(col.folders[0].folders[0].name, 'Admin');
  const nestedReq = col.folders[0].folders[0].requests[0];
  assert.equal(nestedReq.name, 'List');
  assert.equal(nestedReq.auth.type, 'bearer');
  assert.equal(nestedReq.params[0].key, 'limit');
  assert.equal(countRequests(col), 1);
  assert.equal(firstRequestInTree(col).id, nestedReq.id);
  const exported = toPostman(col);
  assert.equal(exported.item[0].name, 'Users');
  assert.equal(exported.item[0].item[0].name, 'Admin');
  assert.equal(exported.item[0].item[0].item[0].request.url.raw, 'https://example.test/users');
  assert.equal(exported.item[0].item[0].item[0].request.auth.type, 'bearer');
});

test('cURL parse & serialize round-trip', () => {
  const cmd = `curl -X POST 'https://api.example.test/items' -k -H 'Authorization: Bearer tok_1' -H 'X-App: lerd' -d '{"title":"Demo"}'`;
  const req = parseCurl(cmd);
  assert.equal(req.method, 'POST');
  assert.equal(req.url, 'https://api.example.test/items');
  assert.equal(req.auth.type, 'bearer');
  assert.equal(req.auth.token, 'tok_1');
  assert.equal(req.headers['X-App'], 'lerd');
  assert.equal(req.options.insecure, true);
  assert.equal(req.bodyMode, 'json');
  const exported = toCurl(req);
  assert.match(exported, /curl -X POST 'https:\/\/api\.example\.test\/items'/);
  assert.match(exported, /-k/);
  assert.match(exported, /Authorization: Bearer tok_1/);
});
