(() => {
  window.UI = window.UI || {};

  window.UI.api = async function api(path, method = 'GET', body) {
    const raw = await lerd.api(path, {
      method,
      body: body ? JSON.stringify(body) : undefined
    });
    return raw ? JSON.parse(raw) : {};
  };
})();
