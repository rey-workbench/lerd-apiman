(() => {
  window.UI = window.UI || {};

  const AUTH_OPTIONS = [
    { value: 'none', label: 'No Auth' },
    { value: 'inherit', label: 'Inherit from Collection' },
    { value: 'bearer', label: 'Bearer Token' },
    { value: 'basic', label: 'Basic Auth' },
    { value: 'apikey', label: 'API Key' },
    { value: 'oauth2', label: 'OAuth 2.0' },
    { value: 'digest', label: 'Digest Auth' },
    { value: 'aws', label: 'AWS SigV4 (S3/MinIO/RustFS)' },
    { value: 'azure', label: 'Azure Storage SharedKey' },
    { value: 'gcp', label: 'GCP Service Account' },
    { value: 'jwt', label: 'JWT Auto-Sign' },
    { value: 'oauth1', label: 'OAuth 1.0a' },
    { value: 'hawk', label: 'Hawk' },
    { value: 'akamai', label: 'Akamai EdgeGrid' },
    { value: 'csrf', label: 'CSRF Cookie → Header (Sanctum)' }
  ];

  window.UI.renderAuthEditor = function renderAuthEditor(req, onChange) {
    const { el, Input, Select, renderCloudAuthFields } = window.UI;
    const auth = req.auth || { type: 'none' };
    const upd = (patch, rerender = false) => onChange({ auth: { ...auth, ...patch } }, rerender);
    const fields = [];

    if (auth.type === 'bearer') {
      fields.push(el('div', { class: 'apiman-split' },
        el('div', { class: 'apiman-field' }, el('label', { class: 'lerd-label' }, 'Token'), Input({ value: auth.token || '', spot: 'auth-token', placeholder: 'eyJ... or {{token}}', mono: true, onInput: (e) => upd({ token: e.target.value }) })),
        el('div', { class: 'apiman-field' }, el('label', { class: 'lerd-label' }, 'Prefix'), Input({ value: auth.prefix || 'Bearer', placeholder: 'Bearer', mono: true, onInput: (e) => upd({ prefix: e.target.value }) }))
      ));
    } else if (auth.type === 'basic' || auth.type === 'digest') {
      fields.push(el('div', { class: 'apiman-split' },
        el('div', { class: 'apiman-field' }, el('label', { class: 'lerd-label' }, 'Username'), Input({ value: auth.username || '', spot: 'auth-username', mono: true, placeholder: 'username', onInput: (e) => upd({ username: e.target.value }) })),
        el('div', { class: 'apiman-field' }, el('label', { class: 'lerd-label' }, 'Password'), Input({ type: 'password', value: auth.password || '', mono: true, placeholder: 'password', onInput: (e) => upd({ password: e.target.value }) }))
      ));
    } else if (auth.type === 'apikey') {
      fields.push(el('div', { class: 'apiman-split' },
        el('div', { class: 'apiman-field' }, el('label', { class: 'lerd-label' }, 'Key'), Input({ value: auth.key || '', spot: 'auth-key', mono: true, placeholder: 'X-Api-Key', onInput: (e) => upd({ key: e.target.value }) })),
        el('div', { class: 'apiman-field' }, el('label', { class: 'lerd-label' }, 'Value'), Input({ value: auth.value || '', spot: 'auth-value', mono: true, placeholder: '{{api_key}}', onInput: (e) => upd({ value: e.target.value }) }))
      ));
      fields.push(el('div', { class: 'apiman-field' }, el('label', { class: 'lerd-label' }, 'Add To'), Select({ options: [{ value: 'header', label: 'Request Header' }, { value: 'query', label: 'Query Parameter' }], value: auth.in || 'header', onChange: (v) => upd({ in: v }) })));
    } else if (auth.type === 'inherit') {
      fields.push(el('div', { class: 'lerd-muted' }, 'Uses the parent collection auth configuration when executed.'));
    } else if (auth.type === 'none') {
      fields.push(el('div', { class: 'lerd-muted' }, 'No authentication header or query key will be injected automatically.'));
    } else {
      fields.push(...renderCloudAuthFields(auth, upd));
    }

    return el('div', { class: 'apiman-stack' },
      el('div', { class: 'apiman-field' },
        el('label', { class: 'lerd-label' }, 'Auth Type'),
        Select({ options: AUTH_OPTIONS, value: auth.type || 'none', onChange: (v) => upd({ type: v }, true) })
      ),
      ...fields
    );
  };
})();