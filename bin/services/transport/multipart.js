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

function applyPathParams(urlStr, pathParams = []) {
  let out = String(urlStr || '');
  for (const p of pathParams) {
    if (!p || p.enabled === false || !p.key) continue;
    const val = encodeURIComponent(String(p.value ?? ''));
    out = out.replace(new RegExp(`(:${p.key}|\\{${p.key}\\})(?=/|$|\\?)`, 'g'), val);
  }
  return out;
}

function buildMultipartBody(fields = []) {
  const boundary = `----apimanBoundary${crypto.randomBytes(8).toString('hex')}`;
  const chunks = [];
  for (const f of fields) {
    if (!f || f.enabled === false || !f.key) continue;
    const key = String(f.key).replace(/"/g, '\\"');
    if (f.type === 'file' && (f.contentBase64 || f.value)) {
      const name = String(f.fileName || path.basename(f.value || 'file.bin')).replace(/"/g, '\\"');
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