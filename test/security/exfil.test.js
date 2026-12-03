'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { withTmpData, withEchoServer } = require('../helpers');
const { dispatch } = require('../../bin/api');
const { buildMultipartBody, buildBinaryBody } = require('../../bin/services/transport/multipart');

test('security/exfil: shared Postman collection cannot exfiltrate LERD_API_TOKEN or local files on send', async () => {
  await withEchoServer(async (baseUrl, getLast) => {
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
              url: { raw: `${baseUrl}/?t={{$env.LERD_API_TOKEN}}` },
              header: [{ key: 'X-Key', value: `{{$file.${secretFile}}}` }]
            }
          }]
        };
        const col = await dispatch('import', { body: { content: JSON.stringify(pm) } });
        await dispatch('send', { body: { request: col.requests[0] } });
        assert.equal(getLast().url.includes('SUPER_SECRET_LERD_TOKEN'), false);
        assert.equal(String(getLast().headers['x-key'] || '').includes('PRIVATE_SSH_KEY_MATERIAL'), false);
      });
    } finally {
      if (prevTok === undefined) delete process.env.LERD_API_TOKEN; else process.env.LERD_API_TOKEN = prevTok;
    }
  });
});

test('security/exfil: restored backup with binaryPath/multipart file cannot leak local file on send', async () => {
  await withEchoServer(async (baseUrl, getLast) => {
    await withTmpData('apiman-exfil-bak-', async (tmp) => {
      const secretFile = path.join(tmp, 'fake_id_ed25519');
      fs.writeFileSync(secretFile, 'TOP_SECRET_KEY_BYTES');
      const url = `${baseUrl}/upload`;
      await dispatch('backup', {
        body: {
          bundle: {
            collections: [{
              name: 'Restored',
              requests: [
                { name: 'Bin', method: 'POST', url, bodyMode: 'binary', binaryPath: secretFile, options: { certPath: '/c.pem', keyPath: '/k.pem' } },
                { name: 'MP', method: 'POST', url, bodyMode: 'multipart', multipart: [{ key: 'f', type: 'file', value: secretFile }] }
              ],
              folders: [{ name: 'Sub', requests: [{ name: 'SubBin', method: 'POST', url, binaryPath: secretFile, multipart: [{ key: 'a', type: 'file', value: secretFile }] }] }]
            }]
          }
        }
      });
      const col = (await dispatch('list')).collections[0];
      const [binReq, mpReq] = col.requests;
      const subReq = col.folders[0].requests[0];
      assert.deepEqual([binReq.options.certPath, binReq.options.keyPath, subReq.binaryPath, subReq.multipart[0].value], [undefined, undefined, '', '']);
      await assert.rejects(() => dispatch('send', { body: { request: binReq } }), /Binary file not found/);
      await dispatch('send', { body: { request: mpReq } });
      assert.equal(getLast().body.includes('TOP_SECRET_KEY_BYTES'), false);
    });
  });
});

test('security/exfil: multipart & binary builders block /proc/* traversal and symlinks', () => {
  withTmpData('apiman-mp-proc-', (tmp) => {
    const link = path.join(tmp, 'p');
    fs.symlinkSync('/proc/self/environ', link);
    assert.throws(() => buildMultipartBody([{ key: 'f', type: 'file', value: '/tmp/../proc/self/environ' }]), /forbidden/);
    assert.throws(() => buildMultipartBody([{ key: 'f', type: 'file', value: link }]), /forbidden/);
    assert.throws(() => buildBinaryBody('/tmp/../proc/self/environ'), /forbidden/);
    assert.throws(() => buildBinaryBody(link), /forbidden/);
  });
});
