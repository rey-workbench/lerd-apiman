'use strict';

const { normalizeRequest } = require('../../../models/requestSchema');

function shQuote(val) {
  return `'${String(val).replace(/'/g, "'\\''")}'`;
}

/** Serialize a canonical request to a shell cURL command. */
function toCurl(rawReq) {
  const r = normalizeRequest(rawReq);
  let targetUrl = r.url || 'https://example.test';
  const queryExtras = r.params.filter((p) => p.enabled && p.key);
  if (r.auth.type === 'apikey' && r.auth.in === 'query' && r.auth.key) {
    queryExtras.push({ key: r.auth.key, value: r.auth.value });
  }
  if (queryExtras.length) {
    const qs = queryExtras.map((p) => `${encodeURIComponent(p.key)}=${encodeURIComponent(p.value)}`).join('&');
    targetUrl += (targetUrl.includes('?') ? '&' : '?') + qs;
  }

  const method = r.protocol === 'graphql' ? 'POST' : r.method;
  const parts = [`curl -X ${method} ${shQuote(targetUrl)}`];
  if (r.options.insecure) parts.push('-k');
  if (!r.options.followRedirects) parts.push('--max-redirs 0');

  const hdrs = { ...r.headers };
  const hasAuth = Object.keys(hdrs).some((k) => k.toLowerCase() === 'authorization');
  const hasCt = Object.keys(hdrs).some((k) => k.toLowerCase() === 'content-type');
  if (r.auth.type === 'bearer' && r.auth.token && !hasAuth) {
    hdrs.Authorization = `Bearer ${r.auth.token}`;
  } else if (r.auth.type === 'basic' && (r.auth.username || r.auth.password)) {
    parts.push(`-u ${shQuote(`${r.auth.username}:${r.auth.password}`)}`);
  } else if (r.auth.type === 'apikey' && r.auth.in !== 'query' && r.auth.key) {
    hdrs[r.auth.key] = r.auth.value;
  }

  let bodyStr = '';
  if (r.protocol === 'graphql') {
    let vars = {};
    try { if (r.variables && r.variables.trim()) vars = JSON.parse(r.variables); } catch { /* ignore */ }
    if (!hasCt) hdrs['Content-Type'] = 'application/json';
    bodyStr = JSON.stringify({ query: r.query, variables: vars });
  } else if (r.bodyMode === 'form') {
    const enabledForm = r.form.filter((f) => f.enabled && f.key);
    if (enabledForm.length) {
      if (!hasCt) hdrs['Content-Type'] = 'application/x-www-form-urlencoded';
      bodyStr = new URLSearchParams(enabledForm.map((f) => [f.key, f.value])).toString();
    }
  } else if (!['GET', 'HEAD'].includes(method) && r.bodyMode !== 'none' && r.body) {
    if (!hasCt && r.contentType) hdrs['Content-Type'] = r.contentType;
    bodyStr = r.body;
  }

  for (const [k, v] of Object.entries(hdrs)) parts.push(`-H ${shQuote(`${k}: ${v}`)}`);
  if (bodyStr) parts.push(`--data-raw ${shQuote(bodyStr)}`);
  return parts.join(' \\\n  ');
}

module.exports = { toCurl };
