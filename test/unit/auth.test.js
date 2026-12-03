'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { executeHttp } = require('../../bin/services/transport/http');
const { signJwt, signOAuth1, signHawk, buildDigestHeader } = require('../../bin/services/auth/signer');
const { signAwsV4, signAzureSharedKey, signAkamaiEdgeGrid } = require('../../bin/services/auth/cloud');
const { applySyncAuth, resolveInheritedAuth } = require('../../bin/services/auth/apply');

test('unit/auth: all 7 crypto auth signers produce valid Authorization headers', () => {
  assert.equal(signJwt({ auth: { jwtAlg: 'HS256', jwtSecret: 'my-secret', jwtClaims: '{"sub":"42"}' } }).split('.').length, 3);
  assert.match(signOAuth1({ method: 'GET', url: 'https://api.example.test/v1?a=1', auth: { consumerKey: 'ck', consumerSecret: 'cs' } }), /^OAuth /);
  assert.match(signHawk({ method: 'GET', url: 'https://api.example.test/v1', auth: { hawkId: 'hid', hawkKey: 'hkey' } }), /^Hawk /);
  assert.match(buildDigestHeader({ method: 'GET', url: 'https://api.example.test/v1', auth: { username: 'u', password: 'p' }, wwwAuth: 'Digest realm="r", nonce="n", qop="auth"' }), /^Digest /);
  const [awsHdr, azHdr, akHdr] = [{}, {}, {}];
  signAwsV4({ method: 'GET', url: 'https://s3.us-east-1.amazonaws.com/bucket', headers: awsHdr, body: '', auth: { accessKey: 'AK', secretKey: 'SK', region: 'us-east-1', service: 's3' } });
  signAzureSharedKey({ method: 'GET', url: 'https://acct.blob.core.windows.net/c', headers: azHdr, body: '', auth: { account: 'acct', secretKey: Buffer.from('secret').toString('base64') } });
  signAkamaiEdgeGrid({ method: 'GET', url: 'https://ak.luna.akamaiapis.net/ccu/v3', headers: akHdr, body: '', auth: { clientToken: 'ct', accessToken: 'at', clientSecret: 'cs' } });
  assert.match(awsHdr.Authorization, /^AWS4-HMAC-SHA256 Credential=AK\//);
  assert.match(azHdr.Authorization, /^SharedKey acct:/);
  assert.match(akHdr.Authorization, /^EG1-HMAC-SHA256 /);
});

test('unit/auth: applySyncAuth & resolveInheritedAuth handle bearer, basic, apikey, inherit', () => {
  const h1 = {};
  applySyncAuth('GET', 'https://a.test', h1, '', { type: 'bearer', token: 'tok' });
  assert.equal(h1.Authorization, 'Bearer tok');
  const h2 = {};
  applySyncAuth('GET', 'https://a.test', h2, '', { type: 'basic', username: 'u', password: 'p' });
  assert.equal(h2.Authorization, `Basic ${Buffer.from('u:p').toString('base64')}`);
  const h3 = {};
  applySyncAuth('GET', 'https://a.test', h3, '', { type: 'apikey', in: 'header', key: 'X-Key', value: 'v' });
  assert.equal(h3['X-Key'], 'v');
  const cols = [{ id: 'c1', auth: { type: 'bearer', token: 'parent-tok' } }];
  assert.equal(resolveInheritedAuth({ auth: { type: 'inherit' } }, cols, 'c1').auth.token, 'parent-tok');
});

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
  } finally { srv.close(); }
});
