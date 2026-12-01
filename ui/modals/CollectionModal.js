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
  const body = el('div', { class: 'apiman-field' },
    el('label', { class: 'lerd-label' }, fieldLabel),
    Input({ value: name, placeholder, onInput: (e) => { name = e.target.value; } })
  );

  Dialog({
    title: title || (isRename ? 'Rename Collection' : 'New Collection'),
    subtitle,
    content: body,
    actions: [{
      label: isRename ? 'Save Name' : 'Create',
      primary: true,
      onClick: async (dlg) => {
        if (!name.trim()) return;
        await onSubmit(name.trim());
        dlg.close();
      }
    }]
  });
};
