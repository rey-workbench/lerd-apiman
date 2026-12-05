'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const VAULT_RE = /\{\{\s*(\$(?:env|file|vault|op|aws_sm)\.[^{}]+?)\s*\}\}/g;
function isProcPath(p) {
  const resolved = path.resolve(String(p || ''));
  if (/^\/proc(\/|$)/i.test(resolved)) return true;
  try { return /^\/proc(\/|$)/i.test(fs.realpathSync(resolved)); } catch { return false; }
}

async function lookupVaultExpr(expr) {
  if (expr.startsWith('$env.')) {
    const key = expr.slice(5).trim();
    if (/^LERD_/i.test(key)) throw new Error('Access to LERD_* environment variables is forbidden');
    return process.env[key] ?? '';
  }
  if (expr.startsWith('$file.')) {
    const p = expr.slice(6).trim();
    if (isProcPath(p)) throw new Error('Reading /proc/* via $file is forbidden');
    if (!fs.existsSync(p)) throw new Error(`Secret file not found: ${p}`);
    return fs.readFileSync(p, 'utf8').trim();
  }
  if (expr.startsWith('$vault.')) {
    const addr = (process.env.VAULT_ADDR || '').replace(/\/+$/, '');
    const token = process.env.VAULT_TOKEN || '';
    if (!addr || !token) throw new Error('VAULT_ADDR and VAULT_TOKEN env vars are required for {{$vault.*}}');
    const [secretPath, field = 'value'] = expr.slice(7).split('#');
    const clean = secretPath.replace(/^\/+/, '');
    if (!clean || clean.split('/').includes('..')) throw new Error('Invalid Vault secret path');
    const res = await fetch(`${addr}/v1/${clean}`, { headers: { 'X-Vault-Token': token } });
    if (!res.ok) throw new Error(`Vault HTTP ${res.status} for ${clean}`);
    const json = await res.json();
    const bag = (json.data && json.data.data) || json.data || {};
    return bag[field] !== undefined ? String(bag[field]) : '';
  }
  if (expr.startsWith('$op.')) {
    return execFileSync('op', ['read', `op://${expr.slice(4)}`], { encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  }
  if (expr.startsWith('$aws_sm.')) {
    const [id, field] = expr.slice(8).split('#');
    if (!id || id.startsWith('-')) throw new Error('Invalid AWS secret id');
    const raw = execFileSync('aws', ['secretsmanager', 'get-secret-value', '--secret-id', id, '--query', 'SecretString', '--output', 'text'], { encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    if (!field) return raw;
    let parsed;
    try { parsed = JSON.parse(raw); } catch { throw new Error('AWS secret is not valid JSON for field lookup'); }
    return String(parsed[field] ?? '');
  }
  return null;
}

async function resolveStringVaults(str, cache) {
  if (typeof str !== 'string' || !str.includes('{{$')) return str;
  const matches = [...str.matchAll(VAULT_RE)];
  if (!matches.length) return str;
  let out = str;
  for (const m of matches) {
    const expr = m[1];
    if (!cache.has(expr)) cache.set(expr, await lookupVaultExpr(expr));
    const val = cache.get(expr);
    if (val !== null && val !== undefined) out = out.replace(m[0], () => val);
  }
  return out;
}

async function resolveVaultDeep(val, cache = new Map()) {
  if (typeof val === 'string') return resolveStringVaults(val, cache);
  if (Array.isArray(val)) return Promise.all(val.map((x) => resolveVaultDeep(x, cache)));
  if (val && typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) out[k] = await resolveVaultDeep(v, cache);
    return out;
  }
  return val;
}

async function resolvePemValue(val) {
  const s = String(val || '').trim();
  if (!s) return undefined;
  if (s.includes('-----BEGIN ')) return Buffer.from(s, 'utf8');
  if (/^https?:\/\//i.test(s)) {
    const res = await fetch(s);
    if (!res.ok) throw new Error(`PEM fetch failed: HTTP ${res.status}`);
    return Buffer.from(await res.text(), 'utf8');
  }
  if (isProcPath(s)) throw new Error('Reading /proc/* is forbidden');
  if (fs.existsSync(s)) return fs.readFileSync(s);
  return Buffer.from(s, 'utf8');
}

module.exports = { isProcPath, resolveVaultDeep, resolvePemValue };
