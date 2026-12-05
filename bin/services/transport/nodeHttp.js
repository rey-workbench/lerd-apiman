'use strict';

const fs = require('node:fs');
const http = require('node:http');
const https = require('node:https');
const zlib = require('node:zlib');
const { isProcPath } = require('../auth/vault');

const MAX_TEXT_BYTES = 1024 * 1024;

function formatBody(bufOrText, contentType = '') {
  const buf = Buffer.isBuffer(bufOrText) ? bufOrText : Buffer.from(String(bufOrText || ''), 'utf8');
  const ct = String(contentType).toLowerCase();
  const isBin = /^image\/(?!svg)|application\/pdf|application\/octet-stream|audio\/|video\//.test(ct);
  if (isBin) {
    return { body: `[Binary ${ct || 'data'}, ${buf.length} bytes]`, isJson: false, isBinary: true, base64Body: buf.slice(0, 4 * MAX_TEXT_BYTES).toString('base64'), size: buf.length };
  }
  const truncated = buf.length > MAX_TEXT_BYTES;
  const text = (truncated ? buf.slice(0, MAX_TEXT_BYTES) : buf).toString('utf8');
  let isJson = false;
  let body = text;
  if (!truncated) {
    try { body = JSON.stringify(JSON.parse(text), null, 2); isJson = true; } catch { /* non-JSON */ }
  }
  return { body, isJson, isBinary: false, truncated, size: buf.length };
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

function decompressBody(buf, encoding) {
  const enc = String(encoding || '').toLowerCase().trim();
  if (!enc || enc === 'identity') return buf;
  try {
    if (enc === 'gzip') return zlib.gunzipSync(buf);
    if (enc === 'deflate') return zlib.inflateSync(buf);
    if (enc === 'br') return zlib.brotliDecompressSync(buf);
  } catch { /* fall through to raw */ }
  return buf;
}

function executeNodeHttp(urlStr, init, options, redirectsLeft = 10, startedAt = performance.now(), cookieHops = []) {
  const parsed = new URL(urlStr);
  const client = parsed.protocol === 'https:' ? https : http;
  const headers = { 'Accept-Encoding': 'identity', ...init.headers };
  const hasLen = Object.keys(headers).some((k) => k.toLowerCase() === 'content-length');
  if (init.body && !hasLen) headers['Content-Length'] = String(Buffer.isBuffer(init.body) ? init.body.length : Buffer.byteLength(init.body, 'utf8'));
  const tlsOpts = {};
  if (options.cert) tlsOpts.cert = options.cert;
  else if (options.certPath) {
    if (isProcPath(options.certPath)) throw new Error('Reading /proc/* is forbidden');
    if (fs.existsSync(options.certPath)) tlsOpts.cert = fs.readFileSync(options.certPath);
  }
  if (options.key) tlsOpts.key = options.key;
  else if (options.keyPath) {
    if (isProcPath(options.keyPath)) throw new Error('Reading /proc/* is forbidden');
    if (fs.existsSync(options.keyPath)) tlsOpts.key = fs.readFileSync(options.keyPath);
  }
  const marks = { dns: 0, tls: 0, ttfb: 0 };

  return new Promise((resolve, reject) => {
    const req = client.request(parsed, {
      method: init.method, headers, timeout: options.timeoutMs, rejectUnauthorized: !options.insecure, ...tlsOpts
    }, (res) => {
      marks.ttfb = Math.round(performance.now() - startedAt);
      const status = res.statusCode || 0;
      const loc = res.headers.location;
      if (options.followRedirects && loc && [301, 302, 303, 307, 308].includes(status) && redirectsLeft > 0) {
        const hopCookies = parseCookies(res.headers['set-cookie']);
        const nextHops = hopCookies.length ? [...cookieHops, { url: parsed.toString(), cookies: hopCookies }] : cookieHops;
        res.resume();
        const nextParsed = new URL(loc, parsed);
        if (!['http:', 'https:'].includes(nextParsed.protocol)) return reject(new Error(`Blocked redirect to ${nextParsed.protocol}`));
        const nextMethod = status === 303 || ((status === 301 || status === 302) && init.method === 'POST') ? 'GET' : init.method;
        const nextHeaders = { ...init.headers };
        if (nextParsed.origin !== parsed.origin) {
          for (const k of Object.keys(nextHeaders)) if (/^(authorization|cookie|x-api-key|x-amz-security-token|x-xsrf-token)$/i.test(k)) delete nextHeaders[k];
        }
        if (nextMethod === 'GET' && init.method !== 'GET') {
          for (const k of Object.keys(nextHeaders)) if (/^(content-length|content-type)$/i.test(k)) delete nextHeaders[k];
        }
        const nextInit = nextMethod === 'GET' ? { method: 'GET', headers: nextHeaders } : { ...init, headers: nextHeaders };
        return resolve(executeNodeHttp(nextParsed.toString(), nextInit, options, redirectsLeft - 1, startedAt, nextHops));
      }
      const chunks = [];
      let received = 0;
      let finalized = false;
      const maxRaw = 4 * MAX_TEXT_BYTES;
      const finalize = () => {
        if (finalized) return;
        finalized = true;
        const rawBuf = decompressBody(Buffer.concat(chunks), res.headers['content-encoding']);
        const flatHeaders = {};
        for (const [k, v] of Object.entries(res.headers)) flatHeaders[k] = Array.isArray(v) ? v.join(', ') : String(v ?? '');
        const totalMs = Math.round(performance.now() - startedAt);
        resolve({
          ok: status >= 200 && status < 300, status, statusText: res.statusMessage || '',
          finalUrl: parsed.toString(), cookieHops,
          durationMs: totalMs, timings: { dnsMs: marks.dns, tlsMs: marks.tls, ttfbMs: marks.ttfb, totalMs },
          headers: flatHeaders, cookies: parseCookies(res.headers['set-cookie']),
          contentType: flatHeaders['content-type'] || '', ...formatBody(rawBuf, flatHeaders['content-type'])
        });
      };
      res.on('data', (c) => {
        if (received < maxRaw) {
          chunks.push(c.slice(0, maxRaw - received));
          received += c.length;
          if (received >= maxRaw) { res.destroy(); finalize(); }
        }
      });
      res.on('end', finalize);
    });
    req.on('socket', (s) => {
      s.on('lookup', () => { marks.dns = Math.round(performance.now() - startedAt); });
      s.on('secureConnect', () => { marks.tls = Math.round(performance.now() - startedAt); });
    });

    req.on('timeout', () => req.destroy(new Error(`Request timed out after ${options.timeoutMs} ms`)));
    req.on('error', reject);
    if (init.body) req.write(init.body);
    req.end();
  });
}

module.exports = { formatBody, parseCookies, executeNodeHttp };
