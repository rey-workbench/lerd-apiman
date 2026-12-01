(() => {
  window.UI = window.UI || {};

  function applyWindowVars(win, prefs) {
    if (!win) return;
    win.style.setProperty('--apiman-sidebar-w', `${prefs.sidebarWidth}px`);
    win.style.setProperty('--apiman-split', `${prefs.splitRatio}%`);
    win.style.setProperty('--apiman-font-size', `${prefs.fontSize}px`);
    if (prefs.windowHeight > 0) win.style.setProperty('--apiman-win-h', `${prefs.windowHeight}px`);
    else win.style.removeProperty('--apiman-win-h');
  }

  function attachDrag(handle, onMove, onEnd) {
    handle.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      handle.setPointerCapture(e.pointerId);
      handle.classList.add('is-dragging');
      const startX = e.clientX;
      const startY = e.clientY;
      const move = (ev) => onMove(ev.clientX - startX, ev.clientY - startY, ev);
      const up = (ev) => {
        handle.classList.remove('is-dragging');
        handle.removeEventListener('pointermove', move);
        handle.removeEventListener('pointerup', up);
        handle.removeEventListener('pointercancel', up);
        onEnd(ev.clientX - startX, ev.clientY - startY);
      };
      handle.addEventListener('pointermove', move);
      handle.addEventListener('pointerup', up);
      handle.addEventListener('pointercancel', up);
    });
  }

  window.UI.WindowController = function WindowController({ root, state, persistPrefs, render, sendActive, saveActive }) {
    function bindResizers({ win, panes, footer, sidebarSplitter, paneSplitter, heightHandle }) {
      let sidebarOrigin = state.prefs.sidebarWidth;
      sidebarSplitter.addEventListener('pointerdown', () => { sidebarOrigin = state.prefs.sidebarWidth; });
      attachDrag(sidebarSplitter, (dx) => {
        const sign = state.prefs.sidebarSide === 'right' ? -1 : 1;
        const nextW = Math.min(520, Math.max(200, Math.round(sidebarOrigin + dx * sign)));
        state.prefs.sidebarWidth = nextW;
        win.style.setProperty('--apiman-sidebar-w', `${nextW}px`);
      }, () => persistPrefs({ sidebarWidth: state.prefs.sidebarWidth }));

      let splitOrigin = state.prefs.splitRatio;
      paneSplitter.addEventListener('pointerdown', () => { splitOrigin = state.prefs.splitRatio; });
      attachDrag(paneSplitter, (dx, dy) => {
        const rect = panes.getBoundingClientRect();
        const isHoriz = state.prefs.layout === 'horizontal';
        const total = isHoriz ? rect.width : rect.height;
        if (!total) return;
        const pct = Math.min(78, Math.max(22, Math.round((((splitOrigin / 100) * total) + (isHoriz ? dx : dy)) / total * 100)));
        state.prefs.splitRatio = pct;
        win.style.setProperty('--apiman-split', `${pct}%`);
      }, () => persistPrefs({ splitRatio: state.prefs.splitRatio }));

      let heightOrigin = state.prefs.windowHeight || win.getBoundingClientRect().height || 680;
      heightHandle.addEventListener('pointerdown', () => {
        heightOrigin = state.prefs.windowHeight || win.getBoundingClientRect().height || 680;
      });
      attachDrag(heightHandle, (_dx, dy) => {
        const nextH = Math.min(1400, Math.max(420, Math.round(heightOrigin + dy)));
        state.prefs.windowHeight = nextH;
        win.style.setProperty('--apiman-win-h', `${nextH}px`);
        const lbl = footer.querySelector('.lerd-mono');
        if (lbl) lbl.textContent = `${state.prefs.layout === 'horizontal' ? 'Split H' : 'Split V'} · ${nextH}px`;
      }, () => persistPrefs({ windowHeight: state.prefs.windowHeight }));
    }

    function bindShortcuts() {
      window.addEventListener('keydown', (e) => {
        const mod = e.ctrlKey || e.metaKey;
        if (mod && e.key === 'Enter') { e.preventDefault(); sendActive(); }
        else if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); saveActive(); }
        else if (mod && e.key.toLowerCase() === 'k') {
          e.preventDefault();
          if (!state.prefs.sidebarOpen) { state.prefs.sidebarOpen = true; render(); }
          const inp = root.querySelector('.apiman-search-input');
          if (inp) inp.focus();
        } else if (mod && e.key.toLowerCase() === 'b') {
          e.preventDefault();
          persistPrefs({ sidebarOpen: !state.prefs.sidebarOpen });
          render();
        } else if (mod && e.key === '\\') {
          e.preventDefault();
          persistPrefs({ layout: state.prefs.layout === 'horizontal' ? 'vertical' : 'horizontal' });
          render();
        } else if (e.key === 'Escape' && state.maximizedPane) {
          state.maximizedPane = '';
          render();
        }
      });
    }

    return { applyWindowVars: (win) => applyWindowVars(win, state.prefs), bindResizers, bindShortcuts };
  };
})();
