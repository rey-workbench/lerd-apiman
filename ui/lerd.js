// Plugin pages run sandboxed, so lerd.api reaches this plugin's own endpoints
// through the dashboard. lerd.context holds the site and the dashboard's language.
window.lerd = (() => {
  const params = new URLSearchParams(location.search);
  const pending = new Map();
  const edits = new Map();
  let next = 0;

  window.addEventListener('message', (e) => {
    const msg = e.data;
    if (e.source !== window.parent || !msg) return;
    const ed = edits.get(msg.id);
    if (ed && msg.type === 'lerd:edit:opened') return clearTimeout(ed.timer);
    if (ed && msg.type === 'lerd:edit:result') {
      edits.delete(msg.id);
      return ed.resolve(typeof msg.content === 'string' ? msg.content : null);
    }
    if (msg.type !== 'lerd:api:result') return;
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    msg.status < 400 ? p.resolve(msg.body) : p.reject(new Error(msg.body));
  });

  new ResizeObserver(() => {
    window.parent.postMessage({ type: 'lerd:resize', height: document.documentElement.scrollHeight }, '*');
  }).observe(document.documentElement);

  return {
    context: {
      site: params.get('site') || '',
      domain: params.get('domain') || '',
      branch: params.get('branch') || '',
      lang: params.get('lang') || 'en'
    },
    api(path, { method = 'GET', body } = {}) {
      const id = ++next;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        window.parent.postMessage({ type: 'lerd:api', id, method, path, body }, '*');
      });
    },
    diff({ path, original, modified, before, after }) {
      window.parent.postMessage({ type: 'lerd:diff', path, original, modified, before, after }, '*');
    },
    view({ path, content, label }) {
      window.parent.postMessage({ type: 'lerd:view', path, content, label }, '*');
    },
    edit({ path, content, label }) {
      const id = ++next;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          edits.delete(id);
          reject(new Error('this lerd has no editor for plugin pages'));
        }, 1500);
        edits.set(id, { resolve, timer });
        window.parent.postMessage({ type: 'lerd:edit', id, path, content, label }, '*');
      });
    }
  };
})();
