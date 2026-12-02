(() => {
  window.UI = window.UI || {};

  function renderMultipartEditor(rows, onChange) {
    const { el, Input, Select, Button, FileDropZone } = window.UI;
    const list = (rows && rows.length) ? rows.map((r) => ({ ...r })) : [{ key: '', value: '', type: 'text', enabled: true }];
    const commit = (rerender = false) => onChange(list, rerender);
    return el('div', { class: 'apiman-stack-sm' },
      ...list.map((row, idx) => el('div', { class: 'apiman-row apiman-nowrap' },
        el('input', { type: 'checkbox', checked: row.enabled !== false, onChange: (e) => { row.enabled = e.target.checked; commit(); } }),
        Input({ value: row.key || '', placeholder: 'Field name', mono: true, grow: true, onInput: (e) => { row.key = e.target.value; commit(); } }),
        Select({ options: [{ value: 'text', label: 'Text' }, { value: 'file', label: 'File' }], value: row.type || 'text', onChange: (v) => { row.type = v; commit(true); } }),
        row.type === 'file'
          ? el('div', { class: 'apiman-row apiman-grow apiman-nowrap' },
              FileDropZone({
                compact: true,
                spot: !row.contentBase64 && !row.value ? 'mp-file-empty' : '',
                fileName: row.fileName || '',
                fileSize: row.fileSize || 0,
                onPick: ({ name, size, base64 }) => { row.fileName = name; row.value = name; row.fileSize = size; row.contentBase64 = base64; commit(true); },
                onClear: () => { row.fileName = ''; row.value = ''; row.fileSize = 0; row.contentBase64 = ''; commit(true); }
              }),
              Input({
                value: row.contentBase64 ? '' : (row.value || ''),
                placeholder: 'or /path/to/file',
                mono: true,
                grow: true,
                onInput: (e) => { row.value = e.target.value; row.fileName = ''; row.fileSize = 0; row.contentBase64 = ''; commit(); }
              })
            )
          : Input({ value: row.value || '', placeholder: 'Value', mono: true, grow: true, onInput: (e) => { row.value = e.target.value; commit(); } }),
        Button({ icon: 'close', size: 'xs', variant: 'ghost', title: 'Remove', onClick: () => { list.splice(idx, 1); commit(true); } })
      )),
      el('div', { class: 'apiman-row' }, Button({ icon: 'plus', label: 'Add Field', size: 'xs', onClick: () => { list.push({ key: '', value: '', type: 'text', enabled: true }); commit(true); } }))
    );
  }

  function renderAssertionsEditor(req, onChange) {
    const { el, Input, Select, Button } = window.UI;
    const assertions = (req.assertions || []).map((a) => ({ ...a }));
    const extracts = (req.extracts || []).map((x) => ({ ...x }));
    const saveA = (rerender = false) => onChange({ assertions }, rerender);
    const saveX = (rerender = false) => onChange({ extracts }, rerender);
    return el('div', { class: 'apiman-stack' },
      el('div', { class: 'lerd-label' }, 'Assertions (Status / JSONPath / Header / Duration)'),
      ...assertions.map((a, idx) => el('div', { class: 'apiman-row apiman-nowrap' },
        Select({ options: ['status', 'jsonpath', 'header', 'duration'], value: a.type || 'status', onChange: (v) => { a.type = v; saveA(true); } }),
        Input({ value: a.target || '', placeholder: 'data.id', mono: true, grow: true, onInput: (e) => { a.target = e.target.value; saveA(); } }),
        Select({ options: ['eq', 'ne', 'contains', 'exists', 'lt'], value: a.op || 'eq', onChange: (v) => { a.op = v; saveA(); } }),
        Input({ value: a.expected || '', placeholder: '200', mono: true, grow: true, onInput: (e) => { a.expected = e.target.value; saveA(); } }),
        Button({ icon: 'close', size: 'xs', variant: 'ghost', title: 'Remove', onClick: () => { assertions.splice(idx, 1); saveA(true); } })
      )),
      el('div', { class: 'apiman-row' }, Button({ icon: 'plus', label: 'Add Assertion', size: 'xs', onClick: () => { assertions.push({ type: 'status', target: '', op: 'eq', expected: '200', enabled: true }); saveA(true); } })),
      el('div', { class: 'lerd-label' }, 'Extract to Active Environment'),
      ...extracts.map((x, idx) => el('div', { class: 'apiman-row apiman-nowrap' },
        Select({ options: ['json', 'header'], value: x.source || 'json', onChange: (v) => { x.source = v; saveX(); } }),
        Input({ value: x.path || '', placeholder: 'data.token', mono: true, grow: true, onInput: (e) => { x.path = e.target.value; saveX(); } }),
        Input({ value: x.varName || '', placeholder: 'env_var_name', mono: true, grow: true, onInput: (e) => { x.varName = e.target.value; saveX(); } }),
        Button({ icon: 'close', size: 'xs', variant: 'ghost', title: 'Remove', onClick: () => { extracts.splice(idx, 1); saveX(true); } })
      )),
      el('div', { class: 'apiman-row' }, Button({ icon: 'plus', label: 'Add Extract', size: 'xs', onClick: () => { extracts.push({ source: 'json', path: 'token', varName: 'api_token', enabled: true }); saveX(true); } }))
    );
  }

  window.UI.RequestExtraEditors = { renderMultipartEditor, renderAssertionsEditor };
})();