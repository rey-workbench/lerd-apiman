window.UI.renderSidenavTree = function renderSidenavTree({
  body, collections, q, collapsedNodes, activeColId, activeReqId,
  onToggleCollapse, onRenameCollection, onDeleteCollection,
  onNewFolder, onRenameFolder, onDeleteFolder, onNewRequestInFolder,
  onSelectRequest, onDuplicateRequest, onDeleteRequest
}) {
  const { el, Button, Pill, Icon, ConfirmDialog, methodTone, TreeModel } = window.UI;
  if (!collections.length) {
    body.appendChild(el('div', { class: 'lerd-empty' }, el('strong', {}, 'No collections yet'), 'Create a collection, import Postman / .bru / cURL, or save any request.'));
    return;
  }

  const renderReq = (colId, folderId, r, depth) => {
    const badge = r.protocol === 'http' ? r.method : (r.protocol === 'graphql' ? 'GQL' : r.protocol.toUpperCase());
    return el('div', {
      class: `apiman-nav-item${r.id === activeReqId ? ' is-active' : ''}`,
      style: { '--depth': depth },
      onClick: () => onSelectRequest(colId, folderId, r)
    },
      Pill({ text: badge, tone: methodTone(badge), mono: true }),
      el('span', { class: 'apiman-grow apiman-truncate' }, r.name || r.url || 'Untitled'),
      el('div', { class: 'apiman-row-actions', onClick: (e) => e.stopPropagation() },
        Button({ icon: 'duplicate', variant: 'ghost', size: 'xs', title: 'Duplicate request', onClick: () => onDuplicateRequest(colId, r.id) }),
        Button({ icon: 'trash', variant: 'ghost', size: 'xs', title: 'Delete request', onClick: () => ConfirmDialog({ title: 'Delete Request', message: `Remove "${r.name || r.url}"?`, confirmLabel: 'Delete', onConfirm: () => onDeleteRequest(colId, r.id) }) })
      )
    );
  };

  const renderFolder = (col, folder, depth) => {
    const isCollapsed = !q && collapsedNodes.has(folder.id);
    const total = TreeModel.countNodeRequests(folder);
    const head = el('div', { class: 'apiman-tree-folder', style: { '--depth': depth }, onClick: () => onToggleCollapse(folder.id) },
      Icon(isCollapsed ? 'chevronRight' : 'chevronDown', 13),
      Icon(isCollapsed ? 'folder' : 'folderOpen', 13),
      el('span', { class: 'apiman-grow apiman-truncate' }, folder.name),
      Pill({ text: String(total) }),
      el('div', { class: 'apiman-row-actions', onClick: (e) => e.stopPropagation() },
        Button({ icon: 'plus', variant: 'ghost', size: 'xs', title: 'New request in folder', onClick: () => onNewRequestInFolder(col.id, folder.id) }),
        Button({ icon: 'folderPlus', variant: 'ghost', size: 'xs', title: 'New subfolder', onClick: () => onNewFolder(col.id, folder.id) }),
        Button({ icon: 'edit', variant: 'ghost', size: 'xs', title: 'Rename folder', onClick: () => onRenameFolder(col.id, folder) }),
        Button({ icon: 'trash', variant: 'ghost', size: 'xs', title: 'Delete folder', onClick: () => ConfirmDialog({ title: 'Delete Folder', message: `Delete "${folder.name}" and ${total} nested request(s)?`, confirmLabel: 'Delete', onConfirm: () => onDeleteFolder(col.id, folder.id) }) })
      )
    );
    const node = el('div', { class: 'apiman-col-group' }, head);
    if (!isCollapsed) {
      const subF = folder.folders || [];
      const subR = folder.requests || [];
      node.appendChild(!subF.length && !subR.length
        ? el('div', { class: 'apiman-col-empty lerd-muted', style: { '--depth': depth + 1 } }, 'Empty folder')
        : el('div', { class: 'apiman-tree-branch', style: { '--depth': depth } }, ...subF.map((sf) => renderFolder(col, sf, depth + 1)), ...subR.map((r) => renderReq(col.id, folder.id, r, depth + 1))));
    }
    return node;
  };

  let rendered = 0;
  for (const c of collections) {
    const filtered = TreeModel.filterNode(c, q);
    if (!filtered.match) continue;
    rendered++;
    const isCollapsed = !q && collapsedNodes.has(c.id);
    const total = TreeModel.countNodeRequests(c);
    const head = el('div', { class: `apiman-col-head${c.id === activeColId ? ' is-current' : ''}`, onClick: () => onToggleCollapse(c.id) },
      Icon(isCollapsed ? 'chevronRight' : 'chevronDown', 13),
      Icon(isCollapsed ? 'folder' : 'folderOpen', 14),
      el('span', { class: 'apiman-grow apiman-truncate' }, c.name),
      c.github ? el('span', { class: 'apiman-gh-dot', title: `GitHub: ${c.github.repo}` }, Icon('github', 11)) : null,
      Pill({ text: String(total), tone: c.id === activeColId ? 'accent' : '' }),
      el('div', { class: 'apiman-row-actions', onClick: (e) => e.stopPropagation() },
        Button({ icon: 'plus', variant: 'ghost', size: 'xs', title: 'Add request to collection', onClick: () => onNewRequestInFolder(c.id, '') }),
        Button({ icon: 'folderPlus', variant: 'ghost', size: 'xs', title: 'New subfolder', onClick: () => onNewFolder(c.id, '') }),
        Button({ icon: 'edit', variant: 'ghost', size: 'xs', title: 'Rename collection', onClick: () => onRenameCollection(c) }),
        Button({ icon: 'trash', variant: 'ghost', size: 'xs', title: 'Delete collection', onClick: () => ConfirmDialog({ title: 'Delete Collection', message: `Delete "${c.name}" and its ${total} request(s)?`, confirmLabel: 'Delete', onConfirm: () => onDeleteCollection(c.id) }) })
      )
    );
    const group = el('div', { class: 'apiman-col-group' }, head);
    if (!isCollapsed) {
      group.appendChild(!filtered.folders.length && !filtered.requests.length
        ? el('div', { class: 'apiman-col-empty lerd-muted', style: { '--depth': 1 } }, 'Empty collection')
        : el('div', { class: 'apiman-tree-branch', style: { '--depth': 0 } }, ...filtered.folders.map((f) => renderFolder(c, f, 1)), ...filtered.requests.map((r) => renderReq(c.id, '', r, 1))));
    }
    body.appendChild(group);
  }
  if (!rendered) body.appendChild(el('div', { class: 'lerd-empty' }, 'No requests match your filter.'));
};
