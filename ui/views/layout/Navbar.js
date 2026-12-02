window.UI.Navbar = function Navbar({
  site,
  environments = [],
  activeEnvId = '',
  prefs,
  onSelectEnv,
  onOpenEnvModal,
  onToggleSidebar,
  onToggleLayout,
  onOpenWindowSettings,
  onConnectLocal,
  onOpenRunner,
  onOpenTools,
  onNew,
  onImport,
  onGithub,
  onExport
}) {
  const { el, Button, Pill, Select, Icon } = window.UI;
  const envOptions = [
    { value: '', label: 'No Environment' },
    ...environments.map((e) => ({ value: e.id, label: e.name }))
  ];

  return el('header', { class: 'apiman-navbar' },
    el('div', { class: 'apiman-nav-left' },
      el('div', { class: 'apiman-brand' },
        Icon('postman', 18),
        el('strong', {}, 'API Man')
      ),
      site ? Pill({ text: site, tone: 'accent', mono: true }) : null,
      el('div', { class: 'apiman-env-picker' },
        Select({
          options: envOptions,
          value: activeEnvId || '',
          title: 'Active Environment',
          ariaLabel: 'Active Environment',
          onChange: onSelectEnv
        }),
        Button({
          icon: 'globe',
          variant: 'ghost',
          size: 'sm',
          title: 'Manage Environments & Variables',
          onClick: onOpenEnvModal
        })
      )
    ),
    el('div', { class: 'apiman-nav-right' },
      el('div', { class: 'apiman-win-controls' },
        Button({
          icon: 'sidebar',
          variant: 'ghost',
          size: 'sm',
          active: prefs.sidebarOpen,
          title: 'Toggle Sidebar (Ctrl+B)',
          onClick: onToggleSidebar
        }),
        Button({
          icon: prefs.layout === 'horizontal' ? 'splitH' : 'splitV',
          variant: 'ghost',
          size: 'sm',
          title: prefs.layout === 'horizontal' ? 'Switch to Stacked Split (Ctrl+\\)' : 'Switch to Side-by-Side Split (Ctrl+\\)',
          onClick: onToggleLayout
        }),
        Button({
          icon: 'sliders',
          label: 'Window',
          variant: 'ghost',
          size: 'sm',
          title: 'Window & Layout Settings',
          onClick: onOpenWindowSettings
        })
      ),
      el('span', { class: 'apiman-vsep', 'aria-hidden': 'true' }),
      el('div', { class: 'apiman-win-controls' },
        Button({ icon: 'server', label: 'Local', variant: 'ghost', size: 'sm', title: 'Connect to Local Lerd Sites & Services', onClick: onConnectLocal }),
        Button({ icon: 'play', label: 'Run', variant: 'ghost', size: 'sm', title: 'Collection Runner & Load Test', onClick: onOpenRunner }),
        Button({ icon: 'archive', label: 'Jar', variant: 'ghost', size: 'sm', title: 'Cookie Jar & Workspace Backup', onClick: onOpenTools })
      ),
      el('span', { class: 'apiman-vsep', 'aria-hidden': 'true' }),
      el('div', { class: 'apiman-actions' },
        Button({ icon: 'plus', label: 'New', size: 'sm', onClick: onNew }),
        Button({ icon: 'import', label: 'Import', size: 'sm', onClick: onImport }),
        Button({ icon: 'github', label: 'GitHub', size: 'sm', onClick: onGithub }),
        Button({ icon: 'upload', label: 'Export', size: 'sm', onClick: onExport })
      )
    )
  );
};
