(() => {
  window.UI.Dialog = function Dialog({ title, subtitle = '', content, actions = [], wide = false }) {
    const { el, Button } = window.UI;
    const dlg = el('dialog', { class: wide ? 'apiman-dialog-wide' : '' },
      el('div', { class: 'apiman-stack apiman-dialog-body' },
        el('div', { class: 'apiman-dialog-head' },
          el('div', {},
            el('h3', {}, title),
            subtitle ? el('div', { class: 'lerd-muted' }, subtitle) : null
          ),
          Button({ icon: 'close', variant: 'ghost', size: 'xs', title: 'Close', onClick: () => dlg.close() })
        ),
        content,
        el('div', { class: 'lerd-toolbar apiman-dialog-actions' },
          Button({ label: 'Cancel', onClick: () => dlg.close() }),
          ...actions.map((a) => Button({
            label: a.label,
            icon: a.icon,
            primary: a.primary,
            variant: a.danger ? 'danger' : (a.primary ? 'primary' : 'default'),
            onClick: () => a.onClick(dlg)
          }))
        )
      )
    );
    dlg.addEventListener('close', () => dlg.remove());
    document.body.appendChild(dlg);
    dlg.showModal();
    return dlg;
  };

  window.UI.ConfirmDialog = function ConfirmDialog({ title, message, confirmLabel = 'Confirm', danger = true, onConfirm }) {
    const { el, Dialog } = window.UI;
    Dialog({
      title,
      content: el('p', {}, message),
      actions: [{
        label: confirmLabel,
        danger,
        primary: !danger,
        onClick: async (dlg) => {
          await onConfirm();
          dlg.close();
        }
      }]
    });
  };
})();
