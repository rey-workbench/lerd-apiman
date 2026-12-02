window.UI.Button = function Button({
  label = '',
  icon = '',
  variant = 'default',
  primary = false,
  active = false,
  size = 'md',
  shortcut = '',
  disabled = false,
  title = '',
  className = '',
  onClick
}) {
  const { el, Icon } = window.UI;
  const v = primary ? 'primary' : variant;
  const cls = [
    'apiman-btn',
    v === 'primary' ? 'primary' : '',
    v === 'danger' ? 'danger' : '',
    v === 'ghost' ? 'apiman-btn-ghost' : '',
    size === 'xs' ? 'apiman-btn-xs' : size === 'sm' ? 'apiman-btn-sm' : '',
    active ? 'is-active' : '',
    !label && icon ? 'apiman-btn-icon' : '',
    className
  ].filter(Boolean).join(' ');

  return el('button', {
    type: 'button',
    class: cls,
    disabled,
    title: title || label,
    'aria-pressed': active ? 'true' : undefined,
    onClick
  },
    icon ? Icon(icon, size === 'xs' ? 12 : 14) : null,
    label ? el('span', {}, label) : null,
    shortcut ? el('kbd', { class: 'apiman-kbd' }, shortcut) : null
  );
};
