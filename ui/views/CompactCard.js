window.UI.CompactCard = async function CompactCard(root) {
  const { el, Pill, api, TreeModel } = window.UI;
  const ctx = lerd.context || {};
  let collections = [];
  let environments = [];
  let activeEnvId = '';
  let history = [];

  try {
    const data = await api(ctx.site ? `list?site=${encodeURIComponent(ctx.site)}` : 'list');
    collections = data.collections || [];
    environments = data.environments || [];
    activeEnvId = data.activeEnvId || '';
    history = data.history || [];
  } catch { /* fallback empty */ }

  const totalReqs = collections.reduce((n, c) => n + TreeModel.countNodeRequests(c), 0);
  const activeEnv = environments.find((e) => e.id === activeEnvId);
  const last = history[0];

  root.innerHTML = '';
  root.appendChild(el('div', { class: 'lerd-row apiman-compact-card' },
    Pill({ text: `${collections.length} col`, tone: 'accent' }),
    Pill({ text: `${totalReqs} req`, tone: totalReqs ? 'ok' : '' }),
    activeEnv ? Pill({ text: activeEnv.name, tone: 'warn' }) : null,
    last
      ? el('span', { class: 'lerd-muted lerd-mono apiman-truncate apiman-grow' }, `Last: ${last.method} ${last.status || 'ERR'} · ${last.durationMs}ms`)
      : el('span', { class: 'lerd-muted apiman-grow' }, ctx.site ? `Site: ${ctx.site}` : 'REST · GraphQL · WS · gRPC')
  ));
};
