#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const { listCollections } = require('./models/collectionModel');
const { parseBru } = require('./services/bruParser');
const { executeRequest } = require('./services/protocolClient');
const { handleImport, handleGithub } = require('./controllers/collectionController');

async function runMcp() {
  const raw = fs.readFileSync(0, 'utf8').trim();
  const args = raw ? JSON.parse(raw) : {};
  const tool = process.env.LERD_MCP_TOOL || '';

  if (tool === 'list') {
    process.stdout.write(JSON.stringify({ collections: listCollections(args.site || '') }, null, 2));
    return;
  }
  if (tool === 'send') {
    process.stdout.write(JSON.stringify(await executeRequest(args), null, 2));
    return;
  }
  if (tool === 'import') {
    process.stdout.write(JSON.stringify(await handleImport(args), null, 2));
    return;
  }
  throw new Error(`Unknown MCP tool: ${tool}`);
}

async function runCli(cmdOverride, argsOverride) {
  const argv = argsOverride || process.argv.slice(2);
  const cmd = cmdOverride || process.env.LERD_COMMAND || argv[0] || 'send';
  const rest = cmdOverride || process.env.LERD_COMMAND ? argv : argv.slice(1);
  const site = process.env.LERD_SITE || '';

  if (cmd === 'send') {
    const target = rest[0];
    if (!target) throw new Error('Usage: lerd apiman:send <url | file.bru> [method]');
    const req = target.endsWith('.bru') && fs.existsSync(target)
      ? parseBru(fs.readFileSync(target, 'utf8'), target)
      : { url: target, method: rest[1] || 'GET' };
    const res = await executeRequest(req);
    process.stdout.write(`${res.status} ${res.statusText} (${res.durationMs}ms)\n${res.body}\n`);
    return;
  }

  if (cmd === 'import') {
    const fileOrUrl = rest[0];
    if (!fileOrUrl) throw new Error('Usage: lerd apiman:import <file.bru | file.json | https://documenter.getpostman.com/... | "curl ...">');
    let format = 'postman_url';
    let content = fileOrUrl;
    if (fs.existsSync(fileOrUrl)) {
      content = fs.readFileSync(fileOrUrl, 'utf8');
      format = fileOrUrl.endsWith('.bru') ? 'bru' : 'postman';
    } else if (/^\s*curl\b/i.test(fileOrUrl)) {
      format = 'curl';
    }
    const col = await handleImport({ format, content, site });
    process.stdout.write(`Imported "${col.name}" (${col.requests.length} requests)\n`);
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

  throw new Error(`Unknown command: ${cmd}`);
}

function main(cmdOverride, argsOverride) {
  const runner = process.env.LERD_SURFACE === 'mcp' ? runMcp() : runCli(cmdOverride, argsOverride);
  return runner.catch((err) => {
    process.stderr.write((err.message || String(err)) + '\n');
    process.exit(1);
  });
}

if (require.main === module) main();

module.exports = { main };
