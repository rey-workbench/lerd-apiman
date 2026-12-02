'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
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
