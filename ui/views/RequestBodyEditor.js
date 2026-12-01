(() => {
  function checkJsonValidity(text) {
    const s = String(text || '').trim();
    if (!s) return null;
    try { JSON.parse(s); return true; } catch { return false; }
  }

  window.UI.renderRequestBodyEditor = function renderRequestBodyEditor({ req, wordWrap, onChange }) {
    const { el, Button, Pill, Input, Textarea, Select, KvEditor } = window.UI;
    if (req.protocol === 'graphql') {
      return el('div', { class: 'apiman-split apiman-grow' },
        el('div', { class: 'apiman-field apiman-grow' },
          el('label', { class: 'lerd-label' }, 'Query / Mutation'),
          Textarea({ value: req.query, wrap: wordWrap, className: 'apiman-editor-tall', placeholder: 'query {\n  viewer { id }\n}', onInput: (e) => onChange({ query: e.target.value }) })
        ),
        el('div', { class: 'apiman-field apiman-grow' },
          el('label', { class: 'lerd-label' }, 'Variables (JSON)'),
          Textarea({ value: req.variables, wrap: wordWrap, className: 'apiman-editor-tall', placeholder: '{"id": 1}', onInput: (e) => onChange({ variables: e.target.value }) })
        )
      );
    }
    if (req.protocol === 'grpc') {
      return el('div', { class: 'apiman-stack' },
        el('div', { class: 'apiman-field' },
          el('label', { class: 'lerd-label' }, 'Service / Method'),
          Input({ value: req.query, placeholder: 'helloworld.Greeter/SayHello', mono: true, onInput: (e) => onChange({ query: e.target.value }) })
        ),
        el('div', { class: 'apiman-field' },
          el('label', { class: 'lerd-label' }, 'Payload (JSON)'),
          Textarea({ value: req.body, wrap: wordWrap, className: 'apiman-editor-tall', placeholder: '{"name": "world"}', onInput: (e) => onChange({ body: e.target.value }) })
        )
      );
    }
    if (req.protocol === 'ws') {
      return el('div', { class: 'apiman-field' },
        el('label', { class: 'lerd-label' }, 'Initial Message Payload (optional)'),
        Textarea({ value: req.body, wrap: wordWrap, className: 'apiman-editor-tall', placeholder: '{"event": "ping"}', onInput: (e) => onChange({ body: e.target.value }) })
      );
    }

    const mode = req.bodyMode || 'none';
    const jsonOk = mode === 'json' ? checkJsonValidity(req.body) : null;
    const bodyArea = (mode === 'json' || mode === 'raw')
      ? Textarea({
          value: req.body,
          wrap: wordWrap,
          className: 'apiman-editor-tall',
          placeholder: mode === 'json' ? '{\n  "key": "value"\n}' : 'Raw request payload...',
          onInput: (e) => onChange({ body: e.target.value })
        })
      : null;

    return el('div', { class: 'apiman-stack apiman-grow' },
      el('div', { class: 'apiman-bar-between' },
        el('div', { class: 'apiman-segmented' }, [['none', 'None'], ['json', 'JSON'], ['form', 'Form'], ['raw', 'Raw']].map(([v, l]) => el('button', {
          type: 'button',
          class: `apiman-seg-btn${mode === v ? ' is-active' : ''}`,
          onClick: () => onChange({ bodyMode: v, contentType: v === 'json' ? 'application/json' : (v === 'raw' ? (req.contentType || 'text/plain') : req.contentType) }, true)
        }, l))),
        el('div', { class: 'apiman-row' },
          mode === 'json' && jsonOk !== null ? Pill({ text: jsonOk ? 'Valid JSON' : 'Invalid JSON', tone: jsonOk ? 'ok' : 'bad' }) : null,
          mode === 'json' ? Button({
            icon: 'format',
            label: 'Prettify',
            size: 'xs',
            onClick: () => { try { onChange({ body: JSON.stringify(JSON.parse(req.body || '{}'), null, 2) }, true); } catch { /* ignore */ } }
          }) : null,
          mode === 'raw' ? Select({ options: ['text/plain', 'application/xml', 'text/html', 'application/javascript'], value: req.contentType || 'text/plain', onChange: (v) => onChange({ contentType: v }) }) : null
        )
      ),
      mode === 'none'
        ? el('div', { class: 'lerd-empty' }, 'This request does not have a body.')
        : (mode === 'form'
            ? KvEditor({ rows: req.form || [], keyPlaceholder: 'Field', valuePlaceholder: 'Value', addLabel: 'Add Field', onChange: (form) => onChange({ form }) })
            : bodyArea)
    );
  };
})();
