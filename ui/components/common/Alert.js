window.UI.Alert = function Alert({ message, tone = 'bad', title = '', onClose }) {
  const { el, Pill, Icon, Button } = window.UI;
  if (!message) return null;
  const iconName = tone === 'ok' ? 'check' : tone === 'warn' ? 'alert' : 'info';
  return el('div', { class: `apiman-banner is-${tone}`, role: 'status' },
    Icon(iconName, 14),
    title ? Pill({ text: title, tone }) : null,
    el('span', { class: 'apiman-grow lerd-mono apiman-banner-msg' }, message),
    onClose ? Button({ icon: 'close', variant: 'ghost', size: 'xs', title: 'Dismiss', onClick: onClose }) : null
  );
};
