'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { withTmpData } = require('../helpers');
const { countRequests, firstRequestInTree } = require('../../bin/models/tree');
const colModel = require('../../bin/models/collection');
const reqModel = require('../../bin/models/request');
const envModel = require('../../bin/models/env');
const historyModel = require('../../bin/models/history');
const cookieModel = require('../../bin/models/cookie');

test('integration/store: collections, duplicate, examples, envs, history cap, prefs & cookies', () => {
  withTmpData('apiman-store-', () => {
    const col = colModel.upsertCollectionMeta({ name: 'Core API' });
    const saved = reqModel.upsertRequest({ collectionId: col.id, request: { name: 'Ping', method: 'GET', url: 'https://demo.test/ping' } });
    const dup = reqModel.duplicateRequest({ collectionId: col.id, requestId: saved.request.id });
    assert.equal(dup.collection.requests.length, 2);
    assert.match(dup.request.name, /\(Copy\)$/);

    const ex = reqModel.saveExample({ collectionId: col.id, requestId: saved.request.id, example: { name: '200 OK', status: 200, body: '{"pong":true}' } });
    assert.equal(ex.request.examples.length, 1);
    const delEx = reqModel.deleteExample({ collectionId: col.id, requestId: saved.request.id, exampleId: ex.example.id });
    assert.equal(delEx.request.examples.length, 0);

    const envState = envModel.upsertEnvironment({ id: 'env_local', name: 'Local', variables: [{ key: 'host', value: 'demo.test', secret: false, enabled: true }] });
    assert.equal(envState.environments.length, 1);
    assert.equal(envModel.setActiveEnvironment('env_local').activeEnvId, 'env_local');

    for (let i = 0; i < 55; i++) historyModel.addHistoryEntry({ method: 'GET', url: `https://demo.test/${i}`, status: 200, durationMs: i, ok: true, request: { url: `https://demo.test/${i}` } });
    assert.equal(historyModel.loadHistory().length, 50);

    const prefs = historyModel.savePrefs({ layout: 'vertical', sidebarWidth: 999, fontSize: 14 });
    assert.deepEqual([prefs.layout, prefs.sidebarWidth, prefs.fontSize], ['vertical', 520, 14]);

    cookieModel.storeCookiesFromResponse('https://shop.test/login', [{ name: 'sid', value: 'abc', attrs: 'Path=/; HttpOnly' }]);
    assert.equal(cookieModel.getCookieHeaderForUrl('https://shop.test/api/orders'), 'sid=abc');
    cookieModel.clearCookies('shop.test');
    assert.equal(cookieModel.getCookieHeaderForUrl('https://shop.test/api/orders'), '');
  });
});

test('integration/store: nested folder tree CRUD (3 levels deep)', () => {
  withTmpData('apiman-tree-', () => {
    const col = colModel.upsertCollectionMeta({ name: 'Platform API' });
    const f1 = colModel.upsertFolder({ collectionId: col.id, name: 'v1' });
    const f2 = colModel.upsertFolder({ collectionId: col.id, parentFolderId: f1.folder.id, name: 'Auth' });
    const f3 = colModel.upsertFolder({ collectionId: col.id, parentFolderId: f2.folder.id, name: 'OAuth' });
    const saved = reqModel.upsertRequest({ collectionId: col.id, folderId: f3.folder.id, request: { name: 'Issue Token', method: 'POST', url: 'https://demo.test/oauth/token' } });
    assert.equal(saved.folderId, f3.folder.id);
    const dup = reqModel.duplicateRequest({ collectionId: col.id, requestId: saved.request.id });
    assert.deepEqual([dup.folderId, countRequests(dup.collection), firstRequestInTree(dup.collection).id], [f3.folder.id, 2, saved.request.id]);
    assert.equal(countRequests(colModel.deleteItem({ collectionId: col.id, requestId: dup.request.id })[0]), 1);
    const afterFldDel = colModel.deleteItem({ collectionId: col.id, folderId: f2.folder.id });
    assert.deepEqual([countRequests(afterFldDel[0]), afterFldDel[0].folders[0].folders.length], [0, 0]);
  });
});
