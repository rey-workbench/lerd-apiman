window.UI.EnvModal = function EnvModal({ environments, activeEnvId, onSaveEnv, onDeleteEnv, onActivateEnv }) {
  const { el, Select, Input, Button, Dialog, KvEditor } = window.UI;
  const localEnvs = environments.map((e) => ({ id: e.id, name: e.name, variables: (e.variables || []).map((v) => ({ ...v })) }));
  const dirtyIds = new Set();
  let selectedId = activeEnvId || (localEnvs[0] ? localEnvs[0].id : '');
  const wrap = el('div', { class: 'apiman-stack' });

  const render = () => {
    wrap.innerHTML = '';
    const activeEnv = localEnvs.find((e) => e.id === selectedId);
    wrap.appendChild(el('div', { class: 'apiman-row' },
      localEnvs.length ? Select({
        className: 'apiman-grow',
        options: localEnvs.map((e) => ({ value: e.id, label: e.id === activeEnvId ? `${e.name} (Active)` : e.name })),
        value: selectedId,
        onChange: (v) => { selectedId = v; render(); }
      }) : el('span', { class: 'lerd-muted apiman-grow' }, 'No environments yet.'),
      Button({
        icon: 'plus',
        label: 'New Env',
        size: 'sm',
        onClick: async () => {
          const created = await onSaveEnv({ name: `Env ${localEnvs.length + 1}`, variables: [{ key: 'base_url', value: 'https://httpbin.org', secret: false, enabled: true }] });
          const latest = created.environments[created.environments.length - 1];
          if (latest) { localEnvs.push(latest); selectedId = latest.id; }
          render();
        }
      }),
      activeEnv ? Button({
        icon: 'trash',
        variant: 'danger',
        size: 'sm',
        title: 'Delete environment',
        onClick: async () => {
          await onDeleteEnv(activeEnv.id);
          const idx = localEnvs.findIndex((e) => e.id === activeEnv.id);
          if (idx >= 0) localEnvs.splice(idx, 1);
          selectedId = localEnvs[0] ? localEnvs[0].id : '';
          render();
        }
      }) : null
    ));

    if (activeEnv) {
      wrap.appendChild(el('div', { class: 'apiman-row' },
        Input({ value: activeEnv.name, placeholder: 'Environment name', grow: true, onInput: (e) => { activeEnv.name = e.target.value; dirtyIds.add(activeEnv.id); } }),
        Button({
          icon: 'check',
          label: activeEnv.id === activeEnvId ? 'Active' : 'Set Active',
          active: activeEnv.id === activeEnvId,
          size: 'sm',
          onClick: async () => {
            const nextId = activeEnv.id === activeEnvId ? '' : activeEnv.id;
            await onActivateEnv(nextId);
            activeEnvId = nextId;
            render();
          }
        })
      ));
      wrap.appendChild(el('div', { class: 'lerd-muted' }, 'Use {{variable}} in URLs, headers, auth, params, or body. Built-ins: {{site}}, {{domain}}, {{base_url}}.'));
      wrap.appendChild(KvEditor({
        rows: activeEnv.variables,
        keyPlaceholder: 'Variable (e.g. token)',
        valuePlaceholder: 'Value',
        addLabel: 'Add Variable',
        allowSecret: true,
        onChange: (nextRows) => { activeEnv.variables = nextRows; dirtyIds.add(activeEnv.id); }
      }));
    }
  };
  render();

  Dialog({
    title: 'Environments & Variables',
    subtitle: 'Manage reusable {{variables}} across requests.',
    wide: true,
    content: wrap,
    actions: [{
      label: 'Save Changes',
      icon: 'save',
      primary: true,
      onClick: async (dlg) => {
        const toSave = new Set(dirtyIds);
        if (selectedId) toSave.add(selectedId);
        for (const id of toSave) {
          const target = localEnvs.find((e) => e.id === id);
          if (target) await onSaveEnv(target);
        }
        dlg.close();
      }
    }]
  });
};
