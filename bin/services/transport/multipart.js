'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { isProcPath } = require('../auth/vault');

const MIME = {
  '.json': 'application/json', '.txt': 'text/plain', '.csv': 'text/csv', '.xml': 'application/xml',
  '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.svg': 'image/svg+xml', '.zip': 'application/zip'
};

const guessMime = (filePath) => MIME[path.extname(filePath || '').toLowerCase()] || 'application/octet-stream';

const escRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function applyPathParams(urlStr, pathParams = []) {
  const raw = String(urlStr || '');
  const qIdx = raw.indexOf('?');
  const base = qIdx === -1 ? raw : raw.slice(0, qIdx);
  const query = qIdx === -1 ? '' : raw.slice(qIdx);
  const schemeEnd = base.indexOf('://');
  const pathStart = schemeEnd === -1 ? 0 : base.indexOf('/', schemeEnd + 3);
  if (pathStart === -1) return raw;
  const origin = base.slice(0, pathStart);
  let pathname = base.slice(pathStart);
  for (const p of pathParams) {
    if (!p || p.enabled === false || !p.key) continue;
    const val = encodeURIComponent(String(p.value ?? ''));
    const k = escRe(p.key);
    pathname = pathname.replace(new RegExp(`(:${k}|\\{${k}\\})(?=/|$)`, 'g'), val);
  }
  return origin + pathname + query;
}

function buildMultipartBody(fields = []) {
  const boundary = `----apimanBoundary${crypto.randomBytes(8).toString('hex')}`;
  const chunks = [];
  for (const f of fields) {
    if (!f || f.enabled === false || !f.key) continue;
    const key = String(f.key).replace(/[\r\n]+/g, ' ').replace(/"/g, '\\"');
    if (f.type === 'file' && (f.contentBase64 || f.value)) {
      const name = String(f.fileName || path.basename(f.value || 'file.bin')).replace(/[\r\n]+/g, ' ').replace(/"/g, '\\"');
      const fileBuf = f.contentBase64 ? Buffer.from(f.contentBase64, 'base64') : (() => {
        if (isProcPath(f.value)) throw new Error('Reading /proc/* is forbidden');
        if (!fs.existsSync(f.value)) throw new Error(`Multipart file not found: ${f.value}`);
        return fs.readFileSync(f.value);
      })();
      const head = `--${boundary}\r\nContent-Disposition: form-data; name="${key}"; filename="${name}"\r\nContent-Type: ${guessMime(name)}\r\n\r\n`;
      chunks.push(Buffer.from(head, 'utf8'), fileBuf, Buffer.from('\r\n', 'utf8'));
    } else {
      const head = `--${boundary}\r\nContent-Disposition: form-data; name="${key}"\r\n\r\n${String(f.value ?? '')}\r\n`;
      chunks.push(Buffer.from(head, 'utf8'));
    }
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`, 'utf8'));
  return { contentType: `multipart/form-data; boundary=${boundary}`, body: Buffer.concat(chunks) };
}

function buildBinaryBody(filePath, binaryBase64, binaryName) {
  if (binaryBase64) return { contentType: guessMime(binaryName || 'upload.bin'), body: Buffer.from(binaryBase64, 'base64') };
  if (isProcPath(filePath)) throw new Error('Reading /proc/* is forbidden');
  if (!filePath || !fs.existsSync(filePath)) throw new Error(`Binary file not found: ${filePath || '(empty)'}`);
  return { contentType: guessMime(filePath), body: fs.readFileSync(filePath) };
}

module.exports = { guessMime, applyPathParams, buildMultipartBody, buildBinaryBody };