(() => {
  window.UI = window.UI || {};
  let activeMenu = null;

  function closeMenu() {
    if (!activeMenu) return;
    activeMenu.cleanup();
    activeMenu.el.remove();
    activeMenu = null;
  }

  function openDropdownMenu(anchor, items, currentVal, onPick) {
    closeMenu();
    if (!items.length) return;
    const { el, Icon } = window.UI;
    const host = (anchor.closest && anchor.closest('dialog')) || document.body;
    const rect = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: 0, top: 0, bottom: 30, width: 180 };
    const menu = el('div', { class: 'apiman-menu', role: 'listbox' });

    for (const item of items) {
      const val = typeof item === 'string' ? item : item.value;
      const lbl = typeof item === 'string' ? item : item.label;
      const isSel = val === currentVal;
      menu.appendChild(el('button', {
        type: 'button', role: 'option', 'aria-selected': isSel ? 'true' : 'false',
        class: `apiman-menu-item${isSel ? ' is-selected' : ''}`,
        onMouseDown: (e) => { e.preventDefault(); closeMenu(); onPick(val, lbl); }
      }, el('span', { class: 'apiman-truncate apiman-grow' }, lbl), isSel ? Icon('check', 12) : null));
    }

    menu.style.minWidth = `${Math.max(120, Math.round(rect.width))}px`;
    menu.style.left = `${Math.max(8, Math.round(rect.left))}px`;
    const spaceBelow = (window.innerHeight || 800) - rect.bottom;
    if (spaceBelow < 220 && rect.top > 220) menu.style.bottom = `${Math.round((window.innerHeight || 800) - rect.top + 4)}px`;
    else menu.style.top = `${Math.round(rect.bottom + 4)}px`;
    host.appendChild(menu);

    const onDocDown = (e) => { if (!menu.contains(e.target) && e.target !== anchor && !anchor.contains(e.target)) closeMenu(); };
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); closeMenu(); } };
    document.addEventListener('mousedown', onDocDown, true);
    document.addEventListener('keydown', onKey, true);
    activeMenu = {
      el: menu, anchor,
      cleanup: () => {
        document.removeEventListener('mousedown', onDocDown, true);
        document.removeEventListener('keydown', onKey, true);
      }
    };
  }

  window.UI.openDropdownMenu = openDropdownMenu;
  window.UI.closeDropdownMenu = closeMenu;

  window.UI.Select = function Select({ options, value, className = '', title = '', ariaLabel = '', onChange }) {
    const { el, Icon } = window.UI;
    const norm = (options || []).map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
    let curVal = value;
    const labelOf = (v) => (norm.find((o) => o.value === v) || norm[0] || { label: '' }).label;
    const textSpan = el('span', { class: 'apiman-truncate apiman-grow' }, labelOf(curVal));

    const btn = el('button', {
      type: 'button',
      class: ['apiman-select', className].filter(Boolean).join(' '),
      title: title || undefined,
      'aria-label': ariaLabel || title || undefined,
      'aria-haspopup': 'listbox',
      onClick: (e) => {
        e.stopPropagation();
        if (activeMenu && activeMenu.anchor === btn) return closeMenu();
        openDropdownMenu(btn, norm, curVal, (val) => {
          curVal = val;
          textSpan.textContent = labelOf(val);
          onChange(val);
        });
      }
    }, textSpan, Icon('chevronDown', 12));

    Object.defineProperty(btn, 'value', {
      get: () => curVal,
      set: (v) => { curVal = v; textSpan.textContent = labelOf(v); }
    });
    return btn;
  };
})();
