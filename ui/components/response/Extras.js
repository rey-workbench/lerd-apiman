(() => {
  window.UI = window.UI || {};

  function auditSecurity(res) {
    const h = Object.fromEntries(Object.entries((res && res.headers) || {}).map(([k, v]) => [k.toLowerCase(), String(v)]));
    const findings = [];
    if (!h['x-content-type-options']) findings.push({ level: 'warn', msg: 'Missing X-Content-Type-Options: nosniff' });
    if (!h['x-frame-options'] && !(h['content-security-policy'] || '').includes('frame-ancestors')) findings.push({ level: 'warn', msg: 'Missing X-Frame-Options / CSP frame-ancestors' });
    if (h['access-control-allow-origin'] === '*') findings.push({ level: 'warn', msg: 'Permissive CORS: Access-Control-Allow-Origin: *' });
    if (h['x-powered-by']) findings.push({ level: 'warn', msg: `Server fingerprint exposed: X-Powered-By: ${h['x-powered-by']}` });
    if (res && res.body && /"(password|secret|private_key|api_key)"\s*:/i.test(res.body)) findings.push({ level: 'warn', msg: 'Potential sensitive key name in response body' });
    if (!findings.length) findings.push({ level: 'ok', msg: 'No common header/leak issues detected.' });
    return findings;
  }

  function computeLineDiff(prevStr, curStr) {
    const a = prevStr ? String(prevStr).split('\n').slice(0, 300) : [];
    const b = curStr ? String(curStr).split('\n').slice(0, 300) : [];
    const out = [];
    const max = Math.max(a.length, b.length);
    for (let i = 0; i < max; i++) {
      if (a[i] === b[i]) { if (a[i] !== undefined) out.push(`  ${a[i]}`); }
      else {
        if (a[i] !== undefined) out.push(`- ${a[i]}`);
        if (b[i] !== undefined) out.push(`+ ${b[i]}`);
      }
    }
    return out.join('\n') || '(no changes)';
  }

  function renderSavedExamples({ examples = [], onLoad, onDelete }) {
    const { el, Pill, Button } = window.UI;
    if (!examples.length) return el('div', { class: 'lerd-empty' }, 'No saved response examples yet. Click "Save Example" after sending a request.');
    return el('div', { class: 'apiman-stack-sm' }, ...examples.map((ex) => {
      const tone = ex.status >= 200 && ex.status < 300 ? 'ok' : ex.status >= 400 ? 'bad' : 'warn';
      return el('div', { class: 'apiman-code-block apiman-stack-sm' },
        el('div', { class: 'apiman-bar-between' },
          el('div', { class: 'apiman-row' },
            Pill({ text: `${ex.status} ${ex.statusText || ''}`.trim(), tone, mono: true }),
            el('strong', {}, ex.name || 'Saved Response'),
            ex.durationMs ? el('span', { class: 'lerd-muted lerd-mono' }, `${ex.durationMs}ms`) : null
          ),
          el('div', { class: 'apiman-row' },
            onLoad ? Button({ icon: 'play', label: 'Inspect', size: 'xs', onClick: () => onLoad(ex) }) : null,
            onDelete ? Button({ icon: 'trash', size: 'xs', variant: 'ghost', title: 'Delete example', onClick: () => onDelete(ex.id) }) : null
          )
        ),
        el('pre', { class: 'apiman-pre lerd-mono' }, String(ex.body || '').slice(0, 600))
      );
    }));
  }

  window.UI.ResponseExtras = { auditSecurity, computeLineDiff, renderSavedExamples };
})();