(() => {
  window.UI = window.UI || {};

  const BUILTINS = [
    { key: '$uuid', kind: 'dyn', hint: 'Random UUID v4' },
    { key: '$timestamp', kind: 'dyn', hint: 'Unix timestamp (sec)' },
    { key: '$isoTimestamp', kind: 'dyn', hint: 'ISO-8601 UTC timestamp' },
    { key: '$randomInt', kind: 'dyn', hint: 'Random integer' },
    { key: '$randomEmail', kind: 'dyn', hint: 'Random test email' },
    { key: '$randomString', kind: 'dyn', hint: 'Random hex string' },
    { key: '$env.API_KEY', kind: 'vault', hint: 'OS / Lerd env_provider var' },
    { key: '$file./path/secret', kind: 'vault', hint: 'Read local secret file' },
    { key: '$vault.secret/app#token', kind: 'vault', hint: 'HashiCorp Vault KV' },
    { key: '$op.Vault/Item/field', kind: 'vault', hint: '1Password CLI secret' },
    { key: '$aws_sm.secretId#key', kind: 'vault', hint: 'AWS Secrets Manager' }
  ];

  function buildItems(vars = {}, query = '') {
    const q = query.toLowerCase();
    const envItems = Object.entries(vars || {}).map(([key, val]) => ({ key, kind: 'env', hint: String(val || '').slice(0, 36) }));
    return [...envItems, ...BUILTINS].filter((it) => !q || it.key.toLowerCase().includes(q) || it.hint.toLowerCase().includes(q));
  }

  window.UI.attachVarSuggest = function attachVarSuggest(input, getVars) {
    const { el } = window.UI;
    let menu = null, items = [], activeIdx = 0, startPos = -1;
    const close = () => { if (menu) { menu.remove(); menu = null; } items = []; startPos = -1; };

    const pick = (item) => {
      if (!item) return;
      const val = input.value;
      const caret = input.selectionStart || 0;
      const after = val.slice(caret).startsWith('}}') ? val.slice(caret + 2) : val.slice(caret);
      const before = startPos >= 0 ? val.slice(0, startPos) : val.slice(0, caret);
      const inserted = `{{${item.key}}}`;
      input.value = `${before}${inserted}${after}`;
      const nextPos = before.length + inserted.length;
      input.focus();
      input.setSelectionRange(nextPos, nextPos);
      close();
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };

    const renderMenu = () => {
      if (!items.length) return close();
      if (!menu) {
        menu = el('div', { class: 'apiman-menu apiman-var-menu', role: 'listbox' });
        document.body.appendChild(menu);
      }
      menu.innerHTML = '';
      const r = input.getBoundingClientRect();
      menu.style.left = `${Math.max(8, Math.min(window.innerWidth - 320, r.left))}px`;
      menu.style.top = `${Math.min(window.innerHeight - 240, r.bottom + 4)}px`;
      menu.style.minWidth = `${Math.min(340, Math.max(260, r.width * 0.5))}px`;

      items.slice(0, 12).forEach((it, idx) => {
        const row = el('button', {
          type: 'button',
          class: `apiman-menu-item apiman-var-opt${idx === activeIdx ? ' is-selected' : ''}`,
          onMouseDown: (e) => { e.preventDefault(); pick(it); }
        },
          el('span', { class: `apiman-var-tag is-${it.kind}` }, it.kind.toUpperCase()),
          el('span', { class: 'lerd-mono apiman-var-key' }, `{{${it.key}}}`),
          el('span', { class: 'lerd-muted apiman-truncate apiman-var-hint' }, it.hint)
        );
        menu.appendChild(row);
      });
    };

    const update = (force = false) => {
      const caret = input.selectionStart || 0;
      const before = input.value.slice(0, caret);
      const m = before.match(/\{\{([^{}]*)$/);
      if (!m && !force) return close();
      startPos = m ? m.index : caret;
      items = buildItems(getVars(), m ? m[1] : '');
      activeIdx = 0;
      renderMenu();
    };

    input.addEventListener('input', () => update(false));
    input.addEventListener('blur', () => setTimeout(close, 120));
    input.addEventListener('keydown', (e) => {
      if (e.ctrlKey && e.code === 'Space') { e.preventDefault(); update(true); return; }
      if (!menu || !items.length) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); activeIdx = (activeIdx + 1) % Math.min(items.length, 12); renderMenu(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); const n = Math.min(items.length, 12); activeIdx = (activeIdx - 1 + n) % n; renderMenu(); }
      else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); e.stopImmediatePropagation(); pick(items[activeIdx]); }
      else if (e.key === 'Escape') { e.preventDefault(); close(); }
    });
  };
})();
