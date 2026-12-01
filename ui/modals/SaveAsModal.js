window.UI.SaveAsModal = function SaveAsModal({ collections, activeColId, activeFolderId = '', requestName, onSubmit }) {
  const { el, Select, Input, Dialog, TreeModel } = window.UI;
  let collectionId = activeColId || (collections[0] ? collections[0].id : '__new__');
  let folderId = activeFolderId || '';
  let newColName = '';
  let reqName = requestName || 'Untitled Request';
  const wrap = el('div', { class: 'apiman-stack' });

  const render = () => {
    wrap.innerHTML = '';
    wrap.appendChild(el('div', { class: 'apiman-field' },
      el('label', { class: 'lerd-label' }, 'Request Name'),
      Input({ value: reqName, placeholder: 'Request name', onInput: (e) => { reqName = e.target.value; } })
    ));
    const opts = [
      ...collections.map((c) => ({ value: c.id, label: c.name })),
      { value: '__new__', label: '+ Create New Collection...' }
    ];
    wrap.appendChild(el('div', { class: 'apiman-field' },
      el('label', { class: 'lerd-label' }, 'Destination Collection'),
      Select({ options: opts, value: collectionId, onChange: (v) => { collectionId = v; folderId = ''; render(); } })
    ));
    if (collectionId === '__new__') {
      wrap.appendChild(el('div', { class: 'apiman-field' },
        el('label', { class: 'lerd-label' }, 'New Collection Name'),
        Input({ value: newColName, placeholder: 'e.g. Billing API', onInput: (e) => { newColName = e.target.value; } })
      ));
    } else {
      const col = collections.find((c) => c.id === collectionId);
      const folderOpts = [{ value: '', label: '/ (Collection Root)' }, ...TreeModel.flattenFolderOptions(col)];
      wrap.appendChild(el('div', { class: 'apiman-field' },
        el('label', { class: 'lerd-label' }, 'Subfolder (Optional)'),
        Select({
          options: folderOpts,
          value: folderOpts.some((o) => o.value === folderId) ? folderId : '',
          onChange: (v) => { folderId = v; }
        })
      ));
    }
  };
  render();

  Dialog({
    title: 'Save Request As',
    content: wrap,
    actions: [{
      label: 'Save',
      icon: 'save',
      primary: true,
      onClick: async (dlg) => {
        await onSubmit({
          requestName: reqName.trim() || 'Untitled Request',
          collectionId: collectionId === '__new__' ? '' : collectionId,
          folderId: collectionId === '__new__' ? '' : folderId,
          collectionName: collectionId === '__new__' ? (newColName.trim() || 'New Collection') : undefined
        });
        dlg.close();
      }
    }]
  });
};
