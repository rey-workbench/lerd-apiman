window.UI.RunnerModal = function RunnerModal({ collections, activeColId, envId = '', site, domain }) {
  const { el, Select, Input, Button, Pill, Dialog } = window.UI;
  let colId = activeColId || (collections[0] ? collections[0].id : '');
  let iterations = '1';
  let concurrency = '1';
  const out = el('div', { class: 'apiman-stack' });

  const runBtn = Button({
    icon: 'play', label: 'Run Collection', primary: true, disabled: !collections.length,
    onClick: async () => {
      if (!colId) { out.innerHTML = ''; out.appendChild(el('div', { class: 'lerd-empty' }, 'Save or import a collection first.')); return; }
      out.innerHTML = '';
      out.appendChild(el('div', { class: 'lerd-muted' }, 'Running requests...'));
      try {
        const rep = await window.UI.api('runner', 'POST', { collectionId: colId, envId, site, domain, iterations: Number(iterations) || 1, concurrency: Number(concurrency) || 1 });
        out.innerHTML = '';
        if (!rep.total) { out.appendChild(el('div', { class: 'lerd-empty' }, 'Selected collection has no requests.')); return; }
        out.appendChild(el('div', { class: 'apiman-row' },
          Pill({ text: `Passed: ${rep.passed}/${rep.total}`, tone: rep.failed ? 'warn' : 'ok', mono: true }),
          Pill({ text: `${rep.rps} req/s`, tone: 'accent', mono: true }),
          Pill({ text: `p50 ${rep.p50}ms · p95 ${rep.p95}ms · p99 ${rep.p99}ms`, mono: true })
        ));
        out.appendChild(el('table', {},
          el('thead', {}, el('tr', {}, el('th', {}, 'Request'), el('th', {}, 'Status'), el('th', {}, 'Time'), el('th', {}, 'Result'))),
          el('tbody', {}, (rep.results || []).map((r) => el('tr', {},
            el('td', { class: 'lerd-mono' }, `${r.method} ${r.name}`),
            el('td', { class: 'lerd-mono' }, String(r.status || 'ERR')),
            el('td', { class: 'lerd-mono' }, `${r.durationMs}ms`),
            el('td', {}, Pill({ text: r.ok ? 'PASS' : (r.error || 'FAIL'), tone: r.ok ? 'ok' : 'bad' }))
          )))
        ));
      } catch (err) {
        out.innerHTML = '';
        out.appendChild(el('div', { class: 'lerd-empty' }, err.message));
      }
    }
  });

  const body = el('div', { class: 'apiman-stack' },
    el('div', { class: 'apiman-split' },
      el('div', { class: 'apiman-field' }, el('label', { class: 'lerd-label' }, 'Collection'), collections.length ? Select({ options: collections.map((c) => ({ value: c.id, label: c.name })), value: colId, onChange: (v) => { colId = v; } }) : el('span', { class: 'lerd-muted' }, 'No collections')),
      el('div', { class: 'apiman-split' },
        el('div', { class: 'apiman-field' }, el('label', { class: 'lerd-label' }, 'Iterations'), Input({ type: 'number', value: iterations, mono: true, onInput: (e) => { iterations = e.target.value; } })),
        el('div', { class: 'apiman-field' }, el('label', { class: 'lerd-label' }, 'Concurrency'), Input({ type: 'number', value: concurrency, mono: true, onInput: (e) => { concurrency = e.target.value; } }))
      )
    ),
    el('div', { class: 'apiman-row' }, runBtn),
    out
  );

  Dialog({ title: 'Collection Runner & Load Test', subtitle: 'Run all requests with assertions and latency percentiles.', wide: true, content: body, actions: [] });
};