(() => {
  window.UI = window.UI || {};

  function renderHighlightedText(container, text, query) {
    const q = (query || '').toLowerCase();
    if (!q) {
      container.appendChild(document.createTextNode(text));
      return 0;
    }
    const lower = text.toLowerCase();
    let idx = 0;
    let count = 0;
    while (idx < text.length) {
      const hit = lower.indexOf(q, idx);
      if (hit === -1) {
        container.appendChild(document.createTextNode(text.slice(idx)));
        break;
      }
      if (hit > idx) container.appendChild(document.createTextNode(text.slice(idx, hit)));
      const mark = document.createElement('mark');
      mark.className = 'apiman-mark';
      mark.textContent = text.slice(hit, hit + q.length);
      container.appendChild(mark);
      count++;
      idx = hit + q.length;
    }
    return count;
  }

  function renderJsonTokens(pre, text, query) {
    const tokenRe = /("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g;
    let last = 0;
    let matchCount = 0;
    let m;
    while ((m = tokenRe.exec(text)) !== null) {
      if (m.index > last) matchCount += renderHighlightedText(pre, text.slice(last, m.index), query);
      const tok = m[0];
      let cls = 'apiman-tok-num';
      if (tok.startsWith('"')) cls = m[2] ? 'apiman-tok-key' : 'apiman-tok-str';
      else if (tok === 'true' || tok === 'false') cls = 'apiman-tok-bool';
      else if (tok === 'null') cls = 'apiman-tok-null';
      const span = document.createElement('span');
      span.className = cls;
      matchCount += renderHighlightedText(span, tok, query);
      pre.appendChild(span);
      last = tokenRe.lastIndex;
    }
    if (last < text.length) matchCount += renderHighlightedText(pre, text.slice(last), query);
    return matchCount;
  }

  window.UI.JsonHighlight = { renderHighlightedText, renderJsonTokens };
})();
