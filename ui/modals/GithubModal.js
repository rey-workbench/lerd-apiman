window.UI.GithubModal = function GithubModal({ collections, activeColId, onSubmit }) {
  const { el, Select, Input, Dialog } = window.UI;
  const activeCol = collections.find((c) => c.id === activeColId) || collections[0];
  const gh = (activeCol && activeCol.github) || {};
  let action = 'pull';
  let repo = gh.repo || '';
  let filePath = gh.path || 'apiman.json';
  let branch = gh.branch || 'main';
  let token = '';
  let collectionId = activeCol ? activeCol.id : '';

  const body = el('div', { class: 'apiman-stack' },
    el('div', { class: 'apiman-field' },
      el('label', { class: 'lerd-label' }, 'Action'),
      Select({
        options: [{ value: 'pull', label: 'Pull from GitHub' }, { value: 'push', label: 'Push to GitHub' }],
        value: action,
        onChange: (v) => { action = v; }
      })
    ),
    collections.length ? el('div', { class: 'apiman-field' },
      el('label', { class: 'lerd-label' }, 'Target Collection (for Push)'),
      Select({
        options: collections.map((c) => ({ value: c.id, label: c.name })),
        value: collectionId,
        onChange: (v) => { collectionId = v; }
      })
    ) : null,
    el('div', { class: 'apiman-field' },
      el('label', { class: 'lerd-label' }, 'Repository'),
      Input({ placeholder: 'owner/repo', value: repo, mono: true, onInput: (e) => { repo = e.target.value; } })
    ),
    el('div', { class: 'apiman-split' },
      el('div', { class: 'apiman-field' },
        el('label', { class: 'lerd-label' }, 'File Path'),
        Input({ placeholder: 'apiman.json or req.bru', value: filePath, mono: true, onInput: (e) => { filePath = e.target.value; } })
      ),
      el('div', { class: 'apiman-field' },
        el('label', { class: 'lerd-label' }, 'Branch'),
        Input({ placeholder: 'main', value: branch, mono: true, onInput: (e) => { branch = e.target.value; } })
      )
    ),
    el('div', { class: 'apiman-field' },
      el('label', { class: 'lerd-label' }, 'Personal Access Token (optional if gh CLI is logged in)'),
      Input({ type: 'password', placeholder: 'ghp_...', mono: true, onInput: (e) => { token = e.target.value; } })
    )
  );

  Dialog({
    title: 'GitHub Sync',
    subtitle: 'Pull or push collections (.json or .bru) directly to GitHub.',
    content: body,
    actions: [{
      label: 'Sync Now',
      icon: 'github',
      primary: true,
      onClick: async (dlg) => {
        await onSubmit({ action, repo, filePath, branch, token, collectionId });
        dlg.close();
      }
    }]
  });
};
