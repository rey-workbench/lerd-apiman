'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { withTmpData } = require('../helpers');

const { stripImportedLocalPaths } = require('../../bin/services/codecs/autoDetect');
const { importDirectory } = require('../../bin/services/codecs/dirImporter');
const { executeNodeHttp } = require('../../bin/services/transport/nodeHttp');
const { dispatch } = require('../../bin/api');

test('regression: stripImportedLocalPaths keeps embedded base64 and handles null nodes', () => {
  assert.equal(stripImportedLocalPaths(null), null);
  const col = stripImportedLocalPaths({
    requests: [{
      binaryPath: '/etc/passwd',
      multipart: [
        { key: 'disk', type: 'file', value: '/etc/passwd' },
        { key: 'mem', type: 'file', value: 'hello.txt', contentBase64: 'aGVsbG8=' }
      ]
    }]
  });
  assert.deepEqual([col.requests[0].binaryPath, col.requests[0].multipart[0].value, col.requests[0].multipart[1].value], ['', '', 'hello.txt']);
});

test('regression: dirImporter ignores symlinks pointing outside root folder', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'apiman-dir-'));
  const root = path.join(tmp, 'col');
  const outside = path.join(tmp, 'col2');
  fs.mkdirSync(root);
  fs.mkdirSync(outside);
  fs.writeFileSync(path.join(root, 'ok.bru'), 'meta {\n  name: OK\n}\nget {\n  url: https://api.test/ok\n}\n');
  fs.writeFileSync(path.join(outside, 'leak.bru'), 'meta {\n  name: Leak\n}\nget {\n  url: https://evil.test\n}\n');
  fs.symlinkSync(path.join(outside, 'leak.bru'), path.join(root, 'escape.bru'));
  try {
    assert.deepEqual(importDirectory(root).requests.map((r) => r.name), ['OK']);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('regression: cross-origin redirect strips Authorization & Cookie, blocks non-HTTP(S), and API send ignores saveTo', async () => {
  let seenHeaders = null;
  const targetSrv = http.createServer((req, res) => { seenHeaders = req.headers; res.end('ok'); });
  await new Promise((r) => targetSrv.listen(0, '127.0.0.1', r));
  const targetPort = targetSrv.address().port;

  const redirSrv = http.createServer((req, res) => {
    const loc = req.url === '/file' ? 'file:///etc/passwd' : `http://127.0.0.1:${targetPort}/dest`;
    res.writeHead(302, { Location: loc });
    res.end();
  });
  await new Promise((r) => redirSrv.listen(0, '127.0.0.1', r));
  const redirPort = redirSrv.address().port;

  try {
    const res = await executeNodeHttp(`http://127.0.0.1:${redirPort}/go`, { method: 'GET', headers: { Authorization: 'Bearer secret', Cookie: 'sid=1', 'X-Safe': 'yes' } }, { timeoutMs: 3000, followRedirects: true });
    assert.deepEqual([res.body, seenHeaders.authorization, seenHeaders.cookie, seenHeaders['x-safe']], ['ok', undefined, undefined, 'yes']);
    await assert.rejects(() => executeNodeHttp(`http://127.0.0.1:${redirPort}/file`, { method: 'GET', headers: {} }, { timeoutMs: 3000, followRedirects: true }), /Blocked redirect/);
    await withTmpData('apiman-saveto-', async (tmp) => {
      const forbiddenOut = path.join(tmp, 'should-not-exist.txt');
      await dispatch('send', { body: { url: `http://127.0.0.1:${targetPort}/dest`, method: 'GET', saveTo: forbiddenOut } });
      assert.equal(fs.existsSync(forbiddenOut), false);
    });
  } finally {
    targetSrv.close();
    redirSrv.close();
  }
});

test('regression: nodeHttp caps oversized streaming responses at 4MB without OOM', async () => {
  const srv = http.createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/octet-stream' });
    const chunk = Buffer.alloc(512 * 1024, 0x41);
    for (let i = 0; i < 10; i++) res.write(chunk);
    res.end();
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try {
    const res = await executeNodeHttp(`http://127.0.0.1:${srv.address().port}/big`, { method: 'GET', headers: {} }, { timeoutMs: 5000, followRedirects: false });
    assert.equal(res.status, 200);
    assert.equal(res.size, 4 * 1024 * 1024);
  } finally {
    srv.close();
  }
});
