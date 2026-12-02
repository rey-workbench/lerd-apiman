window.UI.ExportModal = function ExportModal({ collections, activeColId, activeReq, onFetchExport }) {
  const { el, Select, Dialog, TreeModel, downloadFile } = window.UI;
  if (!collections.length) {
    Dialog({ title: 'Export', content: el('p', {}, 'Save or import a collection first before exporting.') });
    return;
  }

  let collectionId = activeColId || collections[0].id;
  let format = 'postman';
  const wrap = el('div', { class: 'apiman-stack' },
    el('div', { class: 'apiman-field' },
      el('label', { class: 'lerd-label' }, 'Collection'),
      Select({
        options: collections.map((c) => ({ value: c.id, label: `${c.name} (${TreeModel.countNodeRequests(c)})` })),
        value: collectionId,
        onChange: (v) => { collectionId = v; }
      })
    ),
    el('div', { class: 'apiman-field' },
      el('label', { class: 'lerd-label' }, 'Format'),
      Select({
        options: [
          { value: 'postman', label: 'Postman Collection JSON (v2.1)' },
          { value: 'openapi', label: 'OpenAPI 3.0 JSON' },
          { value: 'markdown', label: 'Markdown API Docs (.md)' },
          { value: 'bru', label: 'Bruno (.bru) — Active / First Request' },
          { value: 'curl', label: 'cURL Shell Script (.sh) — Active / First Request' }
        ],
        value: format,
        onChange: (v) => { format = v; }
      })
    )
  );

  Dialog({
    title: 'Export Collection / Request',
    content: wrap,
    actions: [
      {
        label: 'View in Lerd',
        icon: 'external',
        onClick: async (dlg) => {
          const d = await onFetchExport({ collectionId, requestId: activeReq && activeReq.id, format });
          if (window.lerd && typeof window.lerd.view === 'function') {
            lerd.view({ path: d.filename, content: d.content, label: `Export (${format})` });
          }
          dlg.close();
        }
      },
      {
        label: 'Download File',
        icon: 'download',
        primary: true,
        onClick: async (dlg) => {
          const d = await onFetchExport({ collectionId, requestId: activeReq && activeReq.id, format });
          downloadFile(d.filename, d.content);
          dlg.close();
        }
      }
    ]
  });
};
