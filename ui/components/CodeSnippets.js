window.UI.CodeSnippets = function CodeSnippets({ req, vars = {} }) {
  const { el, Button, copyText, generateSnippet } = window.UI;
  let lang = 'curl';
  let copied = false;
  const wrap = el('div', { class: 'apiman-stack' });

  const render = () => {
    wrap.innerHTML = '';
    const code = generateSnippet(lang, req, vars);
    wrap.appendChild(el('div', { class: 'apiman-bar-between' },
      el('div', { class: 'apiman-segmented' },
        ['curl', 'fetch', 'laravel'].map((l) => el('button', {
          type: 'button',
          class: `apiman-seg-btn${lang === l ? ' is-active' : ''}`,
          onClick: () => { lang = l; copied = false; render(); }
        }, l === 'curl' ? 'cURL' : l === 'fetch' ? 'Fetch (JS)' : 'Laravel Http'))
      ),
      Button({
        icon: copied ? 'check' : 'copy',
        label: copied ? 'Copied' : 'Copy',
        size: 'sm',
        onClick: async () => {
          if (await copyText(code)) {
            copied = true;
            render();
            setTimeout(() => { copied = false; render(); }, 1500);
          }
        }
      })
    ));
    wrap.appendChild(el('pre', { class: 'lerd-mono apiman-pre apiman-code-block' }, code));
  };

  render();
  return wrap;
};
