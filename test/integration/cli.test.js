'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { withTmpData, runBin } = require('../helpers');
const { parseFlag, runExtraCli } = require('../../bin/cmd/extras');
const { dispatch } = require('../../bin/api');
const { listLocalTargets } = require('../../bin/services/lerd');

test('integration/cli: parseFlag & runExtraCli export --out and backup export/restore', async () => {
  assert.equal(parseFlag(['col', 'postman', '--out', '/tmp/a.json'], '--out'), '/tmp/a.json');
  assert.equal(parseFlag(['col'], '--out'), null);
  await withTmpData('apiman-cli-', async (tmp) => {
    const col = await dispatch('import', { body: { content: 'curl https://api.test/ping', name: 'CLI Col' } });
    const expFile = path.join(tmp, 'out.md');
    const bakFile = path.join(tmp, 'bak.json');
    const origWrite = process.stdout.write;
    process.stdout.write = () => true;
    try {
      await runExtraCli('export', [col.id, 'markdown', '--out', expFile], '');
      assert.match(fs.readFileSync(expFile, 'utf8'), /# CLI Col/);
      await runExtraCli('backup', ['export', bakFile], '');
      assert.equal(JSON.parse(fs.readFileSync(bakFile, 'utf8')).apimanBackup, 1);
      await dispatch('delete', { body: { collectionId: col.id } });
      await runExtraCli('backup', ['restore', bakFile], '');
      assert.equal((await dispatch('list')).collections.length, 1);
    } finally {
      process.stdout.write = origWrite;
    }
  });
});

test('integration/cli: listLocalTargets reads Lerd /api/sites & /api/services with Bearer token', async () => {
  let seenAuth = '';
  const srv = http.createServer((req, res) => {
    seenAuth = req.headers.authorization || '';
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/api/sites') return res.end(JSON.stringify([{ name: 'blog', domains: ['blog.test'], framework: 'laravel', secured: true }]));
    if (req.url === '/api/services') return res.end(JSON.stringify([{ name: 'mysql', running: true, port: 3306 }]));
    res.statusCode = 404; res.end('{}');
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const [prevUrl, prevTok] = [process.env.LERD_API_URL, process.env.LERD_API_TOKEN];
  process.env.LERD_API_URL = `http://127.0.0.1:${srv.address().port}`;
  process.env.LERD_API_TOKEN = 'test-lerd-token';
  try {
    const out = await listLocalTargets();
    assert.deepEqual([out.available, out.sites[0].name, out.services[0].name, seenAuth], [true, 'blog', 'mysql', 'Bearer test-lerd-token']);
  } finally {
    if (prevUrl === undefined) delete process.env.LERD_API_URL; else process.env.LERD_API_URL = prevUrl;
    if (prevTok === undefined) delete process.env.LERD_API_TOKEN; else process.env.LERD_API_TOKEN = prevTok;
    srv.close();
  }
});

test('integration/cli: subprocess cmd & manifest MCP entrypoints without LERD_MCP_TOOL', () => {
  const manifest = fs.readFileSync(path.join(__dirname, '..', '..', 'plugin.yaml'), 'utf8');
  const mcpRuns = [...manifest.matchAll(/run:\s*(bin\/mcp\/[a-z]+\.js)/g)].map((m) => m[1]);
  assert.equal(mcpRuns.length, 12);
  for (const r of mcpRuns) assert.equal(fs.existsSync(path.join(__dirname, '..', '..', r)), true);
  withTmpData('apiman-cli-sub-', () => {
    assert.equal(runBin('bin/cmd/import.js', { args: ['curl -X GET https://api.test/ping', 'Smoke'] }).status, 0);
    assert.match(runBin('bin/cmd/list.js').stdout, /"Smoke"/);
    assert.match(runBin('bin/cmd/env.js', { args: ['list'] }).stdout, /"environments"/);
    assert.match(runBin('bin/cmd/cookies.js', { args: ['list'] }).stdout, /"cookies"/);
    const mcpEnv = { LERD_SURFACE: 'mcp' };
    assert.match(runBin('bin/mcp/list.js', { input: '{}', env: mcpEnv }).stdout, /"Smoke"/);
    assert.match(runBin('bin/mcp/backup.js', { input: '{}', env: mcpEnv }).stdout, /"apimanBackup": 1/);
    assert.match(runBin('bin/cli.js', { input: '{}', env: { LERD_SURFACE: 'mcp', LERD_MCP_TOOL: 'list' } }).stdout, /"Smoke"/);
  });
});
