'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { interpolate, applyVariables } = require('../../bin/models/workspace');
const { parseBru } = require('../../bin/services/codecs/bru/parser');
const { toBru } = require('../../bin/services/codecs/bru/serializer');
const { buildFetchInit, prepareHttpRequest } = require('../../bin/services/transport/http');
const { parseCookies } = require('../../bin/services/transport/nodeHttp');
const { buildGrpcArgs } = require('../../bin/services/transport/protocol');
const { applyPathParams, buildMultipartBody } = require('../../bin/services/transport/multipart');

test('unit/transport: GraphQL buildFetchInit formats query & variables', () => {
  const init = buildFetchInit({ protocol: 'graphql', url: 'https://example.test/graphql', query: 'query { viewer { id } }', variables: '{"limit": 5}' });
  assert.equal(init.method, 'POST');
  assert.equal(init.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(init.body), { query: 'query { viewer { id } }', variables: { limit: 5 } });
});

test('unit/transport: WebSocket & gRPC .bru round-trip and grpcurl args', () => {
  const wsParsed = parseBru(toBru({ name: 'Echo WS', protocol: 'ws', url: 'wss://echo.example.test', body: 'ping' }));
  assert.deepEqual([wsParsed.protocol, wsParsed.url, wsParsed.body], ['ws', 'wss://echo.example.test', 'ping']);
  const grpcArgs = buildGrpcArgs({ protocol: 'grpc', url: 'http://127.0.0.1:50051', query: 'helloworld.Greeter/SayHello', headers: { 'x-token': 'abc' }, body: '{"name":"Ada"}' });
  assert.deepEqual(grpcArgs, ['-plaintext', '-H', 'x-token: abc', '-d', '{"name":"Ada"}', '127.0.0.1:50051', 'helloworld.Greeter/SayHello']);
});

test('unit/transport: dynamic vars, applyVariables, pathParams, multipart & parseCookies', () => {
  assert.match(interpolate('id={{$uuid}}&ts={{$timestamp}}'), /^id=[0-9a-f-]{36}&ts=\d+$/);
  const resolved = applyVariables({
    method: 'POST', url: '{{base_url}}/v1/users',
    params: [{ key: 'env', value: '{{env_name}}', enabled: true }],
    headers: { 'X-Site': '{{site}}' }, auth: { type: 'bearer', token: '{{api_token}}' },
    bodyMode: 'json', body: '{"token":"{{api_token}}"}'
  }, { base_url: 'https://demo.test', env_name: 'local', site: 'demo', api_token: 'xyz' });
  assert.deepEqual([resolved.url, resolved.params[0].value, resolved.headers['X-Site'], resolved.auth.token, resolved.body], ['https://demo.test/v1/users', 'local', 'demo', 'xyz', '{"token":"xyz"}']);
  assert.equal(applyPathParams('https://api.test/users/:id/posts/{postId}', [{ key: 'id', value: '7' }, { key: 'postId', value: '99' }]), 'https://api.test/users/7/posts/99');
  const mp = buildMultipartBody([{ key: 'title', value: 'hello', type: 'text' }]);
  assert.match(mp.contentType, /^multipart\/form-data; boundary=----apimanBoundary/);
  assert.match(mp.body.toString('utf8'), /name="title"/);
  const prepared = prepareHttpRequest({
    method: 'POST', url: 'https://api.example.test/submit',
    params: [{ key: 'active', value: '1', enabled: true }, { key: 'skip', value: '0', enabled: false }],
    auth: { type: 'apikey', key: 'api_key', value: 'k123', in: 'query' },
    bodyMode: 'form', form: [{ key: 'name', value: 'Ada Lovelace', enabled: true }]
  });
  assert.equal(prepared.url, 'https://api.example.test/submit?active=1&api_key=k123');
  assert.equal(prepared.init.body, 'name=Ada+Lovelace');
  const cookies = parseCookies(['sid=abc123; Path=/; HttpOnly', 'theme=dark; Max-Age=3600']);
  assert.deepEqual(cookies.map((c) => c.name), ['sid', 'theme']);
});
