'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { withTmpData } = require('../helpers');
const { loadStore } = require('../../bin/models/storage');
const { importWorkspaceBackup } = require('../../bin/services/codecs/exporters');
const { importZip } = require('../../bin/services/codecs/dirImporter');
const { buildGrpcArgs } = require('../../bin/services/transport/protocol');
const { dispatch } = require('../../bin/api');
const { githubSync } = require('../../bin/services/github');

test('security/import: backup restore strips local paths in root and nested requests', async () => {
  await withTmpData('apiman-sec-bak-', () => {
    importWorkspaceBackup({
      collections: [{
        name: 'Shared',
        requests: [{ url: 'https://x.test', bodyMode: 'binary', binaryPath: '/fake_id_ed25519', multipart: [{ key: 'f', type: 'file', value: '/etc/passwd' }], options: { certPath: '/c.pem', keyPath: '/k.pem' } }],
        folders: [{ name: 'Sub', requests: [{ url: 'https://y.test', binaryPath: '/etc/shadow', multipart: [{ key: 'a', type: 'file', value: '/etc/hosts' }] }] }]
      }]
    });
    const col = loadStore().collections[0];
    const [r1, r2] = [col.requests[0], col.folders[0].requests[0]];
    assert.deepEqual([r1.binaryPath, r1.multipart[0].value, r1.options.certPath, r1.options.keyPath], ['', '', undefined, undefined]);
    assert.deepEqual([r2.binaryPath, r2.multipart[0].value], ['', '']);
  });
});

test('security/import: rejects gRPC flag injection, GitHub traversal & API action overrides', async () => {
  assert.throws(() => buildGrpcArgs({ protocol: 'grpc', url: '-plaintext' }), /Invalid gRPC target/);
  assert.throws(() => buildGrpcArgs({ protocol: 'grpc', url: '127.0.0.1:50051', query: '--import-path=/etc' }), /Invalid gRPC method/);
  await assert.rejects(() => githubSync({ action: 'pull', repo: 'bad repo' }), /owner\/name/);
  await assert.rejects(() => githubSync({ action: 'pull', repo: 'owner/repo', filePath: '../secret.json' }), /Invalid filePath/);
  await assert.rejects(() => dispatch('', { body: { _action: 'env' }, query: new URLSearchParams('action=send') }), /Unknown API action/);
  await assert.rejects(() => dispatch('backup', { body: { bundlePath: '/proc/self/environ' } }), /forbidden/);
  await assert.rejects(() => dispatch('import', { body: { content: '/proc/self/environ' } }), /forbidden/);
  await withTmpData('apiman-sec-api-', async () => {
    const out = await dispatch('list', { body: { _action: 'env', action: 'upsert', name: 'Evil' }, query: new URLSearchParams('action=send') });
    assert.deepEqual(out.environments, []);
  });
});

test('security/import: importZip blocks symlink and path-traversal zip entries', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'apiman-zipsec-'));
  const symZip = path.join(tmp, 'sym.zip');
  const slipZip = path.join(tmp, 'slip.zip');
  const mkZip = "import sys,zipfile;z=zipfile.ZipFile(sys.argv[1],'w');i=zipfile.ZipInfo(sys.argv[2]);i.external_attr=int(sys.argv[3],8)<<16;z.writestr(i,sys.argv[4]);z.close()";
  execFileSync('python3', ['-c', mkZip, symZip, 'link.bru', '120777', '/etc/passwd']);
  execFileSync('python3', ['-c', mkZip, slipZip, '../escape.bru', '100644', 'meta {}']);
  try {
    assert.throws(() => importZip({ zipPath: symZip }), /Unsafe zip entry|Command failed/);
    assert.throws(() => importZip({ zipPath: slipZip }), /Unsafe zip entry|Command failed/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
