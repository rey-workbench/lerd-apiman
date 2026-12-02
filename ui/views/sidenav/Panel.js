window.UI.Sidenav = function Sidenav(props) {
  const { el, Button, Input, Icon, ConfirmDialog, renderSidenavHistory, renderSidenavTree } = window.UI;
  const {
    collections = [], history = [], sideTab = 'collections', filter = '',
    onSideTabChange, onFilterChange, onNewCollection, onClearHistory
  } = props;
  const q = filter.trim().toLowerCase();

  const header = el('div', { class: 'apiman-sidenav-head' },
    el('div', { class: 'apiman-segmented apiman-grow' },
      el('button', { type: 'button', class: `apiman-seg-btn${sideTab === 'collections' ? ' is-active' : ''}`, onClick: () => onSideTabChange('collections') }, `Collections (${collections.length})`),
      el('button', { type: 'button', class: `apiman-seg-btn${sideTab === 'history' ? ' is-active' : ''}`, onClick: () => onSideTabChange('history') }, `History (${history.length})`)
    )
  );

  const searchBar = el('div', { class: 'apiman-sidenav-search' },
    el('div', { class: 'apiman-search-box apiman-grow' },
      Icon('search', 13),
      Input({
        value: filter,
        placeholder: sideTab === 'collections' ? 'Filter tree (Ctrl+K)' : 'Filter history...',
        className: 'apiman-search-input',
        onInput: (e) => onFilterChange(e.target.value)
      }),
      filter ? Button({ icon: 'close', variant: 'ghost', size: 'xs', title: 'Clear filter', onClick: () => onFilterChange('') }) : null
    ),
    sideTab === 'collections'
      ? Button({ icon: 'plus', size: 'sm', title: 'New Collection', onClick: onNewCollection })
      : (history.length ? Button({
          icon: 'trash', variant: 'ghost', size: 'sm', title: 'Clear History',
          onClick: () => ConfirmDialog({ title: 'Clear Request History', message: 'Remove all recorded history entries?', confirmLabel: 'Clear History', onConfirm: onClearHistory })
        }) : null)
  );

  const body = el('div', { class: 'apiman-sidenav-body apiman-scroll-area' });
  if (sideTab === 'history') renderSidenavHistory({ body, history, activeHistoryId: props.activeHistoryId, q, onSelectHistory: props.onSelectHistory, onSaveHistory: props.onSaveHistory });
  else renderSidenavTree({ ...props, body, q });

  return el('aside', { class: 'apiman-sidenav' }, header, searchBar, body);
};
