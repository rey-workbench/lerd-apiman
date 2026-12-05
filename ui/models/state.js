(() => {
  window.UI = window.UI || {};

  const DEFAULT_PREFS = {
    layout: 'vertical',
    sidebarOpen: true,
    sidebarSide: 'left',
    sidebarWidth: 280,
    splitRatio: 48,
    windowHeight: 0,
    density: 'comfortable',
    fontSize: 13,
    wordWrap: true
  };

  function makeHelpers(ctx) {
    const defaultUrl = ctx.domain ? `https://${ctx.domain}/api` : 'https://httpbin.org/get';
    let tabCounter = 1;

    const blankReq = (overrides = {}) => ({
      id: '',
      name: 'New Request',
      protocol: 'http',
      method: 'GET',
      url: defaultUrl,
      params: [],
      headers: {},
      headersDisabled: {},
      auth: { type: 'none', token: '', username: '', password: '', key: '', value: '', in: 'header' },
      bodyMode: 'none',
      contentType: 'application/json',
      body: '',
      form: [],
      query: '',
      variables: '',
      options: { timeoutMs: 30000, followRedirects: true, insecure: true },
      ...overrides
    });

    const cloneReq = (r) => (typeof structuredClone === 'function' ? structuredClone(blankReq(r)) : JSON.parse(JSON.stringify(blankReq(r))));
    const makeTab = (req, colId = '', folderId = '', res = null) => ({
      tabId: `tab_${tabCounter++}`,
      colId,
      folderId,
      req: cloneReq(req),
      res,
      prevRes: null,
      reqTab: 'body',
      dirty: false,
      busy: false
    });

    const initialTab = makeTab(blankReq(), '', '');
    const state = {
      collections: [],
      environments: [],
      activeEnvId: '',
      history: [],
      prefs: { ...DEFAULT_PREFS },
      tabs: [initialTab],
      activeTabId: initialTab.tabId,
      sideTab: 'collections',
      filter: '',
      collapsedNodes: new Set(),
      maximizedPane: '',
      notice: null
    };

    const getActiveTab = () => state.tabs.find((t) => t.tabId === state.activeTabId) || state.tabs[0];

    const getEnvVars = () => {
      const vars = {};
      if (ctx.site) vars.site = ctx.site;
      if (ctx.domain) {
        vars.domain = ctx.domain;
        vars.base_url = `https://${ctx.domain}`;
      }
      const env = state.environments.find((e) => e.id === state.activeEnvId);
      if (env) {
        for (const v of env.variables || []) {
          if (v.enabled !== false && v.key) vars[v.key] = v.value;
        }
      }
      return vars;
    };

    return { DEFAULT_PREFS, blankReq, cloneReq, makeTab, state, getActiveTab, getEnvVars };
  }

  window.UI.StateModel = { DEFAULT_PREFS, create: makeHelpers };
})();
