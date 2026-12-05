window.UI.LocalConnectModal = function LocalConnectModal({ onUseUrl, onDiscover }) {
  const { el, Button, Pill, Dialog } = window.UI;
  const wrap = el('div', { class: 'apiman-stack' }, el('div', { class: 'lerd-muted' }, 'Loading local Lerd sites and services...'));

  const dlg = Dialog({ title: 'Connect to Local Lerd', subtitle: 'Target any PHP, Go, Rust, Python, Node, or custom container site.', wide: true, content: wrap, actions: [] });

  window.UI.api('lerd', 'GET').then((data) => {
    wrap.innerHTML = '';
    const sites = data.sites || [];
    const services = data.services || [];
    wrap.appendChild(el('div', { class: 'lerd-label' }, `Local Sites (${sites.length})`));
    if (!sites.length) {
      wrap.appendChild(el('div', { class: 'lerd-empty' }, data.available ? 'No sites registered in Lerd.' : 'Lerd API unavailable in standalone mode.'));
    } else {
      for (const s of sites) {
        const origin = `${s.secured ? 'https' : 'http'}://${s.domain}`;
        wrap.appendChild(el('div', { class: 'apiman-bar-between' },
          el('div', { class: 'apiman-row' }, el('strong', {}, s.name), Pill({ text: s.framework || 'custom', tone: 'accent', mono: true }), el('span', { class: 'lerd-muted lerd-mono' }, origin)),
          el('div', { class: 'apiman-row' },
            Button({ label: 'Use URL', size: 'xs', onClick: () => { onUseUrl(`${origin}/api`, s); dlg.close(); } }),
            Button({ label: 'Discover OpenAPI', size: 'xs', primary: true, onClick: () => { onDiscover(origin, s.name); dlg.close(); } })
          )
        ));
      }
    }
    if (services.length) {
      wrap.appendChild(el('div', { class: 'lerd-label' }, `Services (${services.length})`));
      for (const svc of services) {
        wrap.appendChild(el('div', { class: 'apiman-bar-between' },
          el('div', { class: 'apiman-row' }, el('strong', {}, svc.name), Pill({ text: svc.running ? 'running' : 'stopped', tone: svc.running ? 'ok' : 'warn' })),
          svc.port ? Button({ label: `http://127.0.0.1:${svc.port}`, size: 'xs', onClick: () => { onUseUrl(`http://127.0.0.1:${svc.port}`, svc); dlg.close(); } }) : null
        ));
      }
    }
  }).catch((err) => { wrap.innerHTML = ''; wrap.appendChild(el('div', { class: 'lerd-empty' }, err.message)); });
};