(() => {
  window.UI = window.UI || {};

  window.UI.CollectionController = function CollectionController({ api, ctx, model, reqCtrl, render }) {
    const { state, DEFAULT_PREFS, getActiveTab } = model;
    const { countNodeRequests, firstInTree } = window.UI.TreeModel;

    async function refresh() {
      try {
        const data = await api(ctx.site ? `list?site=${encodeURIComponent(ctx.site)}` : 'list');
        state.collections = data.collections || [];
        state.environments = data.environments || [];
        state.activeEnvId = data.activeEnvId || '';
        state.history = data.history || [];
        if (data.prefs) state.prefs = { ...DEFAULT_PREFS, ...data.prefs };
        const activeTab = getActiveTab();
        if (activeTab && !activeTab.colId && state.collections[0]) activeTab.colId = state.collections[0].id;
      } catch (err) {
        state.notice = { tone: 'bad', message: err.message };
      }
      render();
    }

    return {
      refresh,
      createCollection: async (name) => {
        const saved = await api('save', 'POST', { mode: 'collection', name });
        state.notice = { tone: 'ok', message: `Created "${saved.collection.name}"` };
        await refresh();
      },
      renameCollection: async (colId, name) => {
        await api('save', 'POST', { mode: 'collection', collectionId: colId, name });
        await refresh();
      },
      deleteCollection: async (colId) => {
        await api('delete', 'POST', { collectionId: colId });
        for (const t of state.tabs) if (t.colId === colId) { t.colId = ''; t.folderId = ''; }
        await refresh();
      },
      createFolder: async (colId, parentFolderId, name) => {
        await api('save', 'POST', { mode: 'folder', collectionId: colId, parentFolderId, name });
        state.collapsedNodes.delete(parentFolderId || colId);
        await refresh();
      },
      renameFolder: async (colId, folderId, name) => {
        await api('save', 'POST', { mode: 'folder', collectionId: colId, folderId, name });
        await refresh();
      },
      deleteFolder: async (colId, folderId) => {
        await api('delete', 'POST', { collectionId: colId, folderId });
        for (const t of state.tabs) if (t.folderId === folderId) t.folderId = '';
        await refresh();
      },
      duplicateRequest: async (colId, reqId) => {
        const dup = await api('save', 'POST', { mode: 'duplicate', collectionId: colId, requestId: reqId });
        await refresh();
        if (dup.request) reqCtrl.openRequestInTab(colId, dup.folderId || '', dup.request);
      },
      deleteRequest: async (colId, reqId) => {
        await api('delete', 'POST', { collectionId: colId, requestId: reqId });
        await refresh();
      },
      clearHistory: async () => {
        await api('delete', 'POST', { target: 'history' });
        state.history = [];
        render();
      },
      importCollection: async (payload) => {
        const col = await api('import', 'POST', payload);
        state.notice = { tone: 'ok', message: `Imported "${col.name}" (${countNodeRequests(col)} requests)` };
        await refresh();
        const first = firstInTree(col);
        if (first) reqCtrl.openRequestInTab(col.id, first.folderId, first.req);
      },
      syncGithub: async (payload) => {
        const res = await api('github', 'POST', payload);
        if (payload.action === 'pull' && res.id) {
          state.notice = { tone: 'ok', message: `Pulled "${res.name}" from GitHub` };
          await refresh();
          const first = firstInTree(res);
          if (first) reqCtrl.openRequestInTab(res.id, first.folderId, first.req);
        } else {
          state.notice = { tone: 'ok', message: res.url ? `Pushed to GitHub: ${res.url}` : 'Pushed to GitHub' };
          render();
        }
      },
      fetchExport: ({ collectionId, requestId, format }) => (
        api(`export?collectionId=${encodeURIComponent(collectionId)}&requestId=${encodeURIComponent(requestId || '')}&format=${encodeURIComponent(format)}`)
      ),
      envAction: async (body) => {
        const res = await api('env', 'POST', body);
        state.environments = res.environments || [];
        state.activeEnvId = res.activeEnvId || '';
        render();
        return res;
      }
    };
  };
})();
