window.UI.RequestWorkspace = function RequestWorkspace({
  req, colName = '', breadcrumb = '', tab = 'body', res = null, prevRes = null, vars = {}, busy = false, wordWrap = true, maximizedPane = '',
  onChange, onTabChange, onSend, onSave, onSaveAs, onToggleMaximizeRequest, onToggleMaximizeResponse, onToggleWrap, onSampleRequest, onSaveExample, onDeleteExample, onLoadExample
}) {
  const { el, Button, Pill, Input, UrlInput, Select, ResponseViewer, RequestMetaEditors, renderRequestBodyEditor } = window.UI;
  const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];
  const PROTOCOLS = [
    { value: 'http', label: 'HTTP' }, { value: 'graphql', label: 'GraphQL' },
    { value: 'ws', label: 'WS' }, { value: 'grpc', label: 'gRPC' },
    { value: 'sse', label: 'SSE' }, { value: 'jsonrpc', label: 'JSON-RPC' },
    { value: 'mqtt', label: 'MQTT' }, { value: 'socketio', label: 'Socket.IO' }
  ];
  const urlPlaceholder = req.protocol === 'ws' ? 'wss://echo.websocket.events' : req.protocol === 'grpc' ? 'http://127.0.0.1:50051' : 'https://api.example.test/v1/resource';

  const paramsCount = (req.params || []).filter((p) => p.enabled !== false && p.key).length;
  const headersCount = Object.keys(req.headers || {}).length + Object.keys(req.headersDisabled || {}).length;
  const authActive = req.auth && req.auth.type !== 'none';
  const bodyActive = req.protocol === 'graphql'
    ? Boolean((req.query || '').trim())
    : (req.bodyMode === 'form' ? (req.form || []).some((f) => f.key) : (req.bodyMode !== 'none' && Boolean((req.body || '').trim())));

  const reqHeader = el('div', { class: 'apiman-pane-head' },
    el('div', { class: 'apiman-row apiman-grow apiman-nowrap' },
      Input({ value: req.name, placeholder: 'Request name...', className: 'apiman-req-name-input apiman-grow', onInput: (e) => onChange({ name: e.target.value }) }),
      breadcrumb ? Pill({ text: breadcrumb }) : (colName ? Pill({ text: colName }) : null)
    ),
    el('div', { class: 'apiman-row apiman-nowrap' },
      Button({ label: 'Save As', variant: 'ghost', size: 'xs', onClick: onSaveAs }),
      Button({ icon: maximizedPane === 'request' ? 'restore' : 'maximize', variant: 'ghost', size: 'xs', active: maximizedPane === 'request', title: maximizedPane === 'request' ? 'Restore split view (Esc)' : 'Maximize request pane', onClick: onToggleMaximizeRequest })
    )
  );

  const urlBar = el('div', { class: 'apiman-url-bar' },
    Select({
      options: PROTOCOLS,
      value: req.protocol,
      className: 'apiman-proto-select',
      ariaLabel: 'Protocol',
      onChange: (v) => {
        const patch = { protocol: v, ...(v === 'graphql' ? { method: 'POST' } : {}) };
        if (v !== 'http' && tab === 'params') onTabChange('body');
        onChange(patch, true);
      }
    }),
    req.protocol === 'http'
      ? Select({ options: METHODS, value: req.method, className: `apiman-method-select is-${req.method.toLowerCase()}`, ariaLabel: 'HTTP Method', onChange: (v) => onChange({ method: v }, true) })
      : el('span', { class: `apiman-method-select apiman-method-static ${req.protocol === 'sse' ? 'is-get' : 'is-post'}` }, req.protocol === 'graphql' ? 'POST' : req.protocol === 'sse' ? 'GET' : req.protocol.toUpperCase()),
    UrlInput({
      value: req.url,
      placeholder: urlPlaceholder,
      vars,
      spot: 'url',
      onInput: (e) => {
        const nextUrl = e.target.value;
        onChange({
          url: nextUrl,
          ...(req.protocol === 'http' ? { params: nextUrl.includes('?') ? RequestMetaEditors.parseUrlQueryParams(nextUrl) : [] } : {})
        });
      },
      onKeyDown: (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); onSend(); } }
    }),
    Button({ icon: 'send', label: busy ? 'Sending' : 'Send', primary: true, disabled: busy, onClick: onSend }),
    Button({ icon: 'save', label: 'Save', size: 'md', title: 'Save request (Ctrl+S)', onClick: onSave })
  );

  const bodyLabel = req.protocol === 'graphql' ? 'GraphQL' : req.protocol === 'grpc' ? 'gRPC' : req.protocol === 'ws' ? 'Message' : 'Body';
  const reqTabs = el('div', { class: 'apiman-subbar' },
    el('div', { class: 'lerd-tabs apiman-tabs-compact' },
      req.protocol === 'http' ? el('button', { type: 'button', 'aria-selected': tab === 'params' ? 'true' : 'false', onClick: () => onTabChange('params') }, `Params (${paramsCount})`) : null,
      el('button', { type: 'button', 'data-spot': 'tab-auth', 'aria-selected': tab === 'auth' ? 'true' : 'false', onClick: () => onTabChange('auth') }, 'Auth', authActive ? el('span', { class: 'apiman-dot' }) : null),
      el('button', { type: 'button', 'aria-selected': tab === 'headers' ? 'true' : 'false', onClick: () => onTabChange('headers') }, `Headers (${headersCount})`),
      el('button', { type: 'button', 'aria-selected': tab === 'body' ? 'true' : 'false', onClick: () => onTabChange('body') }, bodyLabel, bodyActive ? el('span', { class: 'apiman-dot' }) : null),
      el('button', { type: 'button', 'aria-selected': tab === 'tests' ? 'true' : 'false', onClick: () => onTabChange('tests') }, `Tests (${(req.assertions || []).length})`),
      el('button', { type: 'button', 'data-spot': 'tab-settings', 'aria-selected': tab === 'settings' ? 'true' : 'false', onClick: () => onTabChange('settings') }, 'Settings')
    )
  );

  const editor = tab === 'body'
    ? renderRequestBodyEditor({ req, wordWrap, onChange })
    : RequestMetaEditors.renderMetaTab({ req, tab, onChange });

  const requestPane = el('section', { class: 'lerd-card flush apiman-pane apiman-request-pane' },
    reqHeader,
    el('div', { class: 'apiman-pane-section' }, urlBar),
    reqTabs,
    el('div', { class: 'apiman-pane-body apiman-scroll-area apiman-stack' }, editor)
  );

  const responsePane = ResponseViewer({
    res, prevRes, req, vars, busy, wordWrap, maximized: maximizedPane === 'response',
    onToggleWrap, onToggleMaximize: onToggleMaximizeResponse, onSampleRequest, onSaveExample, onDeleteExample, onLoadExample
  });

  return { requestPane, responsePane };
};
