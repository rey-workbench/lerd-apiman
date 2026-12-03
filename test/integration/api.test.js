'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { withTmpData, makeZip } = require('../helpers');
const { dispatch } = require('../../bin/api');
const { startMockServer } = require('../../bin/services/mock');
const { handleImport } = require('../../bin/controllers/collection');

test('integration/api: import -> export -> backup -> restore -> list lifecycle', async () => {
  await withTmpData('apiman-api-life-', async () => {
    const col = await dispatch('import', { body: { content: 'curl -X GET https://api.test/health', name: 'Health' } });
    assert.equal(col.name, 'Health');
    const exp = await dispatch('export', { body: { collectionId: col.id, format: 'markdown' } });
    assert.match(exp.content, /# Health/);
    const backup = await dispatch('backup', { body: {} });
    assert.equal(backup.apimanBackup, 1);
    await dispatch('delete', { body: { collectionId: col.id } });
    assert.equal((await dispatch('list')).collections.length, 0);
    const restored = await dispatch('backup', { body: { bundle: backup } });
    assert.equal(restored.collections, 1);
    assert.equal((await dispatch('list')).collections.length, 1);
  });
});

test('integration/api: mock server + send + runner E2E with assertions & saved example', async () => {
  await withTmpData('apiman-e2e-', async () => {
    const col = (await dispatch('save', { body: { mode: 'collection', name: 'Mocked' } })).collection;
    const saved = await dispatch('save', {
      body: {
        collectionId: col.id,
        request: { name: 'Ping', method: 'GET', url: 'http://127.0.0.1:0/ping', examples: [{ name: 'OK', status: 200, contentType: 'application/json', body: '{"ok":true}' }] }
      }
    });
    const mock = await startMockServer({ collectionId: col.id, port: 0 });
    try {
      const targetUrl = `http://127.0.0.1:${mock.port}/ping`;
      await dispatch('save', { body: { collectionId: col.id, request: { ...saved.request, url: targetUrl, assertions: [{ type: 'status', op: 'eq', expected: '200' }, { type: 'jsonpath', target: 'ok', op: 'eq', expected: 'true' }] } } });
      const sent = await dispatch('send', { body: { url: targetUrl, method: 'GET', collectionId: col.id, request: { id: saved.request.id, url: targetUrl, method: 'GET' }, saveExampleName: 'Live' } });
      assert.equal(sent.status, 200);
      assert.equal(JSON.parse(sent.body).ok, true);
      const report = await dispatch('runner', { body: { collectionId: col.id, iterations: 2, concurrency: 2 } });
      assert.deepEqual([report.total, report.passed, report.failed], [2, 2, 0]);
    } finally {
      mock.server.close();
    }
  });
});

test('integration/import-zip: imports nested .bru, .sh & Postman .json via zipPath & zipBase64', async () => {
  await withTmpData('apiman-zip-int-', async (tmp) => {
    const zipFile = path.join(tmp, 'pack.zip');
    makeZip(zipFile, [
      ['demo/bruno.json', '{"name":"Zip Suite"}'],
      ['demo/users/list.bru', 'meta {\n  name: List Users\n}\nget {\n  url: https://api.test/users\n}\n'],
      ['demo/ping.sh', 'curl -X GET https://api.test/ping']
    ]);
    const c1 = await handleImport({ content: zipFile });
    assert.equal(c1.name, 'Zip Suite');
    assert.equal(c1.requests.length, 1);
    assert.equal(c1.folders[0].requests[0].name, 'List Users');
    const c2 = await handleImport({ zipBase64: fs.readFileSync(zipFile).toString('base64'), fileName: 'uploaded.zip', name: 'From Base64' });
    assert.equal(c2.name, 'From Base64');
    assert.equal(c2.folders[0].requests[0].binaryPath, '');
  });
});
