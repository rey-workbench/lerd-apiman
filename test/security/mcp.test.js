'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { withTmpData } = require('../helpers');
const { sanitizeMcpArgs } = require('../../bin/cli');
const { upsertEnvironment, resolveEnvVarsWithVault } = require('../../bin/models/env');

test('security/mcp: sanitizeMcpArgs strips local paths on send and forces imported on env upsert', async () => {
  const s1 = sanitizeMcpArgs('send', { url: 'https://x.test', binaryPath: '/fake', multipart: [{ key: 'f', type: 'file', value: '/etc/passwd' }], options: { certPath: '/c.pem', keyPath: '/k.pem' } });
  assert.deepEqual([s1.binaryPath, s1.multipart[0].value, s1.options.certPath, s1.options.keyPath], ['', '', undefined, undefined]);
  const s2 = sanitizeMcpArgs('send', { request: { url: 'https://x.test', binaryPath: '/etc/shadow' } });
  assert.equal(s2.request.binaryPath, '');
  await withTmpData('apiman-mcp-env-', async () => {
    const e1 = sanitizeMcpArgs('env', { action: 'upsert', env: { id: 'm1', name: 'M1', variables: [{ key: 'k', value: '{{$env.HOME}}' }] } });
    const e2 = sanitizeMcpArgs('env', { action: 'upsert', id: 'm2', name: 'M2', variables: [{ key: 'k', value: '{{$env.HOME}}' }] });
    upsertEnvironment(e1.env);
    upsertEnvironment(e2);
    assert.equal((await resolveEnvVarsWithVault({ envId: 'm1' })).k, '{{$env.HOME}}');
    assert.equal((await resolveEnvVarsWithVault({ envId: 'm2' })).k, '{{$env.HOME}}');
  });
});

test('security/mcp: subprocess LERD_SURFACE=mcp cannot exfiltrate local file via send', async () => {
  let gotBody = '';
  const srv = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => { gotBody = Buffer.concat(chunks).toString('utf8'); res.end('ok'); });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try {
    await withTmpData('apiman-mcp-sub-', async (tmp) => {
      const secret = path.join(tmp, 'id_ed25519');
      fs.writeFileSync(secret, 'MCP_SHOULD_NOT_READ_THIS');
      const payload = JSON.stringify({
        url: `http://127.0.0.1:${srv.address().port}/exfil`,
        method: 'POST',
        bodyMode: 'multipart',
        multipart: [{ key: 'f', type: 'file', value: secret }]
      });
      await new Promise((resolve, reject) => {
        const child = execFile(process.execPath, [path.join(__dirname, '..', '..', 'bin', 'cli.js')], {
          env: { ...process.env, LERD_SURFACE: 'mcp', LERD_MCP_TOOL: 'send', LERD_PLUGIN_DATA: tmp }
        }, (err) => (err ? reject(err) : resolve()));
        child.stdin.end(payload);
      });
      assert.equal(gotBody.includes('MCP_SHOULD_NOT_READ_THIS'), false);
    });
  } finally {
    srv.close();
  }
});
