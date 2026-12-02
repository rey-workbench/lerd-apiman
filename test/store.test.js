'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { normalizePrefs, countRequests, firstRequestInTree } = {
  ...require('../bin/models/workspace'),
  ...require('../bin/models/tree')
};
const colModel = require('../bin/models/collectionModel');
const reqModel = require('../bin/models/requestModel');
const envModel = require('../bin/models/envModel');
const historyModel = require('../bin/models/historyModel');
const { dispatch } = require('../bin/api');

function withTempData(prefix, fn) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const prev = process.env.LERD_PLUGIN_DATA;
  process.env.LERD_PLUGIN_DATA = tmp;
  const cleanup = () => {
    if (prev === undefined) delete process.env.LERD_PLUGIN_DATA;
    else process.env.LERD_PLUGIN_DATA = prev;
    fs.rmSync(tmp, { recursive: true, force: true });
  };
  try {
    const res = fn();
    return res && typeof res.then === 'function' ? res.finally(cleanup) : (cleanup(), res);
  } catch (e) { cleanup(); throw e; }
}

test('store CRUD: collections, duplicate, environments, history cap, prefs', () => {
  withTempData('apiman-test-', () => {
    const col = colModel.upsertCollectionMeta({ name: 'Core API' });
    const saved = reqModel.upsertRequest({
      collectionId: col.id,
      request: { name: 'Ping', method: 'GET', url: 'https://demo.test/ping' }
    });
    const dup = reqModel.duplicateRequest({ collectionId: col.id, requestId: saved.request.id });
    assert.equal(dup.collection.requests.length, 2);
    assert.match(dup.request.name, /\(Copy\)$/);

    const envState = envModel.upsertEnvironment({
      id: 'env_local',
      name: 'Local',
      variables: [{ key: 'host', value: 'demo.test', secret: false, enabled: true }]
    });
    assert.equal(envState.environments.length, 1);
    assert.equal(envModel.setActiveEnvironment('env_local').activeEnvId, 'env_local');

    for (let i = 0; i < 55; i++) {
      historyModel.addHistoryEntry({ method: 'GET', url: `https://demo.test/${i}`, status: 200, durationMs: i, ok: true, request: { url: `https://demo.test/${i}` } });
    }
    assert.equal(historyModel.loadHistory().length, 50);

    const prefs = historyModel.savePrefs({ layout: 'vertical', sidebarWidth: 999, fontSize: 14 });
    assert.equal(prefs.layout, 'vertical');
    assert.equal(prefs.sidebarWidth, 520);
    assert.equal(prefs.fontSize, 14);
    assert.deepEqual(normalizePrefs({ windowHeight: 50 }).windowHeight, 420);
  });
});

test('store nested folder tree CRUD (3 levels deep)', () => {
  withTempData('apiman-tree-', () => {
    const col = colModel.upsertCollectionMeta({ name: 'Platform API' });
    const f1 = colModel.upsertFolder({ collectionId: col.id, name: 'v1' });
    const f2 = colModel.upsertFolder({ collectionId: col.id, parentFolderId: f1.folder.id, name: 'Auth' });
    const f3 = colModel.upsertFolder({ collectionId: col.id, parentFolderId: f2.folder.id, name: 'OAuth' });

    const saved = reqModel.upsertRequest({
      collectionId: col.id,
      folderId: f3.folder.id,
      request: { name: 'Issue Token', method: 'POST', url: 'https://demo.test/oauth/token' }
    });
    assert.equal(saved.folderId, f3.folder.id);

    const dup = reqModel.duplicateRequest({ collectionId: col.id, requestId: saved.request.id });
    assert.equal(dup.folderId, f3.folder.id);
    assert.equal(countRequests(dup.collection), 2);
    assert.equal(firstRequestInTree(dup.collection).id, saved.request.id);

    const afterReqDel = colModel.deleteItem({ collectionId: col.id, requestId: dup.request.id });
    assert.equal(countRequests(afterReqDel[0]), 1);

    const afterFldDel = colModel.deleteItem({ collectionId: col.id, folderId: f2.folder.id });
    assert.equal(countRequests(afterFldDel[0]), 0);
    assert.equal(afterFldDel[0].folders[0].folders.length, 0);
  });
});

test('API dispatch ignores query/body action overrides and rejects empty action', async () => {
  await assert.rejects(() => dispatch('', { body: { _action: 'env' }, query: new URLSearchParams('action=send') }), /Unknown API action/);
  await withTempData('apiman-api-', async () => {
    const out = await dispatch('list', { body: { _action: 'env', action: 'upsert', name: 'Evil' }, query: new URLSearchParams('action=send') });
    assert.deepEqual(out.environments, []);
  });
});
