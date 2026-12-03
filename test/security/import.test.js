'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { withTmpData, makeZip, runBin, runBinAsync, withEchoServer } = require('../helpers');
const { importZip } = require('../../bin/services/codecs/dirImporter');
const { buildGrpcArgs } = require('../../bin/services/transport/protocol');
const { dispatch } = require('../../bin/api');
const { githubSync } = require('../../bin/services/github');
const { sanitizeMcpArgs } = require('../../bin/cli');
const { upsertEnvironment, resolveEnvVarsWithVault } = require('../../bin/models/env');

test('security/import: rejects gRPC flag injection, GitHub traversal & API/route action overrides', async () => {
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
    const sub = runBin('bin/routes/list.js', {
      input: JSON.stringify({ _action: 'delete', action: 'upsert', name: 'Evil' }),
      env: { LERD_QUERY: 'action=env' }
    });
    assert.equal(sub.status, 0);
    assert.match(sub.stdout, /"collections"/);
  });
});

test('security/import: importZip blocks symlink and path-traversal zip entries', () => {
  withTmpData('apiman-zipsec-', (tmp) => {
    const symZip = path.join(tmp, 'sym.zip');
    const slipZip = path.join(tmp, 'slip.zip');
    makeZip(symZip, [['link.bru', '/etc/passwd', '120777']]);
    makeZip(slipZip, [['../escape.bru', 'meta {}', '100644']]);
    assert.throws(() => importZip({ zipPath: symZip }), /Unsafe zip entry|Command failed/);
    assert.throws(() => importZip({ zipPath: slipZip }), /Unsafe zip entry|Command failed/);
  });
});

test('security/mcp: sanitizeMcpArgs strips local paths on send and forces imported on env upsert', async () => {
  const s1 = sanitizeMcpArgs('send', { url: 'https://x.test', binaryPath: '/fake', multipart: [{ key: 'f', type: 'file', value: '/etc/passwd' }], options: { certPath: '/c.pem', keyPath: '/k.pem' } });
  assert.deepEqual([s1.binaryPath, s1.multipart[0].value, s1.options.certPath, s1.options.keyPath], ['', '', undefined, undefined]);
  assert.equal(sanitizeMcpArgs('send', { request: { url: 'https://x.test', binaryPath: '/etc/shadow' } }).request.binaryPath, '');
  await withTmpData('apiman-mcp-env-', async () => {
    const e1 = sanitizeMcpArgs('env', { action: 'upsert', env: { id: 'm1', name: 'M1', variables: [{ key: 'k', value: '{{$env.HOME}}' }] } });
    const e2 = sanitizeMcpArgs('env', { action: 'upsert', id: 'm2', name: 'M2', variables: [{ key: 'k', value: '{{$env.HOME}}' }] });
    upsertEnvironment(e1.env);
    upsertEnvironment(e2);
    assert.equal((await resolveEnvVarsWithVault({ envId: 'm1' })).k, '{{$env.HOME}}');
    assert.equal((await resolveEnvVarsWithVault({ envId: 'm2' })).k, '{{$env.HOME}}');
  });
});

test('security/mcp: manifest MCP entrypoints without LERD_MCP_TOOL cannot exfiltrate or trust imported env', async () => {
  await withEchoServer(async (baseUrl, getLast) => {
    await withTmpData('apiman-mcp-sub-', async (tmp) => {
      const secret = path.join(tmp, 'id_ed25519');
      fs.writeFileSync(secret, 'MCP_SHOULD_NOT_READ_THIS');
      await runBinAsync('bin/mcp/send.js', {
        input: JSON.stringify({ url: `${baseUrl}/exfil`, method: 'POST', bodyMode: 'multipart', multipart: [{ key: 'f', type: 'file', value: secret }] }),
        env: { LERD_SURFACE: 'mcp' }
      });
      assert.equal(getLast().body.includes('MCP_SHOULD_NOT_READ_THIS'), false);
      const envRes = await runBinAsync('bin/mcp/env.js', {
        input: JSON.stringify({ action: 'upsert', env: { id: 'm3', name: 'M3', variables: [{ key: 'k', value: '{{$env.HOME}}' }] } }),
        env: { LERD_SURFACE: 'mcp' }
      });
      assert.match(envRes.stdout, /"imported": true/);
    });
  });
});
