window.UI = window.UI || {};

window.UI.el = function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
    else node.setAttribute(k, v === true ? '' : String(v));
  }
  for (const ch of children.flat(Infinity)) {
    if (ch === undefined || ch === null || ch === false) continue;
    node.appendChild(typeof ch === 'string' || typeof ch === 'number' ? document.createTextNode(String(ch)) : ch);
  }
  return node;
};

window.UI.escapeHtml = (s) => String(s || '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

window.UI.decodeBase64Text = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));

window.UI.formatBytes = (bytes) => {
  const n = Number(bytes || 0);
  return n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(2)} MB`;
};

window.UI.interpolate = function interpolate(str, vars = {}) {
  return (typeof str === 'string' && str.includes('{{'))
    ? str.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (m, k) => (Object.prototype.hasOwnProperty.call(vars, k) ? String(vars[k]) : m))
    : (str || '');
};

window.UI.evalJsonPath = function evalJsonPath(bodyStr, expr) {
  try {
    let cur = JSON.parse(bodyStr || 'null');
    for (const p of String(expr || '').replace(/^\$\.?/, '').replace(/\[(\d+)\]/g, '.$1').split('.').filter(Boolean)) {
      if (cur === null || cur === undefined || !Object.hasOwn(cur, p)) return undefined;
      cur = cur[p];
    }
    return cur === undefined ? undefined : JSON.stringify(cur, null, 2);
  } catch { return undefined; }
};
