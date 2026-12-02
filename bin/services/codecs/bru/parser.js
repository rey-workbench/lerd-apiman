'use strict';

const { METHODS, PROTOCOLS, normalizeRequest } = require('../../../models/requestSchema');

function extractBlocks(text) {
  const blocks = {};
  let current = null;
  let depth = 0;
  let buf = [];
  for (const line of String(text || '').split(/\r?\n/)) {
    const open = !current && line.match(/^([a-z0-9:_-]+)\s*\{\s*$/i);
    if (open) { current = open[1].toLowerCase(); depth = 1; buf = []; continue; }
    if (!current) continue;
    for (const ch of line) depth += ch === '{' ? 1 : (ch === '}' ? -1 : 0);
    if (depth <= 0) { blocks[current] = buf.join('\n').trim(); current = null; depth = 0; }
    else buf.push(line);
  }
  return blocks;
}

function parseKvRows(src = '') {
  return src.split(/\r?\n/).reduce((rows, l) => {
    const idx = l.indexOf(':');
    if (idx === -1) return rows;
    let k = l.slice(0, idx).trim();
    const disabled = k.startsWith('~');
    if (disabled) k = k.slice(1).trim();
    if (k) rows.push({ key: k, value: l.slice(idx + 1).trim(), enabled: !disabled });
    return rows;
  }, []);
}

const parseKV = (src = '') => Object.fromEntries(parseKvRows(src).filter((r) => r.enabled).map((r) => [r.key, r.value]));

/** Parse a Bruno (.bru) file into a canonical request. */
function parseBru(text, fallbackName = 'Imported .bru') {
  const blocks = extractBlocks(text);
  const meta = parseKV(blocks.meta);
  const methodKey = METHODS.map((m) => m.toLowerCase()).find((m) => blocks[m]);
  const protoBlockKey = ['ws', 'grpc'].find((p) => blocks[p]);
  const reqBlock = parseKV(blocks[methodKey || protoBlockKey] || '');
  const isGraphql = Boolean(blocks['body:graphql']) || reqBlock.body === 'graphql' || meta.type === 'graphql';
  const protocol = PROTOCOLS.includes(meta.type) ? meta.type : (protoBlockKey || (isGraphql ? 'graphql' : 'http'));

  let auth = { type: 'none' };
  if (blocks['auth:bearer']) auth = { type: 'bearer', token: parseKV(blocks['auth:bearer']).token || '' };
  else if (blocks['auth:basic']) {
    const a = parseKV(blocks['auth:basic']);
    auth = { type: 'basic', username: a.username || '', password: a.password || '' };
  } else if (blocks['auth:apikey']) {
    const a = parseKV(blocks['auth:apikey']);
    auth = { type: 'apikey', key: a.key || '', value: a.value || '', in: (a.placement === 'queryparams' || a.in === 'query') ? 'query' : 'header' };
  }

  let bodyMode = 'none';
  let form = [];
  let body = '';
  let contentType = 'application/json';
  if (blocks['body:form-urlencoded']) { bodyMode = 'form'; form = parseKvRows(blocks['body:form-urlencoded']); }
  else if (blocks['body:json']) { bodyMode = 'json'; body = blocks['body:json']; }
  else if (blocks['body:text'] || blocks['body:xml']) {
    bodyMode = 'raw';
    body = blocks['body:text'] || blocks['body:xml'];
    contentType = blocks['body:xml'] ? 'application/xml' : 'text/plain';
  }

  return normalizeRequest({
    name: meta.name || fallbackName,
    protocol,
    method: methodKey ? methodKey.toUpperCase() : (protocol === 'graphql' ? 'POST' : 'GET'),
    url: reqBlock.url || '',
    params: parseKvRows(blocks['params:query'] || blocks.query),
    headers: parseKV(blocks.headers),
    auth,
    bodyMode,
    contentType,
    body,
    form,
    query: blocks['body:graphql'] || reqBlock.method || '',
    variables: blocks['body:graphql:vars'] || ''
  });
}

module.exports = { parseBru };
