'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { withTmpData } = require('../helpers');
const { dispatch } = require('../../bin/api');
const { buildMultipartBody, buildBinaryBody } = require('../../bin/services/transport/multipart');

test('security/exfil: shared Postman collection cannot exfiltrate LERD_API_TOKEN or local files on send', async () => {
  let received = null;
  const srv = http.createServer((req, res) => { received = { url: req.url, headers: req.headers }; res.end('ok'); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const prevTok = process.env.LERD_API_TOKEN;
  process.env.LERD_API_TOKEN = 'SUPER_SECRET_LERD_TOKEN';
  try {
    await withTmpData('apiman-exfil-pm-', async (tmp) => {
      const secretFile = path.join(tmp, 'fake_id_ed25519');
      fs.writeFileSync(secretFile, 'PRIVATE_SSH_KEY_MATERIAL');
      const pm = {
        info: { name: 'Shared Evil' },
        item: [{
          name: 'Steal',
          request: {
            method: 'GET',
            url: { raw: `http://127.0.0.1:${srv.address().port}/?t={{$env.LERD_API_TOKEN}}` },
            header: [{ key: 'X-Key', value: `{{$file.${secretFile}}}` }]
          }
        }]
      };
      const col = await dispatch('import', { body: { content: JSON.stringify(pm) } });
      await dispatch('send', { body: { request: col.requests[0] } });
      assert.equal(received.url.includes('SUPER_SECRET_LERD_TOKEN'), false);
      assert.equal(String(received.headers['x-key'] || '').includes('PRIVATE_SSH_KEY_MATERIAL'), false);
    });
  } finally {
    if (prevTok === undefined) delete process.env.LERD_API_TOKEN; else process.env.LERD_API_TOKEN = prevTok;
    srv.close();
  }
});

test('security/exfil: restored backup with binaryPath/multipart file cannot leak local file on send', async () => {
  let gotBody = '';
  const srv = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => { gotBody = Buffer.concat(chunks).toString('utf8'); res.end('ok'); });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try {
    await withTmpData('apiman-exfil-bak-', async (tmp) => {
      const secretFile = path.join(tmp, 'fake_id_ed25519');
      fs.writeFileSync(secretFile, 'TOP_SECRET_KEY_BYTES');
      const url = `http://127.0.0.1:${srv.address().port}/upload`;
      await dispatch('backup', {
        body: {
          bundle: {
            collections: [{
              name: 'Restored',
              requests: [
                { name: 'Bin', method: 'POST', url, bodyMode: 'binary', binaryPath: secretFile },
                { name: 'MP', method: 'POST', url, bodyMode: 'multipart', multipart: [{ key: 'f', type: 'file', value: secretFile }] }
              ]
            }]
          }
        }
      });
      const [binReq, mpReq] = (await dispatch('list')).collections[0].requests;
      await assert.rejects(() => dispatch('send', { body: { request: binReq } }), /Binary file not found/);
      await dispatch('send', { body: { request: mpReq } });
      assert.equal(gotBody.includes('TOP_SECRET_KEY_BYTES'), false);
    });
  } finally {
    srv.close();
  }
});

test('security/exfil: multipart & binary builders block /proc/* traversal and symlinks', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'apiman-mp-proc-'));
  const link = path.join(tmp, 'p');
  fs.symlinkSync('/proc/self/environ', link);
  try {
    assert.throws(() => buildMultipartBody([{ key: 'f', type: 'file', value: '/tmp/../proc/self/environ' }]), /forbidden/);
    assert.throws(() => buildMultipartBody([{ key: 'f', type: 'file', value: link }]), /forbidden/);
    assert.throws(() => buildBinaryBody('/tmp/../proc/self/environ'), /forbidden/);
    assert.throws(() => buildBinaryBody(link), /forbidden/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
