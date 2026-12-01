window.UI.Select = function Select({ options, value, className = '', title = '', ariaLabel = '', onChange }) {
  return window.UI.el('select', {
    class: className || undefined,
    title: title || undefined,
    'aria-label': ariaLabel || title || undefined,
    onChange: (e) => onChange(e.target.value)
  },
    options.map((o) => {
      const val = typeof o === 'string' ? o : o.value;
      const lbl = typeof o === 'string' ? o : o.label;
      return window.UI.el('option', { value: val, selected: val === value }, lbl);
    })
  );
};
