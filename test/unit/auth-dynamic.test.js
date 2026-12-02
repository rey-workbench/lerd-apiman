'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { executeHttp } = require('../../bin/services/transport/http');

test('unit/auth-dynamic: OAuth2 client_credentials, CSRF Sanctum, and Digest 401 retry', async () => {
  let seenAuth = '';
  let seenCsrf = {};
  let digestTries = 0;
  const srv = http.createServer((req, res) => {
    if (req.url === '/oauth/token') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ access_token: 'oa2_tok_99' }));
    }
    if (req.url === '/sanctum/csrf-cookie') {
      res.writeHead(204, { 'Set-Cookie': ['XSRF-TOKEN=csrf_val_1; Path=/', 'laravel_session=sess1; Path=/'] });
      return res.end();
    }
    if (req.url === '/csrf-protected') {
      seenCsrf = { hdr: req.headers['x-xsrf-token'], cookie: req.headers.cookie };
      return res.end('csrf-ok');
    }
    if (req.url === '/digest') {
      digestTries++;
      if (!req.headers.authorization) {
        res.writeHead(401, { 'WWW-Authenticate': 'Digest realm="api", nonce="n1", qop="auth"' });
        return res.end();
      }
      return res.end(req.headers.authorization);
    }
    seenAuth = req.headers.authorization || '';
    res.end('ok');
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    await executeHttp({ method: 'GET', url: `${base}/me`, auth: { type: 'oauth2', tokenUrl: `${base}/oauth/token`, clientId: 'c', clientSecret: 's' } });
    assert.equal(seenAuth, 'Bearer oa2_tok_99');

    const cRes = await executeHttp({ method: 'POST', url: `${base}/csrf-protected`, auth: { type: 'csrf' } });
    assert.deepEqual([cRes.body, seenCsrf.hdr], ['csrf-ok', 'csrf_val_1']);
    assert.match(seenCsrf.cookie, /XSRF-TOKEN=csrf_val_1/);

    const dRes = await executeHttp({ method: 'GET', url: `${base}/digest`, auth: { type: 'digest', username: 'u', password: 'p' } });
    assert.equal(digestTries, 2);
    assert.match(dRes.body, /^Digest username="u"/);
  } finally {
    srv.close();
  }
});
