(() => {
  const METHOD_TONES = {
    GET: 'ok',
    HEAD: 'ok',
    OPTIONS: 'ok',
    POST: 'accent',
    PUT: 'warn',
    PATCH: 'warn',
    DELETE: 'bad',
    GQL: 'accent',
    GRAPHQL: 'accent',
    WS: 'warn',
    GRPC: 'accent'
  };

  window.UI.methodTone = function methodTone(methodOrProto) {
    return METHOD_TONES[String(methodOrProto || '').toUpperCase()] || 'accent';
  };

  window.UI.Pill = function Pill({ text, tone = '', mono = false, className = '' }) {
    const cls = ['lerd-pill', tone, mono ? 'lerd-mono apiman-pill-mono' : '', className].filter(Boolean).join(' ');
    return window.UI.el('span', { class: cls }, text);
  };
})();
