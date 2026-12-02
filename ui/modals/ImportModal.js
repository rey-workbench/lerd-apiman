window.UI.ImportModal = function ImportModal({ onSubmit }) {
  const { el, Select, Input, Textarea, FileDropZone, Dialog, decodeBase64Text } = window.UI;
  let format = 'auto';
  let name = '';
  let content = '';
  let localPath = '';
  let zipBase64 = '';
  let pickedName = '';
  let pickedSize = 0;

  const textArea = Textarea({
    placeholder: 'Paste JSON, .bru, cURL, .env, or URL (Postman / GitHub / OpenAPI)...',
    onInput: (e) => { content = e.target.value; zipBase64 = ''; }
  });
  const formatSel = Select({
    options: [
      { value: 'auto', label: 'Auto-Detect (Folder, ZIP, JSON, URL, cURL, .bru, .env)' },
      { value: 'postman', label: 'Postman Collection JSON (v2.1)' },
      { value: 'postman_url', label: 'Postman Documentation / JSON URL' },
      { value: 'openapi', label: 'OpenAPI 3.0 / Swagger 2.0 JSON' },
      { value: 'openapi_url', label: 'OpenAPI Auto-Discover from Base URL' },
      { value: 'insomnia', label: 'Insomnia Export JSON' },
      { value: 'thunder', label: 'Thunder Client JSON' },
      { value: 'hoppscotch', label: 'Hoppscotch Collection JSON' },
      { value: 'har', label: 'HAR (Browser Network Capture)' },
      { value: 'dotenv', label: '.env File → New Environment' },
      { value: 'bru', label: 'Bruno (.bru / Folder / ZIP)' },
      { value: 'curl', label: 'cURL command' }
    ],
    value: format,
    onChange: (v) => { format = v; }
  });

  const dropHost = el('div', { class: 'apiman-stack-sm' });
  const renderDrop = () => {
    dropHost.innerHTML = '';
    dropHost.appendChild(FileDropZone({
      compact: true,
      fileName: pickedName,
      fileSize: pickedSize,
      onPick: ({ name: fn, size, base64 }) => {
        pickedName = fn;
        pickedSize = size;
        localPath = '';
        if (/\.zip$/i.test(fn)) { zipBase64 = base64; content = ''; textArea.value = ''; }
        else { zipBase64 = ''; content = decodeBase64Text(base64); textArea.value = content; }
        renderDrop();
      },
      onClear: () => { pickedName = ''; pickedSize = 0; zipBase64 = ''; content = ''; textArea.value = ''; renderDrop(); }
    }));
  };
  renderDrop();

  const pathInput = Input({
    placeholder: 'Or local folder / .zip / file path (e.g. /home/user/bruno-api or archive.zip)',
    mono: true,
    onInput: (e) => { localPath = e.target.value; }
  });

  const body = el('div', { class: 'apiman-stack' },
    el('div', { class: 'apiman-field' }, el('label', { class: 'lerd-label' }, 'Source Format'), formatSel),
    el('div', { class: 'apiman-field' },
      el('label', { class: 'lerd-label' }, 'Collection Name (optional)'),
      Input({ placeholder: 'e.g. Payments API', onInput: (e) => { name = e.target.value; } })
    ),
    el('div', { class: 'apiman-field' },
      el('label', { class: 'lerd-label' }, 'Upload File / ZIP or Local Folder Path'),
      dropHost,
      pathInput
    ),
    el('div', { class: 'apiman-field' }, el('label', { class: 'lerd-label' }, 'Or Paste Content / URL'), textArea)
  );

  Dialog({
    title: 'Import Collection or Request',
    subtitle: 'Supports Folders (Bruno), ZIP archives, Postman, OpenAPI, Insomnia, HAR, .bru, cURL, .env & URLs.',
    wide: true,
    content: body,
    actions: [{
      label: 'Import',
      icon: 'import',
      primary: true,
      onClick: async (dlg) => {
        const payload = content.trim() || localPath.trim();
        if (!payload && !zipBase64) return window.UI.Spotlight.show({ target: pathInput, title: 'Nothing to import', message: 'Drop a file/ZIP, enter a folder or file path, or paste JSON / URL / cURL.' });
        await onSubmit({ format, name, content: payload, zipBase64, fileName: pickedName });
        dlg.close();
      }
    }]
  });
};
