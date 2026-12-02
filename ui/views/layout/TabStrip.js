window.UI.TabStrip = function TabStrip({ tabs, activeTabId, onSelect, onClose, onNew }) {
  const { el, Pill, Button, Icon, methodTone } = window.UI;
  return el('div', { class: 'apiman-tabstrip' },
    el('div', { class: 'apiman-tabs-list' },
      tabs.map((t) => {
        const badge = t.req.protocol === 'http' ? t.req.method : (t.req.protocol === 'graphql' ? 'GQL' : t.req.protocol.toUpperCase());
        return el('div', {
          class: `apiman-tab${t.tabId === activeTabId ? ' is-active' : ''}`,
          onClick: () => onSelect(t.tabId),
          onAuxclick: (e) => { if (e.button === 1) { e.preventDefault(); onClose(t.tabId); } }
        },
          Pill({ text: badge, tone: methodTone(badge), mono: true }),
          el('span', { class: 'apiman-truncate apiman-tab-title' }, t.req.name || 'Untitled'),
          t.dirty ? el('span', { class: 'apiman-dirty-dot', title: 'Unsaved changes' }) : null,
          tabs.length > 1 ? el('button', {
            type: 'button',
            class: 'apiman-tab-close',
            title: 'Close tab',
            onClick: (e) => { e.stopPropagation(); onClose(t.tabId); }
          }, Icon('close', 11)) : null
        );
      })
    ),
    Button({ icon: 'plus', variant: 'ghost', size: 'xs', title: 'New request tab', onClick: onNew })
  );
};
