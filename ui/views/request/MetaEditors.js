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

  function renderMetaTab({ req, tab, onChange }) {
    const { el, Input, KvEditor, renderAuthEditor, RequestExtraEditors } = window.UI;
    if (tab === 'params' && req.protocol === 'http') {
      const currentRows = (req.params && req.params.length) ? req.params : parseUrlQueryParams(req.url);
      return el('div', { class: 'apiman-stack' },
        el('div', { class: 'lerd-muted' }, 'Query params sync with URL; Path params replace :key / {key}.'),
        KvEditor({
          rows: currentRows, keyPlaceholder: 'Param', valuePlaceholder: 'Value', addLabel: 'Add Param',
          onChange: (nextParams) => {
            const nextUrl = mergeParamsIntoUrl(req.url, nextParams);
            onChange({ params: nextParams, url: nextUrl });
            const urlInp = document.querySelector('.apiman-url-input');
            if (urlInp) {
              urlInp.value = nextUrl;
              urlInp.dispatchEvent(new Event('input', { bubbles: true }));
            }
          }
        }),
        el('div', { class: 'lerd-label' }, 'Path Parameters (:id / {id})'),
        KvEditor({ rows: req.pathParams || [], keyPlaceholder: 'id', valuePlaceholder: '42', addLabel: 'Add Path Param', onChange: (pathParams) => onChange({ pathParams }) })
      );
    }
    if (tab === 'auth') return renderAuthEditor(req, onChange);
    if (tab === 'tests') return RequestExtraEditors.renderAssertionsEditor(req, onChange);
    if (tab === 'headers') {
      return KvEditor({
        headers: req.headers, headersDisabled: req.headersDisabled,
        keyPlaceholder: 'Header', valuePlaceholder: 'Value', addLabel: 'Add Header', suggestions: HEADER_SUGGESTIONS,
        onChange: (headers, headersDisabled) => onChange({ headers, headersDisabled })
      });
    }
    const opts = req.options || { timeoutMs: 30000, followRedirects: true, insecure: true, useCookies: true };
    const upd = (patch, rerender = false) => onChange({ options: { ...opts, ...patch } }, rerender);
    const { Textarea, FileDropZone, decodeBase64Text } = window.UI;
    const pemField = (label, key, ph) => el('div', { class: 'apiman-field' },
      el('label', { class: 'lerd-label' }, label),
      FileDropZone({
        compact: true,
        fileName: opts[`${key}Name`] || '',
        onPick: ({ name, base64 }) => upd({ [key]: decodeBase64Text(base64), [`${key}Name`]: name }, true),
        onClear: () => upd({ [key]: '', [`${key}Name`]: '' }, true)
      }),
      Textarea({ value: opts[key] || '', className: 'apiman-pem-area', placeholder: ph, onInput: (e) => upd({ [key]: e.target.value, [`${key}Name`]: '' }) })
    );
    return el('div', { class: 'apiman-stack' },
      el('div', { class: 'apiman-split' },
        el('div', { class: 'apiman-field' }, el('label', { class: 'lerd-label' }, 'Request Timeout (ms)'), Input({ type: 'number', value: String(opts.timeoutMs || 30000), mono: true, onInput: (e) => upd({ timeoutMs: Number(e.target.value) || 30000 }) })),
        el('div', { class: 'apiman-stack-sm' },
          el('label', { class: 'apiman-check-row' }, el('input', { type: 'checkbox', checked: opts.followRedirects !== false, onChange: (e) => upd({ followRedirects: e.target.checked }) }), el('span', {}, 'Follow HTTP redirects (301/302/307/308)')),
          el('label', { class: 'apiman-check-row' }, el('input', { type: 'checkbox', checked: opts.insecure !== false, onChange: (e) => upd({ insecure: e.target.checked }) }), el('span', {}, 'Skip TLS verification (local *.test certs)')),
          el('label', { class: 'apiman-check-row' }, el('input', { type: 'checkbox', checked: opts.useCookies !== false, onChange: (e) => upd({ useCookies: e.target.checked }) }), el('span', {}, 'Use Cookie Jar (auto-store & send per domain)'))
        )
      ),
      el('div', { class: 'apiman-split' },
        pemField('mTLS Client Cert (.pem)', 'certPath', 'Paste -----BEGIN CERTIFICATE-----, /path/to/cert.pem, https://..., or {{$vault.tls#cert}}'),
        pemField('mTLS Private Key (.key)', 'keyPath', 'Paste -----BEGIN PRIVATE KEY-----, /path/to/client.key, https://..., or {{$vault.tls#key}}')
      ),
      el('div', { class: 'apiman-shortcuts-box lerd-muted lerd-mono' }, 'Vault & Secrets (define in local Environments, reference as {{var}}): {{$env.VAR}} · {{$file./path}} · {{$vault.path#field}} · {{$op.vault/item/field}} · {{$aws_sm.id#field}}')
    );
  }

  window.UI.RequestMetaEditors = { parseUrlQueryParams, renderMetaTab };
})();
