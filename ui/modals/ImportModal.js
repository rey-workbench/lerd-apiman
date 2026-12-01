window.UI.ImportModal = function ImportModal({ onSubmit }) {
  const { el, Select, Input, Textarea, Dialog } = window.UI;
  let format = 'postman';
  let name = '';
  let content = '';

  const textArea = Textarea({
    placeholder: 'Paste Postman JSON, .bru text, cURL command, or https://documenter.getpostman.com/...',
    onInput: (e) => { content = e.target.value; }
  });
  const formatSel = Select({
    options: [
      { value: 'postman', label: 'Postman Collection JSON (v2.1)' },
      { value: 'postman_url', label: 'Postman Documentation / JSON URL' },
      { value: 'bru', label: 'Bruno (.bru) file' },
      { value: 'curl', label: 'cURL command' }
    ],
    value: format,
    onChange: (v) => { format = v; }
  });
  const fileInput = el('input', {
    type: 'file',
    accept: '.json,.bru,.txt,.sh',
    class: 'apiman-file-input',
    onChange: async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const text = await file.text();
      content = text;
      textArea.value = text;
      format = file.name.endsWith('.bru') ? 'bru' : (/^\s*curl\b/i.test(text) ? 'curl' : 'postman');
      formatSel.value = format;
    }
  });

  const body = el('div', { class: 'apiman-stack' },
    el('div', { class: 'apiman-field' }, el('label', { class: 'lerd-label' }, 'Source Format'), formatSel),
    el('div', { class: 'apiman-field' },
      el('label', { class: 'lerd-label' }, 'Collection Name (optional)'),
      Input({ placeholder: 'e.g. Payments API', onInput: (e) => { name = e.target.value; } })
    ),
    el('div', { class: 'apiman-field' },
      el('div', { class: 'apiman-bar-between' },
        el('label', { class: 'lerd-label' }, 'Content or URL'),
        el('label', { class: 'apiman-file-label' }, 'Load from file...', fileInput)
      ),
      textArea
    )
  );

  Dialog({
    title: 'Import Collection or Request',
    subtitle: 'Supports Postman v2.1, Documenter URLs, Bruno .bru, and cURL.',
    wide: true,
    content: body,
    actions: [{
      label: 'Import',
      icon: 'import',
      primary: true,
      onClick: async (dlg) => {
        if (!content.trim()) return;
        await onSubmit({ format, name, content });
        dlg.close();
      }
    }]
  });
};
