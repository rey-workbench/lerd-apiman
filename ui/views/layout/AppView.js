window.UI.AppView = async function AppView(root, { compact = false } = {}) {
  const UI = window.UI;
  if (compact) return UI.CompactCard(root);

  const ctx = lerd.context || {};
  const model = UI.StateModel.create(ctx);
  const { state, DEFAULT_PREFS, getActiveTab } = model;

  let prefsTimer = null;
  function persistPrefs(patch) {
    Object.assign(state.prefs, patch);
    clearTimeout(prefsTimer);
    prefsTimer = setTimeout(() => UI.api('prefs', 'POST', state.prefs).catch(() => {}), 220);
  }

  let colCtrl;
  const reqCtrl = UI.RequestController({ api: UI.api, ctx, model, refresh: () => colCtrl.refresh(), render });
  colCtrl = UI.CollectionController({ api: UI.api, ctx, model, reqCtrl, render });
  const winCtrl = UI.WindowController({
    root, state, persistPrefs, render, sendActive: reqCtrl.sendActive, saveActive: reqCtrl.saveActive
  });
  winCtrl.bindShortcuts();
  const bindings = UI.buildAppBindings({ root, ctx, model, colCtrl, reqCtrl, winCtrl, persistPrefs, render });

  function render() {
    root.innerHTML = '';
    const activeTab = getActiveTab();
    const activeCol = state.collections.find((c) => c.id === activeTab.colId);
    const folderParts = activeCol && activeTab.folderId ? UI.TreeModel.getFolderPath(activeCol, activeTab.folderId) : null;
    const breadcrumb = activeCol ? [activeCol.name, ...(folderParts || [])].join(' / ') : '';

    const win = UI.el('div', {
      class: [
        'apiman-window', `layout-${state.prefs.layout}`,
        state.prefs.sidebarOpen ? '' : 'sidebar-collapsed',
        state.prefs.sidebarSide === 'right' ? 'sidebar-right' : '',
        state.prefs.density === 'compact' ? 'density-compact' : '',
        state.maximizedPane === 'request' ? 'max-request' : '',
        state.maximizedPane === 'response' ? 'max-response' : ''
      ].filter(Boolean).join(' ')
    });
    winCtrl.applyWindowVars(win);
    win.appendChild(UI.Navbar(bindings.navbarProps(win, activeTab)));

    if (state.notice) {
      win.appendChild(UI.el('div', { class: 'apiman-notice-slot' }, UI.Alert({ ...state.notice, onClose: () => { state.notice = null; render(); } })));
    }

    const tabStrip = UI.TabStrip({
      tabs: state.tabs, activeTabId: activeTab.tabId,
      onSelect: (id) => { state.activeTabId = id; render(); },
      onClose: reqCtrl.closeTab,
      onNew: () => reqCtrl.openBlankTab(activeTab.colId, activeTab.folderId)
    });

    const sidenav = UI.Sidenav(bindings.sidenavProps(activeTab));
    const { requestPane, responsePane } = UI.RequestWorkspace(bindings.workspaceProps(activeTab, activeCol, breadcrumb));
    const sidebarSplitter = UI.el('div', { class: 'apiman-splitter apiman-splitter-sidebar', title: 'Drag to resize sidebar (double-click to reset)', onDblclick: () => { persistPrefs({ sidebarWidth: DEFAULT_PREFS.sidebarWidth }); winCtrl.applyWindowVars(win); } });
    const paneSplitter = UI.el('div', { class: 'apiman-splitter apiman-splitter-pane', title: 'Drag to resize panes (double-click to reset)', onDblclick: () => { persistPrefs({ splitRatio: DEFAULT_PREFS.splitRatio }); winCtrl.applyWindowVars(win); } });
    const panes = UI.el('div', { class: 'apiman-panes' }, requestPane, paneSplitter, responsePane);
    const mainArea = UI.el('main', { class: 'apiman-main' }, tabStrip, panes);
    win.appendChild(UI.el('div', { class: 'apiman-shell' }, ...(state.prefs.sidebarSide === 'right' ? [mainArea, sidebarSplitter, sidenav] : [sidenav, sidebarSplitter, mainArea])));

    const { footer, heightHandle } = UI.FooterBar({ prefs: state.prefs, onResetHeight: () => { persistPrefs({ windowHeight: 0 }); render(); } });
    win.appendChild(footer);
    winCtrl.bindResizers({ win, panes, footer, sidebarSplitter, paneSplitter, heightHandle });
    root.appendChild(win);
  }

  render();
  await colCtrl.refresh();
};
