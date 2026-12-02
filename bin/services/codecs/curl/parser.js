'use strict';

const { inferBodyMode, normalizeRequest } = require('../../../models/requestSchema');

function tokenizeShell(command) {
  const src = String(command || '').replace(/\\\r?\n/g, ' ').trim();
  const tokens = [];
  let cur = '';
  let quote = null;
  let inToken = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quote) {
      if (ch === quote) quote = null;
      else cur += (ch === '\\' && quote === '"' && i + 1 < src.length) ? src[++i] : ch;
      inToken = true;
    } else if (ch === '\'' || ch === '"') { quote = ch; inToken = true; }
    else if (ch === '\\' && i + 1 < src.length) { cur += src[++i]; inToken = true; }
    else if (/\s/.test(ch)) { if (inToken) { tokens.push(cur); cur = ''; inToken = false; } }
    else { cur += ch; inToken = true; }
  }
  if (inToken) tokens.push(cur);
  return tokens;
}

/** Parse a cURL shell command into a canonical request. */
function parseCurl(command, fallbackName = 'Imported cURL') {
  const tokens = tokenizeShell(command);
  if (!tokens.length) throw new Error('Empty cURL command');
  let i = tokens[0].toLowerCase() === 'curl' ? 1 : 0;
  let method = '';
  let url = '';
  const headers = {};
  const dataParts = [];
  const form = [];
  let auth = { type: 'none' };
  let insecure = false;
  let forceGet = false;
  let isUrlEncoded = false;
  const take = (idx, flag) => {
    const eq = flag.indexOf('=');
    return eq !== -1 ? { val: flag.slice(eq + 1), next: idx } : { val: tokens[idx + 1] || '', next: idx + 1 };
  };

  for (; i < tokens.length; i++) {
    const t = tokens[i];
    if (t === '-X' || t === '--request' || t.startsWith('--request=')) {
      const r = take(i, t); method = r.val.toUpperCase(); i = r.next;
    } else if (t === '-H' || t === '--header' || t.startsWith('--header=')) {
      const r = take(i, t); i = r.next;
      const sep = r.val.indexOf(':');
      if (sep !== -1) {
        const k = r.val.slice(0, sep).trim();
        const v = r.val.slice(sep + 1).trim();
        if (k.toLowerCase() === 'authorization' && /^bearer\s+/i.test(v)) auth = { type: 'bearer', token: v.replace(/^bearer\s+/i, '').trim() };
        else if (k) headers[k] = v;
      }
    } else if (t === '-u' || t === '--user' || t.startsWith('--user=')) {
      const r = take(i, t); i = r.next;
      const sep = r.val.indexOf(':');
      auth = { type: 'basic', username: sep === -1 ? r.val : r.val.slice(0, sep), password: sep === -1 ? '' : r.val.slice(sep + 1) };
    } else if (/^-(?:d|-data(?:-raw|-binary|-ascii|-urlencode)?)(?:=|$)/.test(t)) {
      if (t.includes('urlencode')) isUrlEncoded = true;
      const r = take(i, t); i = r.next; dataParts.push(r.val);
    } else if (t === '-k' || t === '--insecure') insecure = true;
    else if (t === '-G' || t === '--get') forceGet = true;
    else if (t === '--url' || t.startsWith('--url=')) { const r = take(i, t); i = r.next; url = r.val; }
    else if (t === '-A' || t === '--user-agent' || t.startsWith('--user-agent=')) { const r = take(i, t); i = r.next; headers['User-Agent'] = r.val; }
    else if (!t.startsWith('-') && !url) url = t;
  }

  if (!url) throw new Error('No URL found in cURL command');
  if (!/^https?:\/\//i.test(url) && !url.includes('://') && !url.startsWith('{{')) url = `https://${url}`;

  let body = dataParts.join('&');
  let bodyMode = 'none';
  if (forceGet && body) { url += (url.includes('?') ? '&' : '?') + body; body = ''; }
  else if (isUrlEncoded && body) {
    bodyMode = 'form';
    for (const [k, v] of new URLSearchParams(body).entries()) form.push({ key: k, value: v, enabled: true });
    body = '';
  } else if (body) bodyMode = inferBodyMode(body);

  const finalMethod = forceGet ? 'GET' : (method || (body || form.length ? 'POST' : 'GET'));
  let name = fallbackName;
  try { name = `${finalMethod} ${new URL(url).pathname || '/'}`; } catch { /* keep fallback */ }

  return normalizeRequest({ name, protocol: 'http', method: finalMethod, url, headers, auth, bodyMode, body, form, options: { insecure } });
}

module.exports = { parseCurl };
