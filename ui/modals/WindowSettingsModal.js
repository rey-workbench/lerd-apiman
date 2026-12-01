window.UI.WindowSettingsModal = function WindowSettingsModal({ prefs, onUpdate, onReset }) {
  const { el, Button, Dialog, StateModel } = window.UI;
  const local = { ...prefs };
  const wrap = el('div', { class: 'apiman-stack' });
  const apply = (patch) => { Object.assign(local, patch); onUpdate(patch); render(); };
  const seg = (items, cur, onPick) => el('div', { class: 'apiman-segmented' }, items.map(([v, l]) => el('button', {
    type: 'button', class: `apiman-seg-btn${cur === v ? ' is-active' : ''}`, onClick: () => onPick(v)
  }, l)));

  const render = () => {
    wrap.innerHTML = '';
    wrap.appendChild(el('div', { class: 'apiman-pref-grid' },
      el('div', { class: 'apiman-field' },
        el('label', { class: 'lerd-label' }, 'Pane Split Orientation'),
        seg([['horizontal', 'Side-by-Side'], ['vertical', 'Stacked']], local.layout, (v) => apply({ layout: v }))
      ),
      el('div', { class: 'apiman-field' },
        el('label', { class: 'lerd-label' }, 'Sidebar Dock & Visibility'),
        el('div', { class: 'apiman-row' },
          Button({ label: local.sidebarOpen ? 'Visible' : 'Hidden', active: local.sidebarOpen, size: 'sm', onClick: () => apply({ sidebarOpen: !local.sidebarOpen }) }),
          seg([['left', 'Left'], ['right', 'Right']], local.sidebarSide, (v) => apply({ sidebarSide: v }))
        )
      ),
      el('div', { class: 'apiman-field' },
        el('label', { class: 'lerd-label' }, `Window Height (${local.windowHeight ? `${local.windowHeight}px` : 'Auto'})`),
        el('div', { class: 'apiman-stack-sm' },
          el('div', { class: 'apiman-row' }, [0, 600, 760, 920].map((h) => Button({ label: h === 0 ? 'Auto' : `${h}px`, active: local.windowHeight === h, size: 'xs', onClick: () => apply({ windowHeight: h }) }))),
          el('input', {
            type: 'range', min: '420', max: '1300', step: '20', value: String(local.windowHeight || 720), class: 'apiman-range',
            onInput: (e) => {
              local.windowHeight = Number(e.target.value);
              onUpdate({ windowHeight: local.windowHeight });
              const lbl = wrap.querySelector('.apiman-h-val');
              if (lbl) lbl.textContent = `${local.windowHeight}px`;
            }
          }),
          el('span', { class: 'lerd-muted lerd-mono apiman-h-val' }, local.windowHeight ? `${local.windowHeight}px` : 'Auto fit to content')
        )
      ),
      el('div', { class: 'apiman-field' },
        el('label', { class: 'lerd-label' }, 'UI Density'),
        seg([['comfortable', 'Comfortable'], ['compact', 'Compact']], local.density, (v) => apply({ density: v }))
      ),
      el('div', { class: 'apiman-field' },
        el('label', { class: 'lerd-label' }, 'Code Font Size'),
        seg([[12, '12px'], [13, '13px'], [14, '14px'], [15, '15px']], local.fontSize, (v) => apply({ fontSize: v }))
      ),
      el('div', { class: 'apiman-field' },
        el('label', { class: 'lerd-label' }, 'Editor Word Wrap'),
        Button({ icon: 'wrap', label: local.wordWrap ? 'Wrap Enabled' : 'No Wrap', active: local.wordWrap, size: 'sm', onClick: () => apply({ wordWrap: !local.wordWrap }) })
      )
    ));

    wrap.appendChild(el('div', { class: 'apiman-shortcuts-box' },
      el('div', { class: 'lerd-label' }, 'Keyboard Shortcuts & Drag Handles'),
      el('div', { class: 'apiman-shortcuts-grid' },
        [['Ctrl+Enter', 'Send request'], ['Ctrl+S', 'Save request'], ['Ctrl+K', 'Filter sidebar'], ['Ctrl+B', 'Toggle sidebar'], ['Ctrl+\\', 'Flip split layout'], ['Esc', 'Restore maximized pane']]
          .map(([k, lbl]) => el('span', {}, el('kbd', { class: 'apiman-kbd' }, k), ` ${lbl}`))
      )
    ));
  };
  render();

  Dialog({
    title: 'Window & Layout Settings',
    subtitle: 'Changes apply immediately. Drag pane borders or bottom edge anytime (double-click to reset).',
    wide: true,
    content: wrap,
    actions: [{
      label: 'Reset Layout',
      icon: 'refresh',
      onClick: () => { onReset(); Object.assign(local, StateModel.DEFAULT_PREFS); render(); }
    }]
  });
};
