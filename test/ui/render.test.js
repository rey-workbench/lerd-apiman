'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const UI_DIR = path.join(__dirname, '..', '..', 'ui');

function makeNode(tag) {
  return {
    tagName: String(tag || '').toUpperCase(),
    style: { props: {}, setProperty(k, v) { this.props[k] = v; }, removeProperty(k) { delete this.props[k]; } },
    classList: { set: new Set(), add(...c) { c.forEach((x) => this.set.add(x)); }, remove(...c) { c.forEach((x) => this.set.delete(x)); }, toggle() {} },
    children: [], attrs: {},
    setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; },
    addEventListener() {}, removeEventListener() {},
    appendChild(c) { this.children.push(c); return c; }, querySelector() { return null; },
    getBoundingClientRect() { return { width: 1000, height: 700 }; },
    showModal() {}, close() {}, remove() {},
    set innerHTML(_v) { this.children = []; }
  };
}

function loadPageContext(htmlName, listData) {
  const html = fs.readFileSync(path.join(UI_DIR, htmlName), 'utf8');
  const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]);
  const root = makeNode('div');
  const sandbox = {
    window: null,
    document: {
      documentElement: makeNode('html'), body: makeNode('body'),
      createElement: makeNode, createElementNS: (_ns, t) => makeNode(t),
      createTextNode: (t) => ({ textContent: String(t) }),
      getElementById: () => root, querySelector: () => null
    },
    location: { search: '' }, URLSearchParams, ResizeObserver: class { observe() {} },
    setTimeout, clearTimeout, console, JSON, Object, Array, String, Number, Boolean, Math, Set, Map, Promise, Error, Date, RegExp,
    encodeURIComponent, decodeURIComponent, btoa: (s) => Buffer.from(s).toString('base64')
  };
  sandbox.window = sandbox;
  sandbox.window.parent = { postMessage() {} };
  sandbox.window.addEventListener = () => {};
  const ctx = vm.createContext(sandbox);
  for (const s of scripts) vm.runInContext(fs.readFileSync(path.join(UI_DIR, s), 'utf8'), ctx, { filename: s });
  sandbox.window.lerd.api = async (p) => (p.startsWith('list') ? JSON.stringify(listData) : '{}');
  return { UI: sandbox.window.UI, root };
}

const SAMPLE_LIST = {
  collections: [{
    id: 'col_1', name: 'Demo', site: '', source: 'local',
    folders: [{ id: 'fld_1', name: 'Auth', folders: [], requests: [{ id: 'req_1', name: 'Login', protocol: 'http', method: 'POST', url: 'https://demo.test/login', params: [], headers: {}, bodyMode: 'json', body: '{}' }] }],
    requests: []
  }],
  environments: [{ id: 'env_1', name: 'Local', variables: [{ key: 'base_url', value: 'https://demo.test', enabled: true, secret: false }] }],
  activeEnvId: 'env_1',
  history: [{ id: 'h_1', method: 'GET', protocol: 'http', url: 'https://demo.test', status: 200, durationMs: 12 }],
  prefs: { layout: 'vertical', sidebarOpen: true, sidebarSide: 'left', sidebarWidth: 280, splitRatio: 48, windowHeight: 0, density: 'comfortable', fontSize: 13, wordWrap: true }
};

test('ui: AppView, site tab & all modals render without runtime errors', async () => {
  const { UI, root } = loadPageContext('index.html', SAMPLE_LIST);
  await UI.AppView(root);
  assert.ok(root.children.length > 0);
  assert.equal(root.children[0].style.props['--apiman-sidebar-w'], '280px');
  UI.ImportModal({ onSubmit: async () => {} });
  UI.GithubModal({ collections: SAMPLE_LIST.collections, activeColId: 'col_1', onSubmit: async () => {} });
  UI.CollectionModal({ onSubmit: async () => {} });
  UI.SaveAsModal({ collections: SAMPLE_LIST.collections, activeColId: 'col_1', activeFolderId: 'fld_1', requestName: 'Login', onSubmit: async () => {} });
  UI.ExportModal({ collections: SAMPLE_LIST.collections, activeColId: 'col_1', activeReq: SAMPLE_LIST.collections[0].folders[0].requests[0], onFetchExport: async () => ({ filename: 'a.json', content: '{}' }) });
  UI.EnvModal({ environments: SAMPLE_LIST.environments, activeEnvId: 'env_1', onSaveEnv: async () => SAMPLE_LIST, onDeleteEnv: async () => SAMPLE_LIST, onActivateEnv: async () => SAMPLE_LIST });
  UI.WindowSettingsModal({ prefs: SAMPLE_LIST.prefs, onUpdate: () => {}, onReset: () => {} });
  const siteCtx = loadPageContext('index.html', { ...SAMPLE_LIST, site: 'demo.test' });
  await siteCtx.UI.AppView(siteCtx.root);
  assert.ok(siteCtx.root.children.length > 0);
});

test('ui: CompactCard renders without runtime errors', async () => {
  const { UI, root } = loadPageContext('card.html', SAMPLE_LIST);
  await UI.CompactCard(root);
  assert.ok(root.children.length > 0);
});
