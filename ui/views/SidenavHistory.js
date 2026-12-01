(() => {
  function timeAgo(iso) {
    if (!iso) return '';
    const sec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
    if (sec < 60) return `${sec}s`;
    const min = Math.floor(sec / 60);
    if (min < 60) return `${min}m`;
    const hr = Math.floor(min / 60);
    return hr < 24 ? `${hr}h` : `${Math.floor(hr / 24)}d`;
  }

  window.UI.renderSidenavHistory = function renderSidenavHistory({ body, history, q, onSelectHistory }) {
    const { el, Pill, methodTone } = window.UI;
    const filtered = q
      ? history.filter((h) => `${h.method} ${h.url} ${h.status}`.toLowerCase().includes(q))
      : history;

    if (!filtered.length) {
      body.appendChild(el('div', { class: 'lerd-empty' },
        el('strong', {}, history.length ? 'No matches' : 'No history yet'),
        history.length ? 'Try another search filter.' : 'Executed requests appear here for 1-click replay.'
      ));
      return;
    }

    for (const h of filtered) {
      const stTone = h.status >= 200 && h.status < 300 ? 'ok' : h.status >= 400 ? 'bad' : 'warn';
      const badge = h.protocol === 'http' ? h.method : h.protocol.toUpperCase();
      body.appendChild(el('div', { class: 'apiman-hist-item', title: h.url, onClick: () => onSelectHistory(h) },
        el('div', { class: 'apiman-row apiman-nowrap' },
          Pill({ text: badge, tone: methodTone(badge), mono: true }),
          Pill({ text: h.status ? String(h.status) : 'ERR', tone: stTone, mono: true }),
          el('span', { class: 'lerd-muted lerd-mono apiman-grow' }, `${h.durationMs}ms`),
          el('span', { class: 'lerd-muted lerd-mono' }, timeAgo(h.timestamp))
        ),
        el('div', { class: 'lerd-mono apiman-truncate apiman-hist-url' }, h.url)
      ));
    }
  };
})();
