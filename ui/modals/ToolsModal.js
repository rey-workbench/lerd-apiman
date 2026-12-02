window.UI.ToolsModal = function ToolsModal({ onRefresh }) {
  const { el, Button, Pill, Input, FileDropZone, Dialog, downloadFile, decodeBase64Text } = window.UI;
  const wrap = el('div', { class: 'apiman-stack' });
  const jarBox = el('div', { class: 'apiman-stack-sm' }, el('div', { class: 'lerd-muted' }, 'Loading cookies...'));
  const statusBox = el('div', { class: 'lerd-muted' });
  let restorePath = '';

  const doRestore = async (payload) => {
    const res = await window.UI.api('backup', 'POST', payload);
    statusBox.textContent = `Restored ${res.collections} collections, ${res.environments} environments.`;
    if (onRefresh) await onRefresh();
  };

  const loadCookies = async () => {
    const res = await window.UI.api('cookies', 'POST', { action: 'list' });
    const list = res.cookies || [];
    jarBox.innerHTML = '';
    if (!list.length) { jarBox.appendChild(el('div', { class: 'lerd-empty' }, 'Cookie Jar is empty.')); return; }
    jarBox.appendChild(el('table', {},
      el('thead', {}, el('tr', {}, el('th', {}, 'Domain'), el('th', {}, 'Name'), el('th', {}, 'Value'))),
      el('tbody', {}, list.map((c) => el('tr', {}, el('td', { class: 'lerd-mono' }, c.domain), el('td', { class: 'lerd-mono' }, c.name), el('td', { class: 'lerd-mono apiman-truncate' }, c.value))))
    ));
  };
  loadCookies().catch(() => {});

  const pathInput = Input({ placeholder: 'Or local backup path (e.g. /home/user/backup.json)', mono: true, grow: true, onInput: (e) => { restorePath = e.target.value; } });

  wrap.appendChild(el('div', { class: 'apiman-bar-between' },
    el('div', { class: 'lerd-label' }, 'Cookie Jar'),
    Button({ icon: 'trash', label: 'Clear Cookies', size: 'xs', variant: 'danger', onClick: async () => { await window.UI.api('cookies', 'POST', { action: 'clear' }); loadCookies(); } })
  ));
  wrap.appendChild(jarBox);
  wrap.appendChild(el('div', { class: 'apiman-bar-between' },
    el('div', { class: 'lerd-label' }, 'Workspace Backup & Restore'),
    Pill({ text: 'Collections + Envs + Cookies', mono: true })
  ));
  wrap.appendChild(Button({ icon: 'download', label: 'Export Full Backup (.json)', size: 'sm', onClick: async () => {
    const bundle = await window.UI.api('backup', 'POST', {});
    downloadFile('apiman-workspace-backup.json', JSON.stringify(bundle, null, 2), 'application/json');
  } }));
  wrap.appendChild(FileDropZone({
    compact: true,
    onPick: ({ base64 }) => doRestore({ bundle: decodeBase64Text(base64) })
  }));
  wrap.appendChild(el('div', { class: 'apiman-row apiman-nowrap' },
    pathInput,
    Button({ icon: 'upload', label: 'Restore', size: 'sm', onClick: () => {
      if (!restorePath.trim()) return window.UI.Spotlight.show({ target: pathInput, title: 'Backup path required', message: 'Drop a backup JSON file above or enter its local path.' });
      doRestore({ bundlePath: restorePath.trim() });
    } })
  ));
  wrap.appendChild(statusBox);

  Dialog({ title: 'Cookie Jar & Workspace Backup', subtitle: 'Inspect stored cookies or export/restore your full workspace.', wide: true, content: wrap, actions: [] });
};
