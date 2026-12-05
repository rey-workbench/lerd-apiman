'use strict';

const crypto = require('node:crypto');
const { signJwt } = require('./signer');

const sha256 = (v) => crypto.createHash('sha256').update(v || '').digest('hex');
const hmac = (k, v, enc) => crypto.createHmac('sha256', k).update(v).digest(enc);
const pct = (s) => encodeURIComponent(String(s)).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

function signAwsV4({ method, url, headers, body, auth }) {
  const parsed = new URL(url);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const region = auth.region || 'us-east-1';
  const service = auth.service || 'execute-api';
  const payloadHash = sha256(body || '');
  headers['X-Amz-Date'] = amzDate;
  headers['X-Amz-Content-Sha256'] = payloadHash;
  if (auth.sessionToken) headers['X-Amz-Security-Token'] = auth.sessionToken;
  const signable = { host: parsed.host, 'x-amz-content-sha256': payloadHash, 'x-amz-date': amzDate };
  if (auth.sessionToken) signable['x-amz-security-token'] = auth.sessionToken;
  for (const [k, v] of Object.entries(headers || {})) {
    const lk = k.toLowerCase();
    if (lk.startsWith('x-amz-') && !signable[lk]) signable[lk] = String(v).trim();
  }
  const signedKeys = Object.keys(signable).sort();
  const canonicalHeaders = signedKeys.map((k) => `${k}:${signable[k]}\n`).join('');
  const signedHeaders = signedKeys.join(';');
  const queryEntries = [...parsed.searchParams.entries()].sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
  const canonicalQuery = queryEntries.map(([k, v]) => `${pct(k)}=${pct(v)}`).join('&');
  const canonicalReq = `${method.toUpperCase()}\n${parsed.pathname || '/'}\n${canonicalQuery}\n${canonicalHeaders}\n${signedHeaders}\n${payloadHash}`;
  const scope = `${dateStamp}/${region}/${service}/aws4_request`;
  const strToSign = `AWS4-HMAC-SHA256\n${amzDate}\n${scope}\n${sha256(canonicalReq)}`;
  const kDate = hmac(`AWS4${auth.secretKey || ''}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, service);
  const kSigning = hmac(kService, 'aws4_request');
  const sig = hmac(kSigning, strToSign, 'hex');
  headers.Authorization = `AWS4-HMAC-SHA256 Credential=${auth.accessKey || ''}/${scope}, SignedHeaders=${signedHeaders}, Signature=${sig}`;
}

function signAzureSharedKey({ method, url, headers, body, auth }) {
  const parsed = new URL(url);
  const xDate = new Date().toUTCString();
  headers['x-ms-date'] = xDate;
  headers['x-ms-version'] = headers['x-ms-version'] || '2021-12-02';
  const msHeaders = Object.entries(headers)
    .filter(([k]) => k.toLowerCase().startsWith('x-ms-'))
    .map(([k, v]) => [k.toLowerCase(), String(v).trim()])
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([k, v]) => `${k}:${v}`).join('\n');
  const len = body ? String(Buffer.byteLength(body, 'utf8')) : '';
  const ct = headers['Content-Type'] || headers['content-type'] || '';
  const q = [...parsed.searchParams.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([k, v]) => `\n${k.toLowerCase()}:${v}`).join('');
  const strToSign = `${method.toUpperCase()}\n\n\n${len}\n\n${ct}\n\n\n\n\n\n\n${msHeaders}\n/${auth.account || ''}${parsed.pathname}${q}`;
  const sig = crypto.createHmac('sha256', Buffer.from(auth.secretKey || '', 'base64')).update(strToSign, 'utf8').digest('base64');
  headers.Authorization = `SharedKey ${auth.account || ''}:${sig}`;
}

async function fetchGcpToken(auth, execFn) {
  const sa = auth.saJson ? JSON.parse(auth.saJson) : { client_email: auth.clientId, private_key: auth.jwtSecret };
  if (!sa.client_email || !sa.private_key) throw new Error('GCP Service Account JSON (client_email & private_key) required');
  const now = Math.floor(Date.now() / 1000);
  const assertion = signJwt({
    auth: {
      jwtAlg: 'RS256',
      jwtSecret: sa.private_key,
      jwtClaims: JSON.stringify({
        iss: sa.client_email,
        scope: auth.scope || 'https://www.googleapis.com/auth/cloud-platform',
        aud: 'https://oauth2.googleapis.com/token',
        iat: now,
        exp: now + 3600
      })
    }
  });
  const form = new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion });
  const res = await execFn('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString()
  });
  const data = JSON.parse(res.body || '{}');
  if (!data.access_token) throw new Error(data.error_description || data.error || `GCP OAuth HTTP ${res.status}`);
  return data;
}

function signAkamaiEdgeGrid({ method, url, headers, body, auth }) {
  const parsed = new URL(url);
  const iso = new Date().toISOString();
  const ts = `${iso.slice(0, 10).replace(/-/g, '')}T${iso.slice(11, 19)}+0000`;
  const nonce = crypto.randomUUID();
  const authHead = `EG1-HMAC-SHA256 client_token=${auth.clientToken || ''};access_token=${auth.accessToken || ''};timestamp=${ts};nonce=${nonce};`;
  const cHash = method.toUpperCase() === 'POST' && body ? crypto.createHash('sha256').update(body.slice(0, 131072)).digest('base64') : '';
  const dataToSign = [method.toUpperCase(), parsed.protocol.replace(':', ''), parsed.host, `${parsed.pathname}${parsed.search}`, '', cHash, authHead].join('\t');
  const signingKey = crypto.createHmac('sha256', auth.clientSecret || '').update(ts).digest('base64');
  const sig = crypto.createHmac('sha256', signingKey).update(dataToSign).digest('base64');
  headers.Authorization = `${authHead}signature=${sig}`;
}

module.exports = { signAwsV4, signAzureSharedKey, fetchGcpToken, signAkamaiEdgeGrid };