'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { applyVariables } = require('../bin/models/workspace');
const { parseBru } = require('../bin/services/codecs/bru/parser');
const { toBru } = require('../bin/services/codecs/bru/serializer');
const { buildFetchInit, prepareHttpRequest } = require('../bin/services/transport/http');
const { parseCookies } = require('../bin/services/transport/nodeHttp');
const { buildGrpcArgs } = require('../bin/services/transport/protocol');

test('GraphQL buildFetchInit formats query & variables', () => {
  const init = buildFetchInit({
    protocol: 'graphql',
    url: 'https://example.test/graphql',
    query: 'query { viewer { id } }',
    variables: '{"limit": 5}'
  });
  assert.equal(init.method, 'POST');
  assert.equal(init.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(init.body), { query: 'query { viewer { id } }', variables: { limit: 5 } });
});

test('WebSocket & gRPC .bru round-trip and grpcurl args', () => {
  const wsBru = toBru({ name: 'Echo WS', protocol: 'ws', url: 'wss://echo.example.test', body: 'ping' });
  const wsParsed = parseBru(wsBru);
  assert.equal(wsParsed.protocol, 'ws');
  assert.equal(wsParsed.url, 'wss://echo.example.test');
  assert.equal(wsParsed.body, 'ping');

  const grpcArgs = buildGrpcArgs({
    protocol: 'grpc',
    url: 'http://127.0.0.1:50051',
    query: 'helloworld.Greeter/SayHello',
    headers: { 'x-token': 'abc' },
    body: '{"name":"Ada"}'
  });
  assert.deepEqual(grpcArgs, ['-plaintext', '-H', 'x-token: abc', '-d', '{"name":"Ada"}', '127.0.0.1:50051', 'helloworld.Greeter/SayHello']);
});

test('applyVariables interpolates across URL, params, headers, auth, and body', () => {
  const resolved = applyVariables({
    method: 'POST',
    url: '{{base_url}}/v1/users',
    params: [{ key: 'env', value: '{{env_name}}', enabled: true }],
    headers: { 'X-Site': '{{site}}' },
    auth: { type: 'bearer', token: '{{api_token}}' },
    bodyMode: 'json',
    body: '{"token":"{{api_token}}"}'
  }, { base_url: 'https://demo.test', env_name: 'local', site: 'demo', api_token: 'xyz' });

  assert.equal(resolved.url, 'https://demo.test/v1/users');
  assert.equal(resolved.params[0].value, 'local');
  assert.equal(resolved.headers['X-Site'], 'demo');
  assert.equal(resolved.auth.token, 'xyz');
  assert.equal(resolved.body, '{"token":"xyz"}');
});

test('prepareHttpRequest injects auth, query params, and form body + parseCookies', () => {
  const prepared = prepareHttpRequest({
    method: 'POST',
    url: 'https://api.example.test/submit',
    params: [{ key: 'active', value: '1', enabled: true }, { key: 'skip', value: '0', enabled: false }],
    auth: { type: 'apikey', key: 'api_key', value: 'k123', in: 'query' },
    bodyMode: 'form',
    form: [{ key: 'name', value: 'Ada Lovelace', enabled: true }]
  });
  assert.equal(prepared.url, 'https://api.example.test/submit?active=1&api_key=k123');
  assert.equal(prepared.init.headers['Content-Type'], 'application/x-www-form-urlencoded');
  assert.equal(prepared.init.body, 'name=Ada+Lovelace');

  const cookies = parseCookies(['sid=abc123; Path=/; HttpOnly', 'theme=dark; Max-Age=3600']);
  assert.equal(cookies.length, 2);
  assert.equal(cookies[0].name, 'sid');
  assert.equal(cookies[0].value, 'abc123');
  assert.equal(cookies[1].name, 'theme');
});

test('buildGrpcArgs rejects flag injection in target and method', () => {
  assert.throws(() => buildGrpcArgs({ protocol: 'grpc', url: '-plaintext' }), /Invalid gRPC target/);
  assert.throws(() => buildGrpcArgs({ protocol: 'grpc', url: '127.0.0.1:50051', query: '--import-path=/etc' }), /Invalid gRPC method/);
  const { normalizeRequest } = require('../bin/models/requestSchema');
  assert.equal(normalizeRequest({ url: 'https://demo.test' }).options.insecure, true);
  assert.equal(normalizeRequest({ url: 'https://demo.test', options: { insecure: false } }).options.insecure, false);
});
