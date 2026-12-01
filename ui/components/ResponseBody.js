(() => {
  window.UI = window.UI || {};

  window.UI.renderResponseTabBody = function renderResponseTabBody({ card, res, activeTab, bodyMode, search, wordWrap, onBodyMode, onSearch }) {
    const { el, Pill, Input, copyText, JsonHighlight } = window.UI;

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

    const rawText = res.body || '';
    const pre = el('pre', { class: `lerd-mono apiman-pre apiman-res-body${wordWrap ? '' : ' apiman-nowrap'}` });
    let hits = 0;
    if (!rawText) pre.textContent = '(empty body)';
    else if (bodyMode === 'pretty' && res.isJson) hits = JsonHighlight.renderJsonTokens(pre, rawText, search);
    else hits = JsonHighlight.renderHighlightedText(pre, rawText, search);

    card.appendChild(el('div', { class: 'apiman-body-tools' },
      res.isJson ? el('div', { class: 'apiman-segmented' },
        el('button', { type: 'button', class: `apiman-seg-btn${bodyMode === 'pretty' ? ' is-active' : ''}`, onClick: () => onBodyMode('pretty') }, 'Pretty'),
        el('button', { type: 'button', class: `apiman-seg-btn${bodyMode === 'raw' ? ' is-active' : ''}`, onClick: () => onBodyMode('raw') }, 'Raw')
      ) : Pill({ text: (res.contentType || 'text').split(';')[0], mono: true }),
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
    card.appendChild(el('div', { class: 'apiman-scroll-area apiman-res-scroll' }, pre));
  };
})();
