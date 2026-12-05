#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const rel = (p) => path.relative(ROOT, p).replaceAll('\\', '/');
const fail = (msg) => { console.error('FAIL:', msg); process.exitCode = 1; };

function walk(dir, { maxDepth = Infinity, skip = () => false } = {}, depth = 0) {
  if (depth > maxDepth || !fs.existsSync(dir)) return [];
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (skip(rel(full), ent)) continue;
    if (ent.isDirectory()) out.push(...walk(full, { maxDepth, skip }, depth + 1));
    else if (ent.isFile()) out.push(full);
  }
  return out;
}

const textLines = (p) => fs.readFileSync(p, 'utf8').split(/\r?\n/);
const lineCount = (p) => fs.readFileSync(p, 'utf8').replace(/\n$/, '').split('\n').length;
const grepFiles = (files, re) => {
  const hits = [];
  for (const f of files) {
    textLines(f).forEach((ln, i) => { if (re.test(ln)) hits.push(`${rel(f)}:${i + 1}:${ln}`); });
  }
  return hits;
};

const codeFiles = ['bin', 'ui', 'test'].flatMap((d) =>
  walk(path.join(ROOT, d), { skip: (r) => r.startsWith('ui/vendor/') || r === 'ui/vendor' })
);
const jsFiles = codeFiles.filter((f) => f.endsWith('.js'));
try {
  for (const f of jsFiles) execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
} catch (e) { fail(`Syntax check failed: ${e.stderr || e.message}`); }

