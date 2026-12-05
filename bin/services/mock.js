'use strict';

const http = require('node:http');
const { listCollections } = require('../models/collection');

function collectMockRoutes(node, out = []) {
  for (const r of node.requests || []) {
    try {
      const normalized = String(r.url || '')
        .replace(/^\{\{[^}]+\}\}/, 'http://mock.local')
        .replace(/\{\{([^}]+)\}\}/g, ':$1');
      const p = new URL(normalized, 'http://mock.local').pathname;
      const ex = r.examples && r.examples[0];
      out.push({ method: (r.method || 'GET').toUpperCase(), path: p || '/', status: (ex && ex.status) || 200, contentType: (ex && ex.contentType) || 'application/json', body: ex ? ex.body : (r.body || JSON.stringify({ mock: true, name: r.name })) });
    } catch { /* ignore */ }
  }
  for (const f of node.folders || []) collectMockRoutes(f, out);
  return out;
}

function startMockServer({ collectionId, port = 4010, site = '' }) {
  const col = listCollections(site).find((c) => c.id === collectionId || c.name === collectionId);
  if (!col) throw new Error('Collection not found');
  const routes = collectMockRoutes(col);
  const server = http.createServer((req, res) => {
    const pathname = (req.url || '/').split('?')[0];
    const hit = routes.find((r) => r.method === req.method && r.path === pathname);
    if (!hit) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Mock route not found', method: req.method, path: pathname }));
      return;
    }
    res.writeHead(hit.status, { 'Content-Type': hit.contentType || 'application/json' });
    res.end(hit.body);
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(Number(port) || 4010, '127.0.0.1', () => resolve({ server, port: server.address().port, routes: routes.length }));
  });
}

module.exports = { collectMockRoutes, startMockServer };