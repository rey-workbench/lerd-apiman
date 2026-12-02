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

  const repoInput = Input({ placeholder: 'owner/repo', value: repo, mono: true, onInput: (e) => { repo = e.target.value; } });
  const pathInput = Input({ placeholder: 'apiman.json or req.bru', value: filePath, mono: true, onInput: (e) => { filePath = e.target.value; } });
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
    el('div', { class: 'apiman-field' }, el('label', { class: 'lerd-label' }, 'Repository'), repoInput),
    el('div', { class: 'apiman-split' },
      el('div', { class: 'apiman-field' }, el('label', { class: 'lerd-label' }, 'File Path'), pathInput),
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
        if (!/^[^/\s]+\/[^/\s]+$/.test(repo.trim())) return window.UI.Spotlight.show({ target: repoInput, title: 'Invalid repository format', message: 'Enter a GitHub repository as owner/repo.', hint: 'Example: octocat/hello-world' });
        if (!filePath.trim()) return window.UI.Spotlight.show({ target: pathInput, title: 'File path is required', message: 'Specify the file path in the repository.', hint: 'Example: apiman.json' });
        await onSubmit({ action, repo: repo.trim(), filePath: filePath.trim(), branch, token, collectionId });
        dlg.close();
      }
    }]
  });
};
