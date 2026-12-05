#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const { dispatch } = require('./api');
const { listCollections } = require('./models/collection');
const { parseBru } = require('./services/codecs/bru/parser');
const { runRequest } = require('./controllers/workspace');
const { handleImport, handleGithub } = require('./controllers/collection');
const { runCollection } = require('./services/runner');
const { startMockServer } = require('./services/mock');
const { parseFlag, runExtraCli } = require('./cmd/extras');
const { stripImportedLocalPaths } = require('./services/codecs/autoDetect');

function sanitizeMcpArgs(action, args = {}) {
  if (action === 'send' || action === 'save') {
    stripImportedLocalPaths({ requests: [args, args.request].filter(Boolean) });
  }
  if (action === 'env' && args.action === 'upsert') {
    if (args.env && typeof args.env === 'object') args.env = { ...args.env, imported: true };
    else return { ...args, env: { ...args, imported: true }, imported: true };
  }
  return args;
}

async function runMcp(toolOverride) {
  const raw = fs.readFileSync(0, 'utf8').trim();
  const rawTool = toolOverride || process.env.LERD_MCP_TOOL || '';
  const action = rawTool === 'run' ? 'runner' : rawTool;
  const args = sanitizeMcpArgs(action, raw ? JSON.parse(raw) : {});
  const res = await dispatch(action, { body: args, site: args.site || process.env.LERD_SITE || '', fromMcp: true });
  process.stdout.write(JSON.stringify(res, null, 2));
}

async function runCli(cmdOverride, argsOverride) {
  const argv = argsOverride || process.argv.slice(2);
  const cmd = cmdOverride || process.env.LERD_COMMAND || argv[0] || 'send';
  const rest = cmdOverride || process.env.LERD_COMMAND ? argv : argv.slice(1);
  const site = process.env.LERD_SITE || '';

  if (await runExtraCli(cmd, rest, site)) return;

  if (cmd === 'send') {
    const target = rest[0];
    if (!target) throw new Error('Usage: lerd apiman:send <url | file.bru> [method] [--out <file>]');
    const req = target.endsWith('.bru') && fs.existsSync(target)
      ? parseBru(fs.readFileSync(target, 'utf8'), target)
      : { url: target, method: (rest[1] && !rest[1].startsWith('--') ? rest[1] : 'GET') };
    const saveTo = parseFlag(rest, '--out') || '';
    const res = await runRequest({ request: req, site });
    if (saveTo) fs.writeFileSync(saveTo, res.body || '', 'utf8');
    process.stdout.write(`${res.status} ${res.statusText} (${res.durationMs}ms)${saveTo ? ` -> ${saveTo}` : ''}\n${res.body}\n`);
    return;
  }
  if (cmd === 'import') {
    const [fileOrUrl, name] = rest;
    if (!fileOrUrl) throw new Error('Usage: lerd apiman:import <file | folder | .zip | url | "curl ..."> [name]');
    const col = await handleImport({ format: 'auto', content: fileOrUrl, name, site });
    process.stdout.write(`Imported "${col.name}" (${(col.requests || []).length} root requests)\n`);
    return;
  }
  if (cmd === 'github') {
    const [action, repo, filePath = 'apiman.json', branch = 'main'] = rest;
    if (!action || !repo) throw new Error('Usage: lerd apiman:github <pull|push> <owner/repo> [path] [branch]');
    const cols = listCollections(site);
    const res = await handleGithub({ action, repo, filePath, branch, collectionId: cols[0] && cols[0].id, site });
    process.stdout.write(JSON.stringify(res, null, 2) + '\n');
    return;
  }
  if (cmd === 'run') {
    const col = rest[0];
    if (!col) throw new Error('Usage: lerd apiman:run <collection> [--iterations N] [--concurrency N]');
    const iterations = Number(parseFlag(rest, '--iterations') || 1);
    const concurrency = Number(parseFlag(rest, '--concurrency') || 1);
    const report = await runCollection({ collectionId: col, iterations, concurrency, site });
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
    if (report.failed > 0) process.exit(1);
    return;
  }
  if (cmd === 'mock') {
    const [col, port] = rest;
    if (!col) throw new Error('Usage: lerd apiman:mock <collection-id-or-name> [port]');
    const m = await startMockServer({ collectionId: col, port, site });
    process.stdout.write(`Mock server listening on http://127.0.0.1:${m.port} (${m.routes} routes)\n`);
    return new Promise(() => {});
  }

  throw new Error(`Unknown command: ${cmd}`);
}

function main(cmdOverride, argsOverride, forceMcp) {
  const runner = (forceMcp || process.env.LERD_SURFACE === 'mcp') ? runMcp(cmdOverride) : runCli(cmdOverride, argsOverride);
  return runner.catch((err) => {
    process.stderr.write((err.message || String(err)) + '\n');
    process.exit(1);
  });
}

if (require.main === module) main();

module.exports = { main, sanitizeMcpArgs };
