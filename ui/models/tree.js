(() => {
  window.UI = window.UI || {};

  function countNodeRequests(node) {
    if (!node) return 0;
    return (node.requests ? node.requests.length : 0) + (node.folders || []).reduce((n, f) => n + countNodeRequests(f), 0);
  }

  function firstInTree(node, folderId = '') {
    if (!node) return null;
    if (node.requests && node.requests.length) return { req: node.requests[0], folderId };
    for (const f of node.folders || []) {
      const hit = firstInTree(f, f.id);
      if (hit) return hit;
    }
    return null;
  }

  function getFolderPath(node, folderId, trail = []) {
    if (!node || !folderId) return null;
    for (const f of node.folders || []) {
      const next = [...trail, f.name];
      if (f.id === folderId) return next;
      const hit = getFolderPath(f, folderId, next);
      if (hit) return hit;
    }
    return null;
  }

  function flattenFolderOptions(node, prefix = '') {
    const opts = [];
    for (const f of (node && node.folders) || []) {
      const label = prefix ? `${prefix} / ${f.name}` : f.name;
      opts.push({ value: f.id, label });
      opts.push(...flattenFolderOptions(f, label));
    }
    return opts;
  }

  function filterNode(node, q) {
    if (!q) return { match: true, folders: node.folders || [], requests: node.requests || [] };
    if ((node.name || '').toLowerCase().includes(q)) {
      return { match: true, folders: node.folders || [], requests: node.requests || [] };
    }
    const requests = (node.requests || []).filter((r) => `${r.name} ${r.url} ${r.method} ${r.protocol} ${JSON.stringify(r.headers || {})} ${r.body || ''} ${r.query || ''}`.toLowerCase().includes(q));
    const folders = [];
    for (const f of node.folders || []) {
      const sub = filterNode(f, q);
      if (sub.match) folders.push({ ...f, folders: sub.folders, requests: sub.requests });
    }
    return { match: requests.length > 0 || folders.length > 0, folders, requests };
  }

  window.UI.TreeModel = { countNodeRequests, firstInTree, getFolderPath, flattenFolderOptions, filterNode };
})();
