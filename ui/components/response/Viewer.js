(() => {
  window.UI.ResponseViewer = function ResponseViewer({
    res, prevRes = null, req, vars = {}, busy = false, wordWrap = true, maximized = false, onToggleWrap, onToggleMaximize, onSampleRequest, onSaveExample, onDeleteExample, onLoadExample
  }) {
    const { el, Pill, Alert, Button, CodeSnippets, copyText, downloadFile, formatBytes, renderResponseTabBody, ResponseExtras } = window.UI;
    let activeTab = 'body';
    let bodyMode = 'pretty';
    let search = '';
    let jpQuery = '';
    let copied = false;
    const card = el('div', { class: 'lerd-card flush apiman-pane apiman-response-pane' });

    const render = () => {
      card.innerHTML = '';
      if (busy) card.appendChild(el('div', { class: 'apiman-progress', role: 'progressbar', 'aria-label': 'Sending request' }));

      const headerEntries = res && res.headers ? Object.entries(res.headers) : [];
      const cookies = res && Array.isArray(res.cookies) ? res.cookies : [];
      const hasError = Boolean(res && res.error !== undefined && res.error !== null);
      const hasBody = Boolean(res && !hasError);
      const tone = !res || hasError ? 'bad' : (res.status >= 200 && res.status < 300 ? 'ok' : res.status >= 400 ? 'bad' : 'warn');

      card.appendChild(el('div', { class: 'apiman-pane-head' },
        el('div', { class: 'apiman-row apiman-nowrap' },
          el('span', { class: 'lerd-label apiman-no-margin' }, 'Response'),
          hasBody ? Pill({ text: `${res.status} ${res.statusText || ''}`.trim(), tone, mono: true }) : null,
          hasBody ? el('span', { class: 'lerd-muted lerd-mono apiman-meta-stat' }, `${res.durationMs} ms · ${formatBytes(res.size)}${res.timings && res.timings.ttfbMs ? ` (TTFB ${res.timings.ttfbMs}ms)` : ''}`) : null
        ),
        el('div', { class: 'apiman-row apiman-nowrap' },
          hasBody ? Button({ icon: 'wrap', variant: 'ghost', size: 'xs', active: wordWrap, title: 'Toggle word wrap', onClick: onToggleWrap }) : null,
          hasBody ? Button({
            icon: copied ? 'check' : 'copy',
            label: copied ? 'Copied' : 'Copy',
            variant: 'ghost',
            size: 'xs',
            onClick: async () => { if (await copyText(res.body || '')) { copied = true; render(); setTimeout(() => { copied = false; render(); }, 1400); } }
          }) : null,
          hasBody && onSaveExample ? Button({ icon: 'save', label: 'Save Example', variant: 'ghost', size: 'xs', title: 'Save response as example (also used by mock server)', onClick: onSaveExample }) : null,
          hasBody ? Button({ icon: 'download', variant: 'ghost', size: 'xs', title: 'Download response body', onClick: () => downloadFile(`response.${res.isJson ? 'json' : 'txt'}`, res.body || '', res.isJson ? 'application/json' : 'text/plain') }) : null,
          hasBody && window.lerd && typeof window.lerd.view === 'function' ? Button({ icon: 'external', variant: 'ghost', size: 'xs', title: 'Open in Lerd viewer', onClick: () => lerd.view({ path: res.isJson ? 'response.json' : 'response.txt', content: res.body || '', label: `${res.status} Response` }) }) : null,
          onToggleMaximize ? Button({ icon: maximized ? 'restore' : 'maximize', variant: 'ghost', size: 'xs', active: maximized, title: maximized ? 'Restore split view (Esc)' : 'Maximize response pane', onClick: onToggleMaximize }) : null
        )
      ));

      if (busy && !res) {
        card.appendChild(el('div', { class: 'apiman-skeleton-wrap' }, ['w-40', 'w-85', 'w-70', 'w-90'].map((w) => el('div', { class: `apiman-skeleton ${w}` }))));
        return;
      }
      if (hasError) {
        card.appendChild(el('div', { class: 'apiman-pane-body' }, Alert({ message: res.error || 'Request failed', tone: 'bad', title: 'REQUEST FAILED' })));
        return;
      }

      const examples = (req && Array.isArray(req.examples)) ? req.examples : [];
      card.appendChild(el('div', { class: 'apiman-subbar' },
        el('div', { class: 'lerd-tabs apiman-tabs-compact' },
          ['body', 'headers', 'cookies', 'examples', 'security', 'diff', 'code'].map((t) => el('button', {
            type: 'button',
            'aria-selected': activeTab === t ? 'true' : 'false',
            onClick: () => { activeTab = t; render(); }
          }, t === 'body' ? 'Body' : t === 'headers' ? `Headers (${headerEntries.length})` : t === 'cookies' ? `Cookies (${cookies.length})` : t === 'examples' ? `Examples (${examples.length})` : t === 'security' ? 'Security' : t === 'diff' ? 'Diff' : 'Code'))
        )
      ));

      if (activeTab === 'examples') {
        card.appendChild(el('div', { class: 'apiman-pane-body apiman-scroll-area' }, ResponseExtras.renderSavedExamples({ examples, onLoad: onLoadExample, onDelete: onDeleteExample })));
        return;
      }
      if (activeTab === 'code') {
        card.appendChild(el('div', { class: 'apiman-pane-body apiman-scroll-area' }, CodeSnippets({ req, vars })));
        return;
      }
      if (!res) {
        card.appendChild(el('div', { class: 'lerd-empty apiman-empty-state' },
          el('strong', {}, 'Ready to send'),
          el('p', {}, 'Press Ctrl+Enter (or Cmd+Enter) to execute the active request, or view generated code in the Code tab.'),
          onSampleRequest ? el('div', { class: 'apiman-empty-actions' }, Button({ icon: 'zap', label: 'Load Sample Request', size: 'sm', onClick: onSampleRequest })) : null
        ));
        return;
      }

      renderResponseTabBody({
        card, res, prevRes, activeTab, bodyMode, search, jpQuery, wordWrap,
        onBodyMode: (m) => { bodyMode = m; render(); },
        onJpQuery: (q, pos) => {
          jpQuery = q;
          render();
          const inp = card.querySelector('.apiman-jp-input');
          if (inp) { inp.focus(); try { inp.setSelectionRange(pos, pos); } catch { /* ignore */ } }
        },
        onSearch: (val, pos) => {
          search = val;
          render();
          const inp = card.querySelector('.apiman-search-inline input');
          if (inp) { inp.focus(); try { inp.setSelectionRange(pos, pos); } catch { /* ignore */ } }
        }
      });
    };

    render();
    return card;
  };
})();
