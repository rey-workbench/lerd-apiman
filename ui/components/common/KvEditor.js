window.UI.KvEditor = function KvEditor({
  headers,
  headersDisabled,
  rows: rawRows,
  keyPlaceholder = 'Key',
  valuePlaceholder = 'Value',
  addLabel = 'Add Row',
  suggestions = [],
  allowSecret = false,
  onChange
}) {
  const { el, Button, Input, openDropdownMenu } = window.UI;
  const mkRow = (key = '', value = '', enabled = true, secret = false) => ({ key, value, enabled, secret, reveal: false });
  const rows = Array.isArray(rawRows)
    ? rawRows.map((r) => mkRow(String(r.key || ''), String(r.value || ''), r.enabled !== false, Boolean(r.secret)))
    : [
        ...Object.entries(headers || {}).map(([k, v]) => mkRow(k, String(v ?? ''), true)),
        ...Object.entries(headersDisabled || {}).map(([k, v]) => mkRow(k, String(v ?? ''), false))
      ];
  if (!rows.length) rows.push(mkRow());
  const wrap = el('div', { class: 'apiman-kv-wrap' });

  const emit = () => {
    if (Array.isArray(rawRows)) {
      onChange(rows.filter((r) => r.key.trim() || r.value).map((r) => ({
        key: r.key.trim(), value: r.value, enabled: r.enabled, ...(allowSecret ? { secret: r.secret } : {})
      })));
    } else {
      const enabledObj = {};
      const disabledObj = {};
      for (const r of rows) {
        const k = r.key.trim();
        if (k) (r.enabled ? enabledObj : disabledObj)[k] = r.value;
      }
      onChange(enabledObj, disabledObj);
    }
  };

  const render = () => {
    wrap.innerHTML = '';
    rows.forEach((row, i) => {
      const showSug = (inp) => {
        if (!suggestions.length || !openDropdownMenu) return;
        const q = (row.key || '').trim().toLowerCase();
        const list = q ? suggestions.filter((s) => s.toLowerCase().includes(q)) : suggestions;
        openDropdownMenu(inp, list, row.key, (picked) => { row.key = picked; inp.value = picked; emit(); });
      };
      const keyInp = Input({
        placeholder: keyPlaceholder, value: row.key, mono: true,
        onInput: (e) => { row.key = e.target.value; emit(); showSug(keyInp); }
      });
      if (suggestions.length) {
        keyInp.addEventListener('focus', () => showSug(keyInp));
        keyInp.addEventListener('click', () => showSug(keyInp));
      }
      wrap.appendChild(el('div', { class: `apiman-kv-row${row.enabled ? '' : ' is-disabled'}${allowSecret ? ' has-secret' : ''}` },
        el('input', { type: 'checkbox', checked: row.enabled, title: row.enabled ? 'Disable row' : 'Enable row', onChange: (e) => { row.enabled = e.target.checked; emit(); render(); } }),
        keyInp,
        Input({ type: allowSecret && row.secret && !row.reveal ? 'password' : 'text', placeholder: valuePlaceholder, value: row.value, mono: true, onInput: (e) => { row.value = e.target.value; emit(); } }),
        allowSecret ? Button({ icon: row.secret ? 'lock' : 'eye', variant: 'ghost', size: 'xs', active: row.secret, title: row.secret ? 'Mark as plain' : 'Mark as secret', onClick: () => { row.secret = !row.secret; if (!row.secret) row.reveal = false; emit(); render(); } }) : null,
        allowSecret && row.secret ? Button({ icon: 'eye', variant: 'ghost', size: 'xs', active: row.reveal, title: row.reveal ? 'Hide value' : 'Reveal value', onClick: () => { row.reveal = !row.reveal; render(); } }) : null,
        Button({ icon: 'close', variant: 'ghost', size: 'xs', title: 'Remove row', onClick: () => { rows.splice(i, 1); if (!rows.length) rows.push(mkRow()); emit(); render(); } })
      ));
    });
    wrap.appendChild(el('div', { class: 'apiman-kv-foot' },
      Button({ icon: 'plus', label: addLabel.replace(/^\+\s*/, ''), size: 'xs', onClick: () => { rows.push(mkRow()); render(); } })
    ));
  };

  render();
  return wrap;
};
