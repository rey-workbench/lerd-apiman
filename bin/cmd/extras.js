'use strict';

const fs = require('node:fs');
const { dispatch } = require('../api');
const { listCollections } = require('../models/collection');

function parseFlag(argv, flag) {
  const idx = argv.indexOf(flag);
  if (idx === -1) return null;
  return argv[idx + 1] || null;
}

async function runExtraCli(cmd, rest, site) {
  if (cmd === 'list') {
    const data = await dispatch('list', { site });
    process.stdout.write(JSON.stringify(data, null, 2) + '\n');
    return true;
  }
  if (cmd === 'export') {
    const colArg = rest[0];
    const format = rest[1] && !rest[1].startsWith('--') ? rest[1] : 'postman';
    if (!colArg) throw new Error('Usage: lerd apiman:export <collection> [postman|openapi|markdown|bru|curl] [--out <file>]');
    const col = listCollections(site).find((c) => c.id === colArg || c.name === colArg);
    if (!col) throw new Error(`Collection not found: ${colArg}`);
    const out = await dispatch('export', { body: { collectionId: col.id, format }, site });
    const outFile = parseFlag(rest, '--out');
    if (outFile) { fs.writeFileSync(outFile, out.content, 'utf8'); process.stdout.write(`Exported to ${outFile}\n`); }
    else process.stdout.write(out.content + '\n');
    return true;
  }
  if (cmd === 'env') {
    const [action = 'list', idOrName] = rest;
    const res = await dispatch('env', { body: { action, id: idOrName }, site });
    process.stdout.write(JSON.stringify(res, null, 2) + '\n');
    return true;
  }
  if (cmd === 'cookies') {
    const [action = 'list', domain = ''] = rest;
    const res = await dispatch('cookies', { body: { action, domain }, site });
    process.stdout.write(JSON.stringify(res, null, 2) + '\n');
    return true;
  }
  if (cmd === 'backup') {
    const [action = 'export', file] = rest;
    if (action === 'restore') {
      if (!file) throw new Error('Usage: lerd apiman:backup restore <backup.json>');
      const res = await dispatch('backup', { body: { bundlePath: file }, site });
      process.stdout.write(JSON.stringify(res, null, 2) + '\n');
    } else {
      const bundle = await dispatch('backup', { body: {}, site });
      const json = JSON.stringify(bundle, null, 2);
      if (file) { fs.writeFileSync(file, json, 'utf8'); process.stdout.write(`Backup saved to ${file}\n`); }
      else process.stdout.write(json + '\n');
    }
    return true;
  }
  return false;
}

module.exports = { parseFlag, runExtraCli };
