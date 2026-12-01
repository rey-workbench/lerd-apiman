'use strict';

const { execFileSync } = require('node:child_process');
const { normalizeCollection, firstRequestInTree } = require('../models/tree');
const { parseBru } = require('./bruParser');
const { toBru } = require('./bruSerializer');
const { parsePostman } = require('./postmanImport');
const { toPostman } = require('./postmanExport');

async function fetchPostmanSource(rawUrl, { name, site = '' } = {}) {
  const u = new URL(rawUrl);
  if (!['http:', 'https:'].includes(u.protocol)) throw new Error('Invalid URL protocol');
  let fetchUrl = rawUrl;
  const docMatch = u.hostname === 'documenter.getpostman.com' && u.pathname.match(/\/view\/(\d+)\/([^/?#]+)/);
  if (docMatch) {
    fetchUrl = `https://documenter.gw.postman.com/api/collections/${docMatch[2]}/${docMatch[1]}?segregateAuth=true&versionTag=latest`;
  }
  const res = await fetch(fetchUrl, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Postman fetch failed: HTTP ${res.status}`);
  return parsePostman(await res.json(), { name, site, source: rawUrl });
}

function resolveGitHubToken(explicitToken) {
  if (explicitToken) return explicitToken.trim();
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN.trim();
  try {
    return execFileSync('gh', ['auth', 'token'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

async function ghFetch(apiPath, { method = 'GET', token, body } = {}) {
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'lerd-apiman-plugin' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(`https://api.github.com${apiPath}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`GitHub API ${res.status}: ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : {};
}

async function githubSync({ action, repo, branch = 'main', filePath = 'apiman.json', token, collection, site = '' }) {
  if (!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(String(repo || ''))) throw new Error('repo must be owner/name');
  const cleanPath = String(filePath || 'apiman.json').replace(/^\/+/, '');
  if (!cleanPath || cleanPath.split('/').includes('..')) throw new Error('Invalid filePath');
  const resolvedToken = resolveGitHubToken(token);
  const apiPath = `/repos/${repo}/contents/${cleanPath.split('/').filter(Boolean).map(encodeURIComponent).join('/')}`;

  if (action === 'pull') {
    const meta = await ghFetch(`${apiPath}?ref=${encodeURIComponent(branch)}`, { token: resolvedToken });
    const raw = Buffer.from(meta.content || '', 'base64').toString('utf8');
    if (cleanPath.endsWith('.bru')) {
      return normalizeCollection({
        name: `${repo} (${cleanPath})`,
        site,
        source: `github:${repo}`,
        github: { repo, path: cleanPath, branch },
        requests: [parseBru(raw, cleanPath)]
      });
    }
    const parsed = parsePostman(raw, { site, source: `github:${repo}` });
    parsed.github = { repo, path: cleanPath, branch };
    return parsed;
  }

  if (action === 'push') {
    if (!resolvedToken) throw new Error('GitHub token required for push (set token or login with gh auth)');
    if (!collection) throw new Error('collection is required for push');
    let sha;
    try {
      sha = (await ghFetch(`${apiPath}?ref=${encodeURIComponent(branch)}`, { token: resolvedToken })).sha;
    } catch { /* new file */ }

    const contentStr = cleanPath.endsWith('.bru')
      ? toBru(firstRequestInTree(collection) || {})
      : JSON.stringify(toPostman(collection), null, 2);

    const result = await ghFetch(apiPath, {
      method: 'PUT',
      token: resolvedToken,
      body: {
        message: `chore(apiman): sync ${collection.name || cleanPath}`,
        content: Buffer.from(contentStr, 'utf8').toString('base64'),
        branch,
        ...(sha ? { sha } : {})
      }
    });
    return { ok: true, commit: result.commit && result.commit.sha, url: result.content && result.content.html_url };
  }

  throw new Error(`Unknown github action: ${action}`);
}

module.exports = { fetchPostmanSource, githubSync };
