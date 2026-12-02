'use strict';

const { normalizeRequest } = require('../../models/requestSchema');
const { normalizeCollection } = require('../../models/tree');

function parseOpenApi(raw, { name, site = '', source = 'openapi' } = {}) {
  const spec = typeof raw === 'string' ? JSON.parse(raw) : raw;
  const info = spec.info || {};
  const baseUrl = (spec.servers && spec.servers[0] && spec.servers[0].url)
    || (spec.host ? `${(spec.schemes && spec.schemes[0]) || 'https'}://${spec.host}${spec.basePath || ''}` : '{{base_url}}');
  const folders = {};
  const rootRequests = [];

  for (const [routePath, methods] of Object.entries(spec.paths || {})) {
    for (const [m, op] of Object.entries(methods || {})) {
      if (!['get', 'post', 'put', 'patch', 'delete', 'head', 'options'].includes(m.toLowerCase())) continue;
      const params = (op.parameters || []).filter((p) => p.in === 'query').map((p) => ({ key: p.name, value: String(p.example ?? ''), enabled: Boolean(p.required) }));
      const headers = {};
      for (const p of (op.parameters || []).filter((x) => x.in === 'header')) headers[p.name] = String(p.example ?? '');
      const hasBody = Boolean(op.requestBody);
      const req = normalizeRequest({
        name: op.summary || op.operationId || `${m.toUpperCase()} ${routePath}`,
        method: m.toUpperCase(),
        url: `${baseUrl.replace(/\/+$/, '')}${routePath}`,
        params,
        headers,
        bodyMode: hasBody ? 'json' : 'none',
        body: hasBody ? '{}' : ''
      });
      const tag = (op.tags && op.tags[0]) || '';
      if (tag) {
        if (!folders[tag]) folders[tag] = { name: tag, folders: [], requests: [] };
        folders[tag].requests.push(req);
      } else rootRequests.push(req);
    }
  }
  return normalizeCollection({ name: name || info.title || 'OpenAPI Import', site, source, folders: Object.values(folders), requests: rootRequests });
}

function parseHar(raw, { name, site = '' } = {}) {
  const har = typeof raw === 'string' ? JSON.parse(raw) : raw;
  const entries = (har.log && har.log.entries) || [];
  const requests = entries.slice(0, 100).map((e) => {
    const r = e.request || {};
    const headers = {};
    for (const h of r.headers || []) if (h.name && !h.name.startsWith(':')) headers[h.name] = h.value || '';
    const postText = r.postData && r.postData.text ? r.postData.text : '';
    return normalizeRequest({ name: `${r.method || 'GET'} ${(new URL(r.url)).pathname}`, method: r.method || 'GET', url: r.url || '', headers, body: postText });
  });
  return normalizeCollection({ name: name || 'HAR Import', site, source: 'har', requests });
}

function parseInsomnia(raw, { name, site = '' } = {}) {
  const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
  const res = (data.resources || []).filter((r) => r._type === 'request');
  const requests = res.map((r) => normalizeRequest({
    name: r.name || r.url, method: r.method || 'GET', url: r.url || '',
    headers: Object.fromEntries((r.headers || []).map((h) => [h.name, h.value])),
    body: r.body && r.body.text ? r.body.text : ''
  }));
  return normalizeCollection({ name: name || 'Insomnia Import', site, source: 'insomnia', requests });
}

function parseDotEnv(text) {
  const vars = [];
  for (const line of String(text || '').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq === -1) continue;
    const key = t.slice(0, eq).trim();
    const val = t.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (key) vars.push({ key, value: val, secret: /secret|key|token|pass/i.test(key), enabled: true });
  }
  return vars;
}

function parseThunder(raw, { name, site = '' } = {}) {
  const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
  const requests = (data.requests || []).map((r) => normalizeRequest({
    name: r.name || r.url, method: r.method || 'GET', url: r.url || '',
    headers: Object.fromEntries((r.headers || []).map((h) => [h.name, h.value])),
    body: r.body && r.body.raw ? r.body.raw : ''
  }));
  return normalizeCollection({ name: name || data.collectionName || 'Thunder Import', site, source: 'thunder', requests });
}

function parseHoppscotch(raw, { name, site = '' } = {}) {
  const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
  const requests = (data.requests || []).map((r) => normalizeRequest({
    name: r.name || r.endpoint, method: r.method || 'GET', url: r.endpoint || '',
    headers: Object.fromEntries((r.headers || []).map((h) => [h.key, h.value])),
    body: r.body && r.body.body ? r.body.body : ''
  }));
  return normalizeCollection({ name: name || data.name || 'Hoppscotch Import', site, source: 'hoppscotch', requests });
}

module.exports = { parseOpenApi, parseHar, parseInsomnia, parseDotEnv, parseThunder, parseHoppscotch };