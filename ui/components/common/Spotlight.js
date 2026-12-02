(() => {
  window.UI = window.UI || {};
  let active = null;

  function clear() {
    if (!active) return;
    active.cleanup();
    active = null;
  }

  function show({ target, selector, title = 'Check this field', message = '', hint = '' }) {
    clear();
    const { el, Icon, Button } = window.UI;
    const node = target instanceof HTMLElement ? target : (selector ? document.querySelector(selector) : null);
    if (!node) return false;

    node.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
    const mount = node.closest('dialog') || document.body;

    const backdrop = el('div', { class: 'apiman-spot-backdrop', onClick: clear });
    const ring = el('div', { class: 'apiman-spot-ring', 'aria-hidden': 'true' });
    const tip = el('div', { class: 'apiman-spot-tip', role: 'alertdialog', 'aria-live': 'assertive' },
      el('div', { class: 'apiman-spot-head' },
        el('div', { class: 'apiman-row apiman-nowrap' },
          el('span', { class: 'apiman-spot-badge' }, Icon('alert', 13)),
          el('strong', { class: 'apiman-spot-title' }, title)
        ),
        Button({ icon: 'close', variant: 'ghost', size: 'xs', title: 'Dismiss (Esc)', onClick: clear })
      ),
      message ? el('p', { class: 'apiman-spot-msg' }, message) : null,
      hint ? el('p', { class: 'apiman-spot-hint lerd-mono' }, hint) : null,
      el('div', { class: 'apiman-spot-foot' },
        Button({ label: 'Got it', size: 'xs', primary: true, onClick: clear })
      )
    );

    const position = () => {
      if (!node.isConnected) return clear();
      const r = node.getBoundingClientRect();
      const pad = 4;
      ring.style.left = `${Math.max(2, r.left - pad)}px`;
      ring.style.top = `${Math.max(2, r.top - pad)}px`;
      ring.style.width = `${r.width + pad * 2}px`;
      ring.style.height = `${r.height + pad * 2}px`;

      const tipW = tip.offsetWidth || 300;
      const tipH = tip.offsetHeight || 110;
      const spaceBelow = window.innerHeight - r.bottom - 14;
      const placeAbove = spaceBelow < tipH && r.top > tipH + 14;
      const left = Math.max(10, Math.min(window.innerWidth - tipW - 10, r.left));
      const top = placeAbove ? Math.max(10, r.top - tipH - 12) : Math.min(window.innerHeight - tipH - 10, r.bottom + 12);
      const arrowX = Math.max(16, Math.min(tipW - 22, r.left + Math.min(r.width / 2, 48) - left));

      tip.classList.toggle('is-above', placeAbove);
      tip.style.left = `${left}px`;
      tip.style.top = `${top}px`;
      tip.style.setProperty('--spot-arrow-x', `${arrowX}px`);
    };

    mount.appendChild(backdrop);
    mount.appendChild(ring);
    mount.appendChild(tip);
    node.classList.add('apiman-spot-focus');
    position();
    requestAnimationFrame(position);

    const focusEl = node.matches('input,textarea,select,button,[tabindex]') ? node : node.querySelector('input,textarea,select,button,[tabindex]');
    if (focusEl && typeof focusEl.focus === 'function') focusEl.focus({ preventScroll: true });

    const onKey = (e) => { if (e.key === 'Escape') clear(); };
    const onFix = () => clear();
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, true);
    document.addEventListener('keydown', onKey);
    node.addEventListener('input', onFix, { once: true });
    node.addEventListener('change', onFix, { once: true });

    active = {
      cleanup: () => {
        node.classList.remove('apiman-spot-focus');
        backdrop.remove();
        ring.remove();
        tip.remove();
        window.removeEventListener('resize', position);
        window.removeEventListener('scroll', position, true);
        document.removeEventListener('keydown', onKey);
        node.removeEventListener('input', onFix);
        node.removeEventListener('change', onFix);
      }
    };
    return true;
  }

  window.UI.Spotlight = { show, clear };
})();
