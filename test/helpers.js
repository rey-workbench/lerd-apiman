'use strict';

const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { execFile, execFileSync, spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');

function withTmpData(prefix, fn) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const prev = process.env.LERD_PLUGIN_DATA;
  process.env.LERD_PLUGIN_DATA = tmp;
  const cleanup = () => {
    if (prev === undefined) delete process.env.LERD_PLUGIN_DATA;
    else process.env.LERD_PLUGIN_DATA = prev;
    fs.rmSync(tmp, { recursive: true, force: true });
  };
  try {
    const res = fn(tmp);
    return res && typeof res.then === 'function' ? res.finally(cleanup) : (cleanup(), res);
  } catch (e) { cleanup(); throw e; }
}

function runBin(rel, { args = [], input, env = {} } = {}) {
  return spawnSync(process.execPath, [path.join(ROOT, rel), ...args], {
    input,
    encoding: 'utf8',
    env: { ...process.env, ...env }
  });
}

function runBinAsync(rel, { args = [], input, env = {} } = {}) {
  return new Promise((resolve, reject) => {
    const child = execFile(process.execPath, [path.join(ROOT, rel), ...args], {
      encoding: 'utf8',
      env: { ...process.env, ...env }
    }, (err, stdout, stderr) => (err ? reject(err) : resolve({ stdout, stderr })));
    if (input !== undefined) child.stdin.end(input);
  });
}

function makeZip(zipPath, entries) {
  const py = "import sys,json,zipfile;z=zipfile.ZipFile(sys.argv[1],'w');[z.writestr((lambda i: setattr(i,'external_attr',int(m,8)<<16) or i)(zipfile.ZipInfo(n)),b) if m else z.writestr(n,b) for n,b,m in json.loads(sys.argv[2])];z.close()";
  const norm = entries.map(([n, b, m = null]) => [n, b, m]);
  execFileSync('python3', ['-c', py, zipPath, JSON.stringify(norm)]);
}

async function withEchoServer(fn) {
  let last = null;
  const srv = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      last = { url: req.url, headers: req.headers, body: Buffer.concat(chunks).toString('utf8') };
      res.end('ok');
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try {
    return await fn(`http://127.0.0.1:${srv.address().port}`, () => last);
  } finally {
    srv.close();
  }
}

module.exports = { withTmpData, runBin, runBinAsync, makeZip, withEchoServer };
