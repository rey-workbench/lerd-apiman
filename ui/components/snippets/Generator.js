(() => {
  window.UI = window.UI || {};

  const { interpolate } = window.UI;

  function resolveUrl(req, vars) {
    const raw = interpolate(req.url || 'https://example.test', vars);
    let url = raw;
    try {
      const parsed = new URL(raw);
      const existing = new Map();
      for (const [k, v] of parsed.searchParams.entries()) {
        const key = `${k}\0${v}`;
        existing.set(key, (existing.get(key) || 0) + 1);
      }
      for (const p of req.params || []) {
        if (p.enabled === false || !p.key) continue;
        const k = interpolate(p.key, vars);
        const v = interpolate(p.value, vars);
        const key = `${k}\0${v}`;
        const c = existing.get(key) || 0;
        if (c > 0) existing.set(key, c - 1);
        else parsed.searchParams.append(k, v);
      }
      if (req.auth && req.auth.type === 'apikey' && req.auth.in === 'query' && req.auth.key) {
        parsed.searchParams.set(interpolate(req.auth.key, vars), interpolate(req.auth.value, vars));
      }
      return parsed.toString();
    } catch {
      const extras = [];
      for (const p of req.params || []) {
        if (p.enabled !== false && p.key) extras.push(`${encodeURIComponent(interpolate(p.key, vars))}=${encodeURIComponent(interpolate(p.value, vars))}`);
      }
      if (req.auth && req.auth.type === 'apikey' && req.auth.in === 'query' && req.auth.key) {
        extras.push(`${encodeURIComponent(interpolate(req.auth.key, vars))}=${encodeURIComponent(interpolate(req.auth.value, vars))}`);
      }
      if (extras.length) url += (url.includes('?') ? '&' : '?') + extras.join('&');
      return url;
    }
  }

  function resolveHeadersAndBody(req, vars) {
    const headers = {};
    for (const [k, v] of Object.entries(req.headers || {})) if (k) headers[interpolate(k, vars)] = interpolate(v, vars);
    const auth = req.auth || { type: 'none' };
    const hasAuth = Object.keys(headers).some((k) => k.toLowerCase() === 'authorization');
    const hasCt = Object.keys(headers).some((k) => k.toLowerCase() === 'content-type');
    if ((auth.type === 'bearer' || auth.type === 'oauth2') && auth.token && !hasAuth) headers.Authorization = `${auth.prefix || 'Bearer'} ${interpolate(auth.token, vars)}`;
    else if (auth.type === 'basic' && (auth.username || auth.password) && !hasAuth) {
      const creds = `${interpolate(auth.username, vars)}:${interpolate(auth.password, vars)}`;
      const b64 = typeof TextEncoder === 'function'
        ? btoa(String.fromCharCode(...new TextEncoder().encode(creds)))
        : btoa(unescape(encodeURIComponent(creds)));
      headers.Authorization = `Basic ${b64}`;
    }
    else if (auth.type === 'apikey' && auth.in !== 'query' && auth.key) headers[interpolate(auth.key, vars)] = interpolate(auth.value, vars);

    const method = req.protocol === 'graphql' ? 'POST' : (req.method || 'GET');
    let body = '';
    if (req.protocol === 'graphql') {
      let gqlVars = {};
      try { const raw = interpolate(req.variables || '', vars).trim(); if (raw) gqlVars = JSON.parse(raw); } catch { /* ignore */ }
      if (!hasCt) headers['Content-Type'] = 'application/json';
      body = JSON.stringify({ query: interpolate(req.query || '', vars), variables: gqlVars });
    } else if (!['GET', 'HEAD'].includes(method)) {
      if (req.bodyMode === 'form') {
        const rows = (req.form || []).filter((f) => f.enabled !== false && f.key);
        if (rows.length) {
          if (!hasCt) headers['Content-Type'] = 'application/x-www-form-urlencoded';
          body = new URLSearchParams(rows.map((f) => [interpolate(f.key, vars), interpolate(f.value, vars)])).toString();
        }
      } else if (req.bodyMode !== 'none' && req.body) {
        if (!hasCt && req.contentType) headers['Content-Type'] = req.contentType;
        body = interpolate(req.body, vars);
      }
    }
    return { method, headers, body };
  }

  const shQuote = (v) => `'${String(v).replace(/'/g, "'\\''")}'`;
  const phpQuote = (v) => `'${String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

  window.UI.generateSnippet = function generateSnippet(lang, req, vars = {}) {
    const url = resolveUrl(req, vars);
    const { method, headers, body } = resolveHeadersAndBody(req, vars);

    if (lang === 'curl') {
      const parts = [`curl -X ${shQuote(method)} ${shQuote(url)}`];
      if (req.options && req.options.insecure) parts.push('-k');
      for (const [k, v] of Object.entries(headers)) parts.push(`-H ${shQuote(`${k}: ${v}`)}`);
      if (body) parts.push(`--data-raw ${shQuote(body)}`);
      return parts.join(' \\\n  ');
    }
    if (lang === 'fetch') {
      const init = { method, ...(Object.keys(headers).length ? { headers } : {}), ...(body ? { body } : {}) };
      return `const response = await fetch(${JSON.stringify(url)}, ${JSON.stringify(init, null, 2)});\nconst data = await response.json();`;
    }
    if (window.UI.SnippetTargets && window.UI.SnippetTargets[lang]) {
      return window.UI.SnippetTargets[lang]({ url, method, headers, body });
    }

    let chain = 'Http';
    const hdrEntries = Object.entries(headers);
    if (hdrEntries.length) chain += `::withHeaders([\n${hdrEntries.map(([k, v]) => `    ${phpQuote(k)} => ${phpQuote(v)}`).join(',\n')}\n])`;
    if (req.options && req.options.insecure) chain += '->withoutVerifying()';
    const m = method.toLowerCase();
    const join = chain === 'Http' ? '::' : '->';
    if (body && req.bodyMode === 'form') {
      const rows = (req.form || []).filter((f) => f.enabled !== false && f.key);
      chain += `${join}asForm()->${m}(${phpQuote(url)}, [\n${rows.map((f) => `    ${phpQuote(interpolate(f.key, vars))} => ${phpQuote(interpolate(f.value, vars))}`).join(',\n')}\n])`;
    } else if (body) {
      let parsed = null;
      try { parsed = JSON.parse(body); } catch { /* raw */ }
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const phpVal = (v) => (typeof v === 'number' || typeof v === 'boolean' ? String(v) : v === null ? 'null' : phpQuote(typeof v === 'string' ? v : JSON.stringify(v)));
        chain += `${join}${m}(${phpQuote(url)}, [\n${Object.entries(parsed).map(([k, v]) => `    ${phpQuote(k)} => ${phpVal(v)}`).join(',\n')}\n])`;
      } else {
        chain += `${join}withBody(${phpQuote(body)}, ${phpQuote(headers['Content-Type'] || 'application/json')})->${m}(${phpQuote(url)})`;
      }
    } else {
      chain += `${join}${m}(${phpQuote(url)})`;
    }
    return `use Illuminate\\Support\\Facades\\Http;\n\n$response = ${chain};\n$data = $response->json();`;
  };
})();
