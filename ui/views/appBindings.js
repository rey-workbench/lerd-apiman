window.UI.buildAppBindings = function buildAppBindings({ root, ctx, model, colCtrl, reqCtrl, winCtrl, persistPrefs, render }) {
  const UI = window.UI;
  const { state, DEFAULT_PREFS, getActiveTab, getEnvVars } = model;

  return {
    navbarProps(win, activeTab) {
      return {
        site: ctx.site, environments: state.environments, activeEnvId: state.activeEnvId, prefs: state.prefs,
        onSelectEnv: (id) => colCtrl.envAction({ action: 'activate', id }),
        onOpenEnvModal: () => UI.EnvModal({
          environments: state.environments, activeEnvId: state.activeEnvId,
          onSaveEnv: (env) => colCtrl.envAction({ action: 'upsert', env }),
          onDeleteEnv: (id) => colCtrl.envAction({ action: 'delete', id }),
          onActivateEnv: (id) => colCtrl.envAction({ action: 'activate', id })
        }),
        onToggleSidebar: () => { persistPrefs({ sidebarOpen: !state.prefs.sidebarOpen }); render(); },
        onToggleLayout: () => { state.maximizedPane = ''; persistPrefs({ layout: state.prefs.layout === 'horizontal' ? 'vertical' : 'horizontal' }); render(); },
        onOpenWindowSettings: () => UI.WindowSettingsModal({
          prefs: state.prefs,
          onUpdate: (patch) => {
            Object.assign(state.prefs, patch);
            winCtrl.applyWindowVars(win);
            if ('layout' in patch || 'sidebarOpen' in patch || 'sidebarSide' in patch || 'density' in patch || 'wordWrap' in patch) render();
            persistPrefs(patch);
          },
          onReset: () => { state.maximizedPane = ''; persistPrefs({ ...DEFAULT_PREFS }); render(); }
        }),
        onNew: () => reqCtrl.openBlankTab(activeTab.colId, activeTab.folderId),
        onImport: () => UI.ImportModal({ onSubmit: colCtrl.importCollection }),
        onGithub: () => UI.GithubModal({ collections: state.collections, activeColId: activeTab.colId, onSubmit: colCtrl.syncGithub }),
        onExport: () => UI.ExportModal({ collections: state.collections, activeColId: activeTab.colId, activeReq: activeTab.req, onFetchExport: colCtrl.fetchExport })
      };
    },
    sidenavProps(activeTab) {
      return {
        collections: state.collections, history: state.history, sideTab: state.sideTab, filter: state.filter,
        collapsedNodes: state.collapsedNodes, activeColId: activeTab.colId, activeReqId: activeTab.req.id,
        onSideTabChange: (t) => { state.sideTab = t; render(); },
        onFilterChange: (f) => { state.filter = f; render(); const inp = root.querySelector('.apiman-search-input'); if (inp) { inp.focus(); try { inp.setSelectionRange(f.length, f.length); } catch {} } },
        onToggleCollapse: (id) => { state.collapsedNodes.has(id) ? state.collapsedNodes.delete(id) : state.collapsedNodes.add(id); render(); },
        onNewCollection: () => UI.CollectionModal({ onSubmit: colCtrl.createCollection }),
        onRenameCollection: (col) => UI.CollectionModal({ initialName: col.name, isRename: true, onSubmit: (n) => colCtrl.renameCollection(col.id, n) }),
        onDeleteCollection: colCtrl.deleteCollection,
        onNewFolder: (colId, parentId) => UI.CollectionModal({ title: 'New Subfolder', fieldLabel: 'Folder Name', placeholder: 'e.g. V1 / Auth', onSubmit: (n) => colCtrl.createFolder(colId, parentId, n) }),
        onRenameFolder: (colId, fld) => UI.CollectionModal({ title: 'Rename Folder', fieldLabel: 'Folder Name', initialName: fld.name, isRename: true, onSubmit: (n) => colCtrl.renameFolder(colId, fld.id, n) }),
        onDeleteFolder: colCtrl.deleteFolder,
        onNewRequestInFolder: (colId, folderId) => { state.collapsedNodes.delete(folderId || colId); reqCtrl.openBlankTab(colId, folderId); },
        onSelectRequest: (colId, folderId, picked) => reqCtrl.openRequestInTab(colId, folderId, picked),
        onDuplicateRequest: colCtrl.duplicateRequest,
        onDeleteRequest: colCtrl.deleteRequest,
        onSelectHistory: (h) => reqCtrl.openRequestInTab(activeTab.colId, activeTab.folderId, h.request || { protocol: h.protocol, method: h.method, url: h.url, name: h.url }),
        onClearHistory: colCtrl.clearHistory
      };
    },
    workspaceProps(activeTab, activeCol, breadcrumb) {
      return {
        req: activeTab.req, colName: activeCol ? activeCol.name : '', breadcrumb, tab: activeTab.reqTab, res: activeTab.res,
        vars: getEnvVars(), busy: activeTab.busy, wordWrap: state.prefs.wordWrap, maximizedPane: state.maximizedPane,
        onChange: (patch, rerender) => { Object.assign(activeTab.req, patch); activeTab.dirty = true; if (rerender) render(); else { const t = root.querySelector('.apiman-tab.is-active .apiman-tab-title'); if (t && patch.name !== undefined) t.textContent = patch.name || 'Untitled'; } },
        onTabChange: (t) => { activeTab.reqTab = t; render(); },
        onSend: reqCtrl.sendActive,
        onSave: () => reqCtrl.saveActive(),
        onSaveAs: () => UI.SaveAsModal({ collections: state.collections, activeColId: activeTab.colId, activeFolderId: activeTab.folderId, requestName: activeTab.req.name, onSubmit: reqCtrl.saveActive }),
        onToggleMaximizeRequest: () => { state.maximizedPane = state.maximizedPane === 'request' ? '' : 'request'; render(); },
        onToggleMaximizeResponse: () => { state.maximizedPane = state.maximizedPane === 'response' ? '' : 'response'; render(); },
        onToggleWrap: () => { persistPrefs({ wordWrap: !state.prefs.wordWrap }); render(); },
        onSampleRequest: reqCtrl.loadSample
      };
    }
  };
};
