window.UI.Input = function Input({
  value = '',
  placeholder = '',
  type = 'text',
  mono = false,
  grow = false,
  list = '',
  className = '',
  ariaLabel = '',
  onInput,
  onChange,
  onKeyDown
}) {
  const cls = [grow ? 'apiman-grow' : '', mono ? 'lerd-mono' : '', className].filter(Boolean).join(' ');
  return window.UI.el('input', {
    type,
    class: cls,
    placeholder,
    value,
    list: list || undefined,
    'aria-label': ariaLabel || placeholder || undefined,
    onInput,
    onChange,
    onKeyDown
  });
};

window.UI.Textarea = function Textarea({
  value = '',
  placeholder = '',
  mono = true,
  wrap = true,
  className = '',
  onInput,
  onKeyDown
}) {
  const cls = ['apiman-code', mono ? 'lerd-mono' : '', wrap ? '' : 'apiman-nowrap', className].filter(Boolean).join(' ');
  return window.UI.el('textarea', {
    class: cls,
    placeholder,
    spellcheck: 'false',
    onInput,
    onKeyDown
  }, value);
};
