(() => {
  const HEADER_SUGGESTIONS = [
    'Accept', 'Authorization', 'Cache-Control', 'Content-Type', 'Cookie',
    'Origin', 'Referer', 'User-Agent', 'X-Api-Key', 'X-CSRF-TOKEN', 'X-Requested-With'
  ];

  const decodeSafe = (s) => { try { return decodeURIComponent(s.replace(/\+/g, ' ')); } catch { return s; } };

  function parseUrlQueryParams(url) {
    const qIdx = String(url || '').indexOf('?');
    if (qIdx === -1) return [];
    const qs = url.slice(qIdx + 1);
    if (!qs) return [];
    return qs.split('&').map((part) => {
      const eq = part.indexOf('=');
      return eq === -1
        ? { key: decodeSafe(part), value: '', enabled: true }
        : { key: decodeSafe(part.slice(0, eq)), value: decodeSafe(part.slice(eq + 1)), enabled: true };
    }).filter((r) => r.key);
  }

  function mergeParamsIntoUrl(url, params) {
    const base = String(url || '').split('?')[0];
    const enabled = (params || []).filter((p) => p.enabled !== false && p.key);
    if (!enabled.length) return base;
    return `${base}?${enabled.map((p) => `${encodeURIComponent(p.key)}=${encodeURIComponent(p.value || '')}`).join('&')}`;
  }

  function renderAuthEditor(req, onChange) {
    const { el, Input, Select } = window.UI;
    const auth = req.auth || { type: 'none', token: '', username: '', password: '', key: '', value: '', in: 'header' };
    const upd = (patch, rerender = false) => onChange({ auth: { ...auth, ...patch } }, rerender);
    const fields = [];
    if (auth.type === 'bearer') {
      fields.push(el('div', { class: 'apiman-field' }, el('label', { class: 'lerd-label' }, 'Bearer Token'), Input({ value: auth.token || '', placeholder: 'eyJ... or {{token}}', mono: true, onInput: (e) => upd({ token: e.target.value }) })));
    } else if (auth.type === 'basic') {
      fields.push(el('div', { class: 'apiman-split' },
        el('div', { class: 'apiman-field' }, el('label', { class: 'lerd-label' }, 'Username'), Input({ value: auth.username || '', mono: true, placeholder: 'username', onInput: (e) => upd({ username: e.target.value }) })),
        el('div', { class: 'apiman-field' }, el('label', { class: 'lerd-label' }, 'Password'), Input({ type: 'password', value: auth.password || '', mono: true, placeholder: 'password', onInput: (e) => upd({ password: e.target.value }) }))
      ));
    } else if (auth.type === 'apikey') {
      fields.push(el('div', { class: 'apiman-split' },
        el('div', { class: 'apiman-field' }, el('label', { class: 'lerd-label' }, 'Key'), Input({ value: auth.key || '', mono: true, placeholder: 'X-Api-Key', onInput: (e) => upd({ key: e.target.value }) })),
        el('div', { class: 'apiman-field' }, el('label', { class: 'lerd-label' }, 'Value'), Input({ value: auth.value || '', mono: true, placeholder: '{{api_key}}', onInput: (e) => upd({ value: e.target.value }) }))
      ));
      fields.push(el('div', { class: 'apiman-field' }, el('label', { class: 'lerd-label' }, 'Add To'), Select({ options: [{ value: 'header', label: 'Request Header' }, { value: 'query', label: 'Query Parameter' }], value: auth.in || 'header', onChange: (v) => upd({ in: v }) })));
    } else {
      fields.push(el('div', { class: 'lerd-muted' }, 'No authentication header or query key will be injected automatically.'));
    }

    return el('div', { class: 'apiman-stack' },
      el('div', { class: 'apiman-segmented' }, [['none', 'None'], ['bearer', 'Bearer'], ['basic', 'Basic'], ['apikey', 'API Key']].map(([v, l]) => el('button', {
        type: 'button', class: `apiman-seg-btn${auth.type === v ? ' is-active' : ''}`, onClick: () => upd({ type: v }, true)
      }, l))),
      ...fields
    );
  }

  function renderMetaTab({ req, tab, onChange }) {
    const { el, Input, KvEditor } = window.UI;
    if (tab === 'params' && req.protocol === 'http') {
      const currentRows = (req.params && req.params.length) ? req.params : parseUrlQueryParams(req.url);
      return el('div', { class: 'apiman-stack' },
        el('div', { class: 'lerd-muted' }, 'Enabled query parameters automatically sync with the URL.'),
        KvEditor({
          rows: currentRows, keyPlaceholder: 'Param', valuePlaceholder: 'Value', addLabel: 'Add Param',
          onChange: (nextParams) => {
            const nextUrl = mergeParamsIntoUrl(req.url, nextParams);
            onChange({ params: nextParams, url: nextUrl });
            const urlInp = document.querySelector('.apiman-url-input');
            if (urlInp) urlInp.value = nextUrl;
          }
        })
      );
    }
    if (tab === 'auth') return renderAuthEditor(req, onChange);
    if (tab === 'headers') {
      return KvEditor({
        headers: req.headers, headersDisabled: req.headersDisabled,
        keyPlaceholder: 'Header', valuePlaceholder: 'Value', addLabel: 'Add Header', suggestions: HEADER_SUGGESTIONS,
        onChange: (headers, headersDisabled) => onChange({ headers, headersDisabled })
      });
    }
    const opts = req.options || { timeoutMs: 30000, followRedirects: true, insecure: false };
    const upd = (patch) => onChange({ options: { ...opts, ...patch } });
    return el('div', { class: 'apiman-stack' },
      el('div', { class: 'apiman-field' }, el('label', { class: 'lerd-label' }, 'Request Timeout (ms)'), Input({ type: 'number', value: String(opts.timeoutMs || 30000), mono: true, onInput: (e) => upd({ timeoutMs: Number(e.target.value) || 30000 }) })),
      el('label', { class: 'apiman-check-row' }, el('input', { type: 'checkbox', checked: opts.followRedirects !== false, onChange: (e) => upd({ followRedirects: e.target.checked }) }), el('span', {}, 'Follow HTTP redirects (301, 302, 307, 308)')),
      el('label', { class: 'apiman-check-row' }, el('input', { type: 'checkbox', checked: Boolean(opts.insecure), onChange: (e) => upd({ insecure: e.target.checked }) }), el('span', {}, 'Skip TLS certificate verification (useful for local *.test self-signed certs)'))
    );
  }

  window.UI.RequestMetaEditors = { parseUrlQueryParams, renderMetaTab };
})();
