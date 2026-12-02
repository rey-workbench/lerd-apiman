window.UI.CollectionModal = function CollectionModal({
  title = '',
  subtitle = '',
  fieldLabel = 'Collection Name',
  placeholder = 'e.g. Auth & Users',
  initialName = '',
  isRename = false,
  onSubmit
}) {
  const { el, Input, Dialog } = window.UI;
  let name = initialName;
  const nameInput = Input({ value: name, placeholder, onInput: (e) => { name = e.target.value; } });
  const body = el('div', { class: 'apiman-field' },
    el('label', { class: 'lerd-label' }, fieldLabel),
    nameInput
  );

  Dialog({
    title: title || (isRename ? 'Rename Collection' : 'New Collection'),
    subtitle,
    content: body,
    actions: [{
      label: isRename ? 'Save Name' : 'Create',
      primary: true,
      onClick: async (dlg) => {
        if (!name.trim()) return window.UI.Spotlight.show({ target: nameInput, title: `${fieldLabel} is required`, message: `Enter a ${fieldLabel.toLowerCase()} before continuing.` });
        await onSubmit(name.trim());
        dlg.close();
      }
    }]
  });
};
