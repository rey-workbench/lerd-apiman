(() => {
  window.UI = window.UI || {};

  window.UI.api = async function api(path, method = 'GET', body) {
    const sep = path.includes('?') ? '&' : '?';
    const base = path.split('?')[0];
    const raw = await lerd.api(`${path}${sep}action=${base}`, {
      method,
      body: body ? JSON.stringify({ ...body, _action: base }) : undefined
    });
    return raw ? JSON.parse(raw) : {};
  };
})();
