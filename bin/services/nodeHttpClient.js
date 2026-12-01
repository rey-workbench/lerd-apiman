'use strict';

const http = require('node:http');
const https = require('node:https');

function formatBody(text) {
  let isJson = false;
  let body = text;
  try {
    body = JSON.stringify(JSON.parse(text), null, 2);
    isJson = true;
  } catch { /* non-JSON */ }
  return { body, isJson, size: Buffer.byteLength(text, 'utf8') };
}

function parseCookies(setCookieHeaders) {
  const list = Array.isArray(setCookieHeaders)
    ? setCookieHeaders
    : (setCookieHeaders ? [String(setCookieHeaders)] : []);
  const out = [];
  for (const raw of list) {
    const parts = String(raw).split(';').map((s) => s.trim()).filter(Boolean);
    if (!parts.length) continue;
    const eq = parts[0].indexOf('=');
    if (eq === -1) continue;
    out.push({ name: parts[0].slice(0, eq).trim(), value: parts[0].slice(eq + 1).trim(), attrs: parts.slice(1).join('; ') });
  }
  return out;
}

function executeNodeHttp(urlStr, init, options, redirectsLeft = 10, startedAt = performance.now()) {
  const parsed = new URL(urlStr);
  const client = parsed.protocol === 'https:' ? https : http;
  const headers = { 'Accept-Encoding': 'identity', ...init.headers };
  const hasLen = Object.keys(headers).some((k) => k.toLowerCase() === 'content-length');
  if (init.body && !hasLen) headers['Content-Length'] = String(Buffer.byteLength(init.body, 'utf8'));

  return new Promise((resolve, reject) => {
    const req = client.request(parsed, {
      method: init.method,
      headers,
      timeout: options.timeoutMs,
      rejectUnauthorized: !options.insecure
    }, (res) => {
      const status = res.statusCode || 0;
      const loc = res.headers.location;
      if (options.followRedirects && loc && [301, 302, 303, 307, 308].includes(status) && redirectsLeft > 0) {
        res.resume();
        const nextUrl = new URL(loc, parsed).toString();
        const nextMethod = status === 303 || ((status === 301 || status === 302) && init.method === 'POST') ? 'GET' : init.method;
        const nextInit = nextMethod === 'GET' ? { method: 'GET', headers: { ...init.headers } } : init;
        resolve(executeNodeHttp(nextUrl, nextInit, options, redirectsLeft - 1, startedAt));
        return;
      }
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        const flatHeaders = {};
        for (const [k, v] of Object.entries(res.headers)) flatHeaders[k] = Array.isArray(v) ? v.join(', ') : String(v ?? '');
        resolve({
          ok: status >= 200 && status < 300,
          status,
          statusText: res.statusMessage || '',
          durationMs: Math.round(performance.now() - startedAt),
          headers: flatHeaders,
          cookies: parseCookies(res.headers['set-cookie']),
          contentType: flatHeaders['content-type'] || '',
          ...formatBody(text)
        });
      });
    });

    req.on('timeout', () => req.destroy(new Error(`Request timed out after ${options.timeoutMs} ms`)));
    req.on('error', reject);
    if (init.body) req.write(init.body);
    req.end();
  });
}

module.exports = { formatBody, parseCookies, executeNodeHttp };
