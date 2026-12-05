(() => {
  window.UI = window.UI || {};

  window.UI.RequestController = function RequestController({ api, ctx, model, refresh, render }) {
    const { state, blankReq, cloneReq, makeTab, getActiveTab } = model;

    function openRequestInTab(colId, folderId, reqObj, res = null) {
      const existing = reqObj.id ? state.tabs.find((t) => t.req.id === reqObj.id && t.colId === colId) : null;
      if (existing) {
        state.activeTabId = existing.tabId;
        existing.folderId = folderId || existing.folderId || '';
        if (res) existing.res = res;
        return render();
      }
      const cur = getActiveTab();
      if (cur && !cur.dirty && !cur.req.id && cur.req.name === 'New Request' && !cur.res) {
        Object.assign(cur, { colId, folderId: folderId || '', req: cloneReq(reqObj), res, dirty: false });
        return render();
      }
      const nt = makeTab(reqObj, colId, folderId || '', res);
      state.tabs.push(nt);
      state.activeTabId = nt.tabId;
      render();
    }

    function openBlankTab(colId = '', folderId = '') {
      const nt = makeTab(blankReq(), colId, folderId);
      state.tabs.push(nt);
      state.activeTabId = nt.tabId;
      render();
    }
    function closeTab(tabId) {
      if (state.tabs.length <= 1) return;
      const idx = state.tabs.findIndex((x) => x.tabId === tabId);
      if (idx === -1) return;
      state.tabs.splice(idx, 1);
      if (state.activeTabId === tabId) state.activeTabId = state.tabs[Math.max(0, idx - 1)].tabId;
      render();
    }
    const guideIssue = (issue) => {
      if (!issue) return;
      const tab = getActiveTab();
      if (issue.tab && tab && tab.reqTab !== issue.tab) { tab.reqTab = issue.tab; render(); }
      requestAnimationFrame(() => window.UI.Spotlight.show(issue));
    };

    async function sendActive() {
      const tab = getActiveTab();
      if (!tab || tab.busy) return;
      const issue = window.UI.validateRequest(tab.req);
      if (issue) return guideIssue(issue);
      tab.busy = true;
      state.notice = null;
      render();
      try {
        const res = await api('send', 'POST', { request: tab.req, collectionId: tab.colId, envId: state.activeEnvId, site: ctx.site, domain: ctx.domain });
        if (tab.res && !tab.res.error) tab.prevRes = tab.res;
        tab.res = res;
        if (res.historyEntry) state.history = [res.historyEntry, ...state.history].slice(0, 50);
        if (res.extracted && res.extracted.length) await refresh();
      } catch (err) {
        tab.res = { error: err.message || 'Request failed' };
      } finally {
        tab.busy = false;
        render();
        if (tab === getActiveTab() && tab.res && tab.res.error) guideIssue(window.UI.diagnoseError(tab.res.error));
      }
    }
    async function saveActive({ collectionId, collectionName, folderId, requestName, request, asNew = false, detachTab = false } = {}) {
      const tab = getActiveTab();
      if (!tab && !detachTab) return;
      const reqPayload = cloneReq(request || tab.req);
      if (asNew) reqPayload.id = '';
      if (requestName) reqPayload.name = requestName;
      try {
        const saved = await api('save', 'POST', {
          collectionId: collectionId !== undefined ? collectionId : (tab ? tab.colId : ''),
          folderId: folderId !== undefined ? folderId : (tab ? tab.folderId : ''),
          collectionName: collectionName || (ctx.site ? `${ctx.site} API` : 'Default'),
          request: reqPayload
        });
        if (!detachTab && tab) {
          tab.colId = saved.collection.id;
          tab.folderId = saved.folderId !== undefined ? saved.folderId : tab.folderId;
          tab.req = cloneReq(saved.request);
          tab.dirty = false;
        }
        state.notice = { tone: 'ok', message: `Saved "${saved.request.name}"` };
        await refresh();
      } catch (err) {
        state.notice = { tone: 'bad', message: err.message };
        render();
      }
    }

    function loadSample() {
      const tab = getActiveTab();
      Object.assign(tab.req, cloneReq({ name: 'JSONPlaceholder Demo', protocol: 'http', method: 'GET', url: 'https://jsonplaceholder.typicode.com/todos/1' }));
      tab.dirty = true;
      render();
      sendActive();
    }
    return { openRequestInTab, openBlankTab, closeTab, sendActive, saveActive, loadSample };
  };
})();
