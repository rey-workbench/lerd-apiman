'use strict';

const crypto = require('node:crypto');

const b64url = (v) => Buffer.from(v).toString('base64url');
const pct = (s) => encodeURIComponent(String(s)).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

function signJwt({ auth }) {
  const alg = ['HS256', 'RS256', 'ES256'].includes(auth.jwtAlg) ? auth.jwtAlg : 'HS256';
  const now = Math.floor(Date.now() / 1000);
  let claims = { iat: now, exp: now + 3600 };
  if (auth.jwtClaims && auth.jwtClaims.trim()) claims = { ...claims, ...JSON.parse(auth.jwtClaims) };
  const head = b64url(JSON.stringify({ alg, typ: 'JWT' }));
  const payload = b64url(JSON.stringify(claims));
  const input = `${head}.${payload}`;
  const secret = String(auth.jwtSecret || '').replace(/\\n/g, '\n');
  let sig;
  if (alg === 'HS256') sig = crypto.createHmac('sha256', secret).update(input).digest('base64url');
  else sig = crypto.createSign('SHA256').update(input).sign(secret, 'base64url');
  return `${input}.${sig}`;
}

function signOAuth1({ method, url, auth, body = '', contentType = '' }) {
  const parsed = new URL(url);
  const sigMethod = auth.signatureMethod === 'HMAC-SHA256' ? 'HMAC-SHA256' : 'HMAC-SHA1';
  const params = {
    oauth_consumer_key: auth.consumerKey || '',
    oauth_nonce: crypto.randomBytes(12).toString('hex'),
    oauth_signature_method: sigMethod,
    oauth_timestamp: String(Math.floor(Date.now() / 1000)),
    oauth_version: '1.0'
  };
  if (auth.token) params.oauth_token = auth.token;
  const bodyEntries = (typeof body === 'string' && String(contentType).toLowerCase().includes('application/x-www-form-urlencoded'))
    ? [...new URLSearchParams(body).entries()]
    : [];
  const all = [...parsed.searchParams.entries(), ...bodyEntries, ...Object.entries(params)]
    .map(([k, v]) => [pct(k), pct(v)])
    .sort((a, b) => (a[0] === b[0] ? a[1].localeCompare(b[1]) : a[0].localeCompare(b[0])));
  const paramStr = all.map(([k, v]) => `${k}=${v}`).join('&');
  const baseUrl = `${parsed.origin}${parsed.pathname}`;
  const baseStr = `${method.toUpperCase()}&${pct(baseUrl)}&${pct(paramStr)}`;
  const key = `${pct(auth.consumerSecret || '')}&${pct(auth.tokenSecret || '')}`;
  params.oauth_signature = crypto.createHmac(sigMethod === 'HMAC-SHA256' ? 'sha256' : 'sha1', key).update(baseStr).digest('base64');
  return `OAuth ${Object.entries(params).map(([k, v]) => `${k}="${pct(v)}"`).join(', ')}`;
}

function signHawk({ method, url, auth }) {
  const parsed = new URL(url);
  const ts = Math.floor(Date.now() / 1000);
  const nonce = crypto.randomBytes(6).toString('hex');
  const port = parsed.port || (parsed.protocol === 'https:' ? '443' : '80');
  const macInput = `hawk.1.header\n${ts}\n${nonce}\n${method.toUpperCase()}\n${parsed.pathname}${parsed.search}\n${parsed.hostname}\n${port}\n\n\n`;
  const alg = auth.hawkAlg === 'sha1' ? 'sha1' : 'sha256';
  const mac = crypto.createHmac(alg, auth.hawkKey || '').update(macInput).digest('base64');
  return `Hawk id="${auth.hawkId || ''}", ts="${ts}", nonce="${nonce}", mac="${mac}"`;
}

function buildDigestHeader({ method, url, auth, wwwAuth }) {
  const fields = {};
  for (const m of String(wwwAuth || '').matchAll(/(\w+)=(?:"([^"]*)"|([^\s,]+))/g)) {
    fields[m[1].toLowerCase()] = m[2] !== undefined ? m[2] : m[3];
  }
  const algName = (fields.algorithm || 'MD5').toUpperCase().startsWith('SHA-256') ? 'sha256' : 'md5';
  const h = (s) => crypto.createHash(algName).update(s).digest('hex');
  const parsed = new URL(url);
  const uri = `${parsed.pathname}${parsed.search}`;
  const cnonce = crypto.randomBytes(8).toString('hex');
  const nc = '00000001';
  const qop = (fields.qop || '').split(',').map((s) => s.trim()).includes('auth') ? 'auth' : '';
  const ha1 = h(`${auth.username || ''}:${fields.realm || ''}:${auth.password || ''}`);
  const ha2 = h(`${method.toUpperCase()}:${uri}`);
  const resp = qop ? h(`${ha1}:${fields.nonce || ''}:${nc}:${cnonce}:${qop}:${ha2}`) : h(`${ha1}:${fields.nonce || ''}:${ha2}`);
  const parts = [
    `username="${auth.username || ''}"`, `realm="${fields.realm || ''}"`,
    `nonce="${fields.nonce || ''}"`, `uri="${uri}"`, `response="${resp}"`
  ];
  if (fields.opaque) parts.push(`opaque="${fields.opaque}"`);
  if (qop) parts.push(`qop=${qop}`, `nc=${nc}`, `cnonce="${cnonce}"`);
  if (fields.algorithm) parts.push(`algorithm=${fields.algorithm}`);
  return `Digest ${parts.join(', ')}`;
}

async function fetchOAuth2Token(auth, execFn) {
  if (!auth.tokenUrl) throw new Error('OAuth 2.0 tokenUrl is required');
  const form = new URLSearchParams();
  form.set('grant_type', auth.grantType || 'client_credentials');
  if (auth.clientId) form.set('client_id', auth.clientId);
  if (auth.clientSecret) form.set('client_secret', auth.clientSecret);
  if (auth.scope) form.set('scope', auth.scope);
  if (auth.grantType === 'password') {
    if (auth.username) form.set('username', auth.username);
    if (auth.password) form.set('password', auth.password);
  } else if (auth.grantType === 'refresh_token' && auth.token) {
    form.set('refresh_token', auth.token);
  }
  const res = await execFn(auth.tokenUrl, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body: form.toString() });
  const data = JSON.parse(res.body || '{}');
  if (!data.access_token) throw new Error(data.error_description || data.error || `OAuth2 HTTP ${res.status}`);
  return data;
}

module.exports = { signJwt, signOAuth1, signHawk, buildDigestHeader, fetchOAuth2Token };