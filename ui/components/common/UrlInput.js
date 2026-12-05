(() => {
  window.UI = window.UI || {};

  const esc = (s) => window.UI.escapeHtml(s);

  function highlightUrl(raw, vars = {}) {
    const str = String(raw || '');
    if (!str) return '';
    if (!str.includes('{') && !str.includes('?') && !str.includes('/:')) return esc(str);
    const qIdx = str.indexOf('?');
    const base = qIdx === -1 ? str : str.slice(0, qIdx);
    const query = qIdx === -1 ? '' : str.slice(qIdx);

    const renderPart = (text, isQuery) => {
      const re = /(\{\{[^}]+\}\})|(\{[a-zA-Z_][a-zA-Z0-9_]*\})|((?<=\/):[a-zA-Z_][a-zA-Z0-9_]*)/g;
      let out = '';
      let last = 0;
      let m;
      while ((m = re.exec(text)) !== null) {
        if (m.index > last) out += isQuery ? highlightQueryPlain(text.slice(last, m.index)) : esc(text.slice(last, m.index));
        const tok = m[0];
        if (m[1]) {
          const name = tok.slice(2, -2).trim();
          const cls = name.startsWith('$') ? 'is-dyn' : (Object.prototype.hasOwnProperty.call(vars, name) ? 'is-env' : 'is-miss');
          out += `<span class="apiman-var ${cls}">${esc(tok)}</span>`;
        } else {
          out += `<span class="apiman-var is-path">${esc(tok)}</span>`;
        }
        last = re.lastIndex;
      }
      if (last < text.length) out += isQuery ? highlightQueryPlain(text.slice(last)) : esc(text.slice(last));
      return out;
    };

    const highlightQueryPlain = (seg) => String(seg).replace(/([?&])([^=&?#]*)(=)?([^&?#]*)/g, (_, sep, k, eq, v) =>
      `<span class="apiman-var-sep">${esc(sep)}</span>` +
      (k ? `<span class="apiman-var is-query">${esc(k)}</span>` : '') +
      (eq ? `<span class="apiman-var-sep">${esc(eq)}</span>` : '') +
      (v ? esc(v) : '')
    );

    return renderPart(base, false) + (query ? renderPart(query, true) : '');
  }

  window.UI.highlightUrl = highlightUrl;

  window.UI.UrlInput = function UrlInput({ value = '', placeholder = '', vars = {}, spot = '', onInput, onKeyDown }) {
    const { el } = window.UI;
    const hl = el('div', { class: 'apiman-url-hl lerd-mono', 'aria-hidden': 'true' });
    hl.innerHTML = highlightUrl(value, vars);

    const sync = (inp) => {
      hl.innerHTML = highlightUrl(inp.value, vars);
      hl.scrollLeft = inp.scrollLeft;
    };

    const input = el('input', {
      type: 'text',
      class: 'apiman-url-input lerd-mono',
      placeholder,
      value,
      spellcheck: 'false',
      autocomplete: 'off',
      'data-spot': spot || undefined,
      'aria-label': 'Request URL',
      onInput: (e) => { sync(e.target); if (onInput) onInput(e); },
      onScroll: (e) => { hl.scrollLeft = e.target.scrollLeft; },
      onKeyUp: (e) => { hl.scrollLeft = e.target.scrollLeft; }
    });

    if (window.UI.attachVarSuggest) window.UI.attachVarSuggest(input, () => vars);
    if (onKeyDown) input.addEventListener('keydown', onKeyDown);

    return el('div', { class: 'apiman-url-wrap apiman-grow' }, hl, input);
  };
})();
