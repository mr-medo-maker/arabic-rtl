// Faithful port of Claude Code 2.1.346's markdown direction pass (webview/index.js: cie/tze/TB/eze).
(function () {
  var RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/, LISTS = { BLOCKQUOTE: 1, OL: 1, UL: 1 }, CELL = /^(?:P|H[1-6]|LI|T[DH])$/;
  function kids(e) { return Array.from(e.children); }
  function CB(e) {
    if (e.nodeType === 3) return e.nodeValue;
    if (e.nodeType !== 1 || e.tagName === 'CODE') return '';
    var li = e.tagName === 'LI';
    return Array.from(e.childNodes).map(function (n) { return li && n.nodeType === 1 && LISTS[n.tagName] ? '' : CB(n); }).join('');
  }
  function firstRtl(s) { var m = /\p{L}/u.exec(s); return RTL.test(m ? m[0] : ''); }
  function isRtl(s) { if (!RTL.test(s)) return false; var w = s.match(/\p{L}[\p{L}\p{M}\u200c]*/gu) || []; return firstRtl(s) || w.filter(function (x) { return RTL.test(x); }).length * 2 > w.length; }
  function TB(els) { var t = els.map(CB).filter(function (n) { return /\p{L}/u.test(n); }); return t.filter(isRtl).length * 2 > t.length ? 'rtl' : 'ltr'; }
  function cie(e, t) {
    if (e.tagName === 'TABLE') {
      var rows = kids(e).flatMap(kids).map(kids);
      e.setAttribute('dir', TB(rows.find(function (r) { return r.some(function (c) { return /\p{L}/u.test(CB(c)); }); }) || []));
      return t;
    }
    if (CELL.test(e.tagName)) { var n = CB(e); if (isRtl(n) && !firstRtl(n) && t !== 'ltr') e.setAttribute('dir', 'rtl'); return t; }
    if (!t && LISTS[e.tagName]) { var d = TB(kids(e).filter(function (x) { return x.tagName !== 'STRONG'; })); e.setAttribute('dir', d); return d; }
    return t;
  }
  function tze(e, t) { kids(e).forEach(function (n) { tze(n, cie(n, t)); }); }
  document.querySelectorAll('[data-md]').forEach(function (r) { tze(r); });
})();