for (const f of codeFiles.filter((f) => /\.(js|css|ya?ml)$/.test(f))) {
  const n = lineCount(f);
  if (n > 250) fail(`Line limit >250: ${rel(f)} (${n})`);
}
if (lineCount(path.join(ROOT, 'plugin.yaml')) > 100) fail('plugin.yaml >100 lines');
if (lineCount(path.join(ROOT, 'ui/vendor/highlight.js')) < 100) fail('ui/vendor/highlight.js <100 lines');
const htmlHits = grepFiles(walk(path.join(ROOT, 'ui')).filter((f) => f.endsWith('.html')), /<(script|link)[^>]+https?:\/\//i);
if (htmlHits.length) fail(`External URL in HTML:\n${htmlHits.join('\n')}`);

const manifest = fs.readFileSync(path.join(ROOT, 'plugin.yaml'), 'utf8');
for (const k of ['api_version', 'name', 'lerd', 'version', 'description', 'docs', 'icon', 'screenshots', 'requires']) {
  if (!new RegExp(`^${k}:`, 'm').test(manifest)) fail(`Missing plugin.yaml key: ${k}`);
}
if (/\bsaveTo\b/.test(manifest)) fail('Forbidden saveTo in plugin.yaml');
let inApiBlock = false;
for (const ln of manifest.split(/\r?\n/)) {
  if (/^api:\s*$/.test(ln)) { inApiBlock = true; continue; }
  if (inApiBlock && /^\S/.test(ln)) inApiBlock = false;
  if (/^\s+-\s+\{\s*path:/.test(ln) && !/loopback_only:\s*true/.test(ln)) fail(`Missing loopback_only: ${ln}`);
  if (inApiBlock && /^\s+-\s+path:/.test(ln) && !/loopback_only:\s*true/.test(ln)) {
    fail(`Multi-line API route missing inline loopback_only: ${ln}`);
  }
}
for (const dir of ['bin/routes', 'bin/mcp']) {
  for (const f of walk(path.join(ROOT, dir)).filter((x) => x.endsWith('.js'))) {
    if (textLines(f)[0] !== '#!/usr/bin/env node') fail(`Missing shebang: ${rel(f)}`);
    if (lineCount(f) > 6) fail(`Wrapper >6 lines: ${rel(f)}`);
  }
}
if (/^\s+run:\s*bin\/cli\.js\b/m.test(manifest)) fail('MCP tools in plugin.yaml must use explicit bin/mcp/<tool>.js');
for (const d of ['unit', 'integration', 'security', 'regression', 'ui']) {
  if (!fs.existsSync(path.join(ROOT, 'test', d, 'index.js'))) fail(`Missing test/${d}/index.js`);
}
for (const img of walk(path.join(ROOT, 'docs/images'))) {
  if (fs.statSync(img).size > 1048576) fail(`Image >1MB: ${rel(img)}`);
}

// 3. Lerd catalog Terms 5, 7, 9, 11 & 20
const binFiles = walk(path.join(ROOT, 'bin'));
const uiAll = walk(path.join(ROOT, 'ui'));
const binUi = [...binFiles, ...uiAll];
for (const f of binUi) {
  if (/\.min\.(js|css)$/.test(f)) fail(`Minified file forbidden: ${rel(f)}`);
  const buf = fs.readFileSync(f).subarray(0, 4);
  const magic = buf.toString('hex');
  if (buf.subarray(0, 4).equals(Buffer.from([0x7f, 0x45, 0x4c, 0x46])) ||
      ['feedface', 'feedfacf', 'cefaedfe', 'cffaedfe'].includes(magic) ||
      (buf[0] === 0x4d && buf[1] === 0x5a)) {
    fail(`Binary executable forbidden: ${rel(f)}`);
  }
}
const checkAllow = (files, re, allowSet, label) => {
  const bad = grepFiles(files, re).filter((h) => !allowSet.has(h.split(':')[0]));
  if (bad.length) fail(`${label}:\n${bad.join('\n')}`);
};
checkAllow(binUi, /(curl|wget)[^|]*\|\s*(ba)?sh\b/, new Set(), 'Pipe-to-shell forbidden');
checkAllow(binFiles, /\b(writeFileSync|writeFile|appendFile)\b/, new Set([
  'bin/models/storage.js', 'bin/cli.js', 'bin/cmd/extras.js', 'bin/services/codecs/dirImporter.js'
]), 'Unallowlisted file write');
checkAllow(binFiles, /\bLERD_API_TOKEN\b/, new Set(['bin/services/lerd.js']), 'Unallowlisted LERD_API_TOKEN');
checkAllow(binFiles, /\bsaveTo\b/, new Set(['bin/cli.js']), 'Unallowlisted saveTo');
for (const f of ['bin/controllers/collection.js', 'bin/services/codecs/exporters.js', 'bin/cli.js']) {
  if (!fs.readFileSync(path.join(ROOT, f), 'utf8').includes('stripImportedLocalPaths')) {
    fail(`Missing stripImportedLocalPaths in ${f}`);
  }
}

// 4. Security SAST: zero deps, allowlist boundaries & secret audit
if (fs.existsSync(path.join(ROOT, 'package.json')) || fs.existsSync(path.join(ROOT, 'node_modules'))) {
  fail('Third-party npm deps forbidden');
}
for (const f of walk(ROOT, { maxDepth: 4, skip: (r) => r === '.git' || r.startsWith('.git/') })) {
  if ((fs.statSync(f).mode & 0o002) !== 0) fail(`World-writable file: ${rel(f)}`);
}
const binUiNoVendor = [...binFiles, ...uiAll.filter((f) => !rel(f).startsWith('ui/vendor/'))];
const uiNoVendor = uiAll.filter((f) => !rel(f).startsWith('ui/vendor/'));
checkAllow(binUiNoVendor, /\beval\s*\(|new\s+Function\s*\(|vm\.runIn|shell:\s*true/, new Set(), 'Dynamic code/shell');
checkAllow(binUiNoVendor, /(^|[^.\w])exec(Sync)?\s*\(/, new Set(), 'exec/execSync forbidden');
checkAllow(binFiles, /child_process/, new Set([
  'bin/services/github.js',
  'bin/services/transport/protocol.js', 'bin/services/auth/vault.js'
]), 'Unallowlisted child_process');
checkAllow(binFiles, /process\.env/, new Set([
  'bin/api.js', 'bin/cli.js', 'bin/controllers/workspace.js', 'bin/models/storage.js',
  'bin/services/auth/vault.js', 'bin/services/github.js', 'bin/services/lerd.js'
]), 'Unallowlisted process.env');
checkAllow(binUiNoVendor, /__proto__|constructor\.prototype|Object\.setPrototypeOf/, new Set(), 'Prototype sink');
checkAllow(uiNoVendor, /document\.write|outerHTML|insertAdjacentHTML|setHTMLUnsafe|javascript:|<[^>]*\bon[a-z]+\s*=|setAttribute\s*\(\s*['"]on[a-z]+['"]/i, new Set(), 'DOM XSS sink');
const badInner = grepFiles(uiNoVendor, /(\.innerHTML|\['innerHTML'\])\s*(\+)?=/).filter(
  (h) => !/\.innerHTML\s*=\s*(''(?:;|\s|$)|highlightUrl\([^;]+\);?\s*$|(?:window\.UI\.highlightSnippet\s*\?\s*)?window\.UI\.highlightSnippet\([^)]+\)(?:\s*:\s*window\.UI\.escapeHtml\([^)]+\))?;?\s*$)/.test(h)
);
if (badInner.length) fail(`Unsafe innerHTML:\n${badInner.join('\n')}`);
const secretHits = grepFiles(
  [...binUi, ...walk(path.join(ROOT, 'docs')), path.join(ROOT, 'plugin.yaml')],
  /gh[po]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|sk_live_[A-Za-z0-9]{16,}|^-----BEGIN [A-Z ]*PRIVATE KEY-----$/
);
if (secretHits.length) fail(`Hardcoded secret:\n${secretHits.join('\n')}`);

if (!process.exitCode) console.log('Static & SAST checks passed');
