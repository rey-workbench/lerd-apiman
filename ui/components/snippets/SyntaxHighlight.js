(() => {
  window.UI = window.UI || {};

  const esc = (s) => window.UI.escapeHtml(s);

  const HLJS_LANG = {
    curl: 'bash', httpie: 'bash', wget: 'bash', powershell: 'bash',
    fetch: 'javascript', axios: 'javascript', deno: 'typescript', bun: 'typescript',
    laravel: 'php', php_guzzle: 'php', php_curl: 'php',
    python_requests: 'python', python_httpx: 'python',
    go: 'go', rust: 'rust', dart_http: 'java', dart_dio: 'java',
    ruby: 'ruby', java: 'java', kotlin: 'kotlin', csharp: 'csharp',
    swift: 'swift', elixir: 'ruby', c_libcurl: 'c', zig: 'rust'
  };

  function syncTheme() {
    if (typeof document === 'undefined' || !document.body || !window.getComputedStyle) return;
    const fg = getComputedStyle(document.body).color || '';
    const m = fg.match(/\d+/g);
    if (!m || m.length < 3) return;
    const lum = 0.299 * Number(m[0]) + 0.587 * Number(m[1]) + 0.114 * Number(m[2]);
    document.documentElement.dataset.apimanTheme = lum < 128 ? 'light' : 'dark';
  }

  window.UI.highlightSnippet = function highlightSnippet(code, lang = 'curl') {
    syncTheme();
    const src = String(code || '');
    const hljs = window.hljs;
    if (!hljs) return esc(src);
    const target = HLJS_LANG[lang] || 'plaintext';
    try {
      return hljs.getLanguage(target)
        ? hljs.highlight(src, { language: target, ignoreIllegals: true }).value
        : hljs.highlightAuto(src).value;
    } catch {
      return esc(src);
    }
  };
})();
