(() => {
  const TARGETS = [
    { value: 'curl', label: 'cURL' }, { value: 'httpie', label: 'HTTPie' }, { value: 'wget', label: 'Wget' }, { value: 'powershell', label: 'PowerShell' },
    { value: 'fetch', label: 'JavaScript (fetch)' }, { value: 'axios', label: 'Axios' }, { value: 'deno', label: 'Deno' }, { value: 'bun', label: 'Bun' },
    { value: 'laravel', label: 'PHP (Laravel Http)' }, { value: 'php_guzzle', label: 'PHP (Guzzle)' }, { value: 'php_curl', label: 'PHP (cURL)' },
    { value: 'go', label: 'Go (net/http)' }, { value: 'rust', label: 'Rust (reqwest)' },
    { value: 'python_requests', label: 'Python (requests)' }, { value: 'python_httpx', label: 'Python (httpx)' },
    { value: 'dart_http', label: 'Dart (http)' }, { value: 'dart_dio', label: 'Dart / Flutter (dio)' },
    { value: 'ruby', label: 'Ruby (Net::HTTP)' }, { value: 'java', label: 'Java (HttpClient)' }, { value: 'kotlin', label: 'Kotlin (OkHttp)' },
    { value: 'csharp', label: 'C# (HttpClient)' }, { value: 'swift', label: 'Swift (URLSession)' },
    { value: 'elixir', label: 'Elixir (Req)' }, { value: 'c_libcurl', label: 'C (libcurl)' }, { value: 'zig', label: 'Zig (std.http)' }
  ];

  let lastLang = 'curl';

  window.UI.CodeSnippets = function CodeSnippets({ req, vars, lang, onSelectLang }) {
    const { el, Select, Button, copyText } = window.UI;
    let current = lang || lastLang;
    let copied = false;
    const wrap = el('div', { class: 'apiman-stack' });

    const render = () => {
      wrap.innerHTML = '';
      const code = window.UI.generateSnippet(current, req, vars);
      wrap.appendChild(el('div', { class: 'apiman-bar-between' },
        Select({
          options: TARGETS,
          value: current,
          onChange: (v) => {
            current = v;
            lastLang = v;
            if (onSelectLang) onSelectLang(v);
            render();
          }
        }),
        Button({
          icon: copied ? 'check' : 'copy',
          label: copied ? 'Copied' : 'Copy Snippet',
          size: 'xs',
          onClick: async () => {
            if (await copyText(code)) { copied = true; render(); setTimeout(() => { copied = false; render(); }, 1200); }
          }
        })
      ));
      const pre = el('pre', { class: 'lerd-pre apiman-code hljs apiman-snippet-pre' });
      pre.innerHTML = window.UI.highlightSnippet ? window.UI.highlightSnippet(code, current) : window.UI.escapeHtml(code);
      wrap.appendChild(pre);
    };

    render();
    return wrap;
  };
})();
