(() => {
  window.UI = window.UI || {};

  window.UI.renderResponseTabBody = function renderResponseTabBody({ card, res, prevRes, activeTab, bodyMode, search, jpQuery = '', wordWrap, onBodyMode, onSearch, onJpQuery }) {
    const { el, Pill, Input, copyText, JsonHighlight, ResponseExtras, evalJsonPath } = window.UI;
    if (activeTab === 'security') {
      const items = ResponseExtras.auditSecurity(res);
      card.appendChild(el('div', { class: 'apiman-pane-body apiman-stack-sm' }, items.map((i) => Pill({ text: i.msg, tone: i.level === 'ok' ? 'ok' : 'warn' }))));
      return;
    }
    if (activeTab === 'diff') {
      const pre = el('pre', { class: 'lerd-mono apiman-pre apiman-res-body' }, ResponseExtras.computeLineDiff(prevRes ? prevRes.body : '', res.body || ''));
      card.appendChild(el('div', { class: 'apiman-scroll-area apiman-res-scroll' }, pre));
      return;
    }

    if (activeTab === 'headers') {
      const entries = Object.entries(res.headers || {});
      if (!entries.length) { card.appendChild(el('div', { class: 'lerd-empty' }, 'No response headers returned.')); return; }
      card.appendChild(el('div', { class: 'apiman-scroll-area' },
        el('table', {},
          el('thead', {}, el('tr', {}, el('th', {}, 'Header'), el('th', {}, 'Value'))),
          el('tbody', {}, entries.map(([k, v]) => el('tr', { class: 'clickable', title: 'Click to copy value', onClick: () => copyText(v) },
            el('td', { class: 'lerd-mono apiman-td-key' }, k),
            el('td', { class: 'lerd-mono apiman-td-val' }, v)
          )))
        )
      ));
      return;
    }

    if (activeTab === 'cookies') {
      const cookies = Array.isArray(res.cookies) ? res.cookies : [];
      if (!cookies.length) { card.appendChild(el('div', { class: 'lerd-empty' }, 'No Set-Cookie headers in this response.')); return; }
      card.appendChild(el('div', { class: 'apiman-scroll-area' },
        el('table', {},
          el('thead', {}, el('tr', {}, el('th', {}, 'Name'), el('th', {}, 'Value'), el('th', {}, 'Attributes'))),
          el('tbody', {}, cookies.map((c) => el('tr', { class: 'clickable', title: 'Click to copy cookie value', onClick: () => copyText(c.value) },
            el('td', { class: 'lerd-mono apiman-td-key' }, c.name),
            el('td', { class: 'lerd-mono apiman-td-val' }, c.value),
            el('td', { class: 'lerd-muted lerd-mono' }, c.attrs || '—')
          )))
        )
      ));
      return;
    }

    const ct = String(res.contentType || '').toLowerCase();
    const imgMime = ct.split(';')[0].trim();
    if (res.isBinary && res.base64Body && /^image\/(png|jpeg|jpg|gif|webp|avif|bmp|x-icon)$/.test(imgMime)) {
      card.appendChild(el('div', { class: 'apiman-scroll-area apiman-res-scroll' },
        el('img', { src: `data:${imgMime};base64,${res.base64Body}`, alt: 'Response image', style: { maxWidth: '100%', borderRadius: '6px' } })
      ));
      return;
    }
    if (res.isBinary && res.base64Body && ct.includes('pdf')) {
      card.appendChild(el('embed', { src: `data:application/pdf;base64,${res.base64Body}`, type: 'application/pdf', style: { width: '100%', height: '100%', minHeight: '360px' } }));
      return;
    }

    const isHtml = ct.includes('text/html');
    const rawText = (res.isJson && jpQuery && jpQuery.trim()) ? (evalJsonPath(res.body, jpQuery.trim()) || '(no JSONPath match)') : (res.body || '');
    const pre = el('pre', { class: `lerd-mono apiman-pre apiman-res-body${wordWrap ? '' : ' apiman-nowrap'}` });
    let hits = 0;
    if (!rawText) pre.textContent = '(empty body)';
    else if (bodyMode === 'pretty' && res.isJson) hits = JsonHighlight.renderJsonTokens(pre, rawText, search);
    else hits = JsonHighlight.renderHighlightedText(pre, rawText, search);

    const assertions = Array.isArray(res.assertions) ? res.assertions : [];
    const assertBar = assertions.length ? el('div', { class: 'apiman-row' }, assertions.map((a) => Pill({ text: `${a.ok ? 'PASS' : 'FAIL'}: ${a.label}`, tone: a.ok ? 'ok' : 'bad', mono: true }))) : null;
    card.appendChild(el('div', { class: 'apiman-body-tools' },
      (res.isJson || isHtml) ? el('div', { class: 'apiman-segmented' },
        el('button', { type: 'button', class: `apiman-seg-btn${bodyMode === 'pretty' ? ' is-active' : ''}`, onClick: () => onBodyMode('pretty') }, isHtml ? 'Preview' : 'Pretty'),
        el('button', { type: 'button', class: `apiman-seg-btn${bodyMode === 'raw' ? ' is-active' : ''}`, onClick: () => onBodyMode('raw') }, 'Raw')
      ) : Pill({ text: (res.contentType || 'text').split(';')[0], mono: true }),
      res.truncated ? Pill({ text: 'Truncated >1MB', tone: 'warn', mono: true }) : null,
      res.isJson ? Input({ value: jpQuery, className: 'apiman-jp-input', placeholder: 'JSONPath ($.data[0])', mono: true, onInput: (e) => onJpQuery && onJpQuery(e.target.value, e.target.selectionStart) }) : null,
      el('div', { class: 'apiman-search-inline apiman-grow' },
        Input({
          value: search,
          placeholder: 'Find in response...',
          mono: true,
          grow: true,
          onInput: (e) => onSearch(e.target.value, e.target.selectionStart)
        }),
        search ? el('span', { class: 'lerd-muted lerd-mono apiman-match-count' }, `${hits} match${hits === 1 ? '' : 'es'}`) : null
      )
    ));
    if (assertBar) card.appendChild(el('div', { class: 'apiman-pane-section' }, assertBar));
    if (isHtml && bodyMode === 'pretty') {
      const csp = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:;">`;
      card.appendChild(el('iframe', { sandbox: '', referrerpolicy: 'no-referrer', srcdoc: csp + (res.body || ''), style: { width: '100%', flex: '1 1 auto', border: '0', background: '#fff' } }));
    } else {
      card.appendChild(el('div', { class: 'apiman-scroll-area apiman-res-scroll' }, pre));
    }
  };
})();
