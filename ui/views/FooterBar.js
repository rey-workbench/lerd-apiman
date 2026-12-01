window.UI.FooterBar = function FooterBar({ prefs, onResetHeight }) {
  const { el } = window.UI;
  const heightHandle = el('div', {
    class: 'apiman-height-grip',
    title: 'Drag bottom edge to adjust window height (double-click for Auto)',
    onDblclick: onResetHeight
  }, el('span', { class: 'apiman-grip-bar' }));

  const footer = el('footer', { class: 'apiman-footer' },
    el('div', { class: 'apiman-row' },
      el('span', { class: 'lerd-muted lerd-mono' }, `${prefs.layout === 'horizontal' ? 'Split H' : 'Split V'} · ${prefs.windowHeight ? `${prefs.windowHeight}px` : 'Auto H'}`),
      el('span', { class: 'lerd-muted apiman-hide-sm' }, 'Ctrl+Enter Send · Ctrl+S Save · Ctrl+B Sidebar · Ctrl+\\ Flip')
    ),
    heightHandle
  );

  return { footer, heightHandle };
};
