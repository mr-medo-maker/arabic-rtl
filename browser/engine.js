/* Arabic RTL engine — decides direction per paragraph by content, not by first letter.
 * Never edits text nodes (safe with React streaming, copy/paste stays clean):
 * it only sets dir / data-* attributes and a stylesheet. */
(function () {
  'use strict';
  if (window.__arbBidiLoaded) return;
  window.__arbBidiLoaded = true;

  var RTL_RE = /[֐-ࣿיִ-﷿ﹰ-﻿]/g;
  var LTR_RE = /[A-Za-zÀ-ɏͰ-ϿЀ-ӿ]/g;
  var BLOCK = { P: 1, LI: 1, H1: 1, H2: 1, H3: 1, H4: 1, H5: 1, H6: 1, BLOCKQUOTE: 1, TD: 1, TH: 1, DT: 1, DD: 1, SUMMARY: 1, FIGCAPTION: 1, CAPTION: 1 };
  var CONTAINER = { UL: 1, OL: 1, TABLE: 1 };
  var MIRROR = { UL: 1, OL: 1, BLOCKQUOTE: 1 };
  var INLINE = { SPAN: 1, A: 1, B: 1, I: 1, EM: 1, STRONG: 1, CODE: 1, BDI: 1, BDO: 1, BR: 1, KBD: 1, SMALL: 1, SUB: 1, SUP: 1, MARK: 1, U: 1, S: 1, DEL: 1, INS: 1, ABBR: 1, Q: 1, IMG: 1, WBR: 1, SAMP: 1, VAR: 1, TIME: 1 };
  var SKIP = 'pre,code,kbd,samp,.monaco-editor,.CodeMirror,.cm-editor,.ace_editor,.katex,math,svg,style,script,[data-code],[class*="codeBlockWrapper_"],[data-arb-skip]';
  var KEY = 'arbBidi';
  var RATIO = 3; // RTL if arabic words * RATIO >= english words (≈ 25%+ of the words), or it starts in Arabic

  var CFG = window.__arbBidiConfig || {};
  var WEB = !!CFG.web; // browser mode: no in-page button, leave non-Arabic pages untouched
  var RTL_ONE = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;
  var enabled = true;
  if (typeof CFG.enabled === 'boolean') enabled = CFG.enabled;
  else { try { enabled = localStorage.getItem(KEY) !== 'off'; } catch (e) {} }

  /* ---------- styles ---------- */
  var BIDI_CSS = [
    '[data-arb-dir]{unicode-bidi:isolate!important}',
    /* empty prompt box (no letters yet): the caret starts on the right; the first letter typed takes over */
    '[data-arb-base="rtl"]:not([data-arb-dir]){direction:rtl!important;unicode-bidi:isolate!important}',
    '[data-arb-dir="rtl"]{direction:rtl!important}',
    '[data-arb-dir="rtl"]:not([data-arb-inline]){text-align:right!important}',
    '[data-arb-dir="ltr"]{direction:ltr!important}',
    '[data-arb-dir="rtl"] [data-arb-dir="ltr"]:not([data-arb-inline]){text-align:left!important}',
    'pre:not([dir]){direction:ltr!important;text-align:left!important;unicode-bidi:isolate!important}',
    ':not(pre)>code,kbd,samp{direction:ltr!important;unicode-bidi:isolate!important}',
    'table[data-arb-dir="rtl"] th,table[data-arb-dir="rtl"] td{text-align:right}'
  ].concat(WEB ? [
    /* website editors (LinkedIn, Quill, ProseMirror…) own their DOM: never write into them, style only.
       Each paragraph takes the direction of its own first letter. */
    '[contenteditable]:not([contenteditable="false"]) :is(p,div,li,h1,h2,h3,h4,blockquote),[contenteditable]:not([contenteditable="false"]):not(:has(p,div,li)){unicode-bidi:plaintext!important;text-align:start!important}'
  ] : []).join('\n');
  var UI_CSS = [
    /* the button itself carries the state: gray = natural view, orange = Arabic RTL */
    '#arb-bidi-toggle{position:relative;flex-shrink:0;align-self:center;width:20px;height:20px;margin:0 2px;padding:0;border:none;border-radius:4px;',
    'background:#8a8a8e;color:#fff;font:600 12px/20px var(--vscode-font-family,system-ui);',
    'text-align:center;cursor:pointer;transition:background .15s,filter .15s}',
    '#arb-bidi-toggle[aria-pressed="true"]{background:var(--app-claude-orange,#d97757)}',
    '#arb-bidi-toggle:hover{filter:brightness(1.15)}',
    '#arb-bidi-toggle:focus-visible{outline:2px solid var(--vscode-focusBorder,#d97757);outline-offset:1px}',
    '#arb-bidi-toggle[data-health="bad"]::after{content:"";position:absolute;top:-3px;right:-3px;width:8px;height:8px;border-radius:50%;background:#e5484d;box-shadow:0 0 0 2px var(--vscode-sideBar-background,#1e1e1e)}',
    '#arb-bidi-toggle[data-pos="float"]{position:fixed;top:6px;right:6px;z-index:2147483000}',
    '#arb-bidi-wrap{display:flex;justify-content:flex-end;padding:0 8px}',
    '#arb-bidi-alert{position:fixed;top:8px;left:8px;right:8px;z-index:2147483001;display:flex;gap:8px;align-items:flex-start;direction:rtl;text-align:right;',
    'padding:8px 10px;border-radius:6px;background:var(--vscode-inputValidation-warningBackground,#352a05);color:var(--vscode-foreground,#eee);',
    'border:1px solid var(--vscode-inputValidation-warningBorder,#b89500);font:12px/1.6 var(--vscode-font-family,system-ui);box-shadow:0 4px 14px rgba(0,0,0,.35)}',
    '#arb-bidi-alert button{flex-shrink:0;border:none;background:transparent;color:inherit;font:16px/1 system-ui;cursor:pointer;padding:0 2px}'
  ].join('');

  function makeSheet(css) {
    try {
      var s = new CSSStyleSheet();
      s.replaceSync(css);
      document.adoptedStyleSheets = document.adoptedStyleSheets.concat([s]);
      return { set: function (on) { s.disabled = !on; }, css: function (c) { s.replaceSync(c); } };
    } catch (e) {
      var el = document.createElement('style');
      el.setAttribute('data-arb-skip', '');
      el.textContent = css;
      (document.head || document.documentElement).appendChild(el);
      return { set: function (on) { el.disabled = !on; }, css: function (c) { el.textContent = c; } };
    }
  }
  var bidiSheet, uiSheet, editorSheet;

  /* ---------- website editors (browser mode) ----------
   * LinkedIn, Quill, ProseMirror… rebuild anything written into them, so nothing is written there.
   * Each line still gets its direction (same rule as everywhere), through a stylesheet the page
   * cannot see: one rule per line, addressed by its position. */
  var editorRoots = new Set(), editorTimer = 0;
  function cssPath(el) {
    var parts = [];
    for (var e = el; e && e.nodeType === 1 && e !== document.documentElement; e = e.parentElement) {
      if (e.id && /^[A-Za-z][\w-]*$/.test(e.id) && document.querySelectorAll('#' + e.id).length === 1) { parts.unshift('#' + e.id); return parts.join('>'); }
      var i = 1; for (var sib = e.previousElementSibling; sib; sib = sib.previousElementSibling) i++;
      parts.unshift(e.tagName.toLowerCase() + ':nth-child(' + i + ')');
    }
    return 'html>' + parts.join('>');
  }
  var EDITOR_BLOCK = /^(P|DIV|LI|H[1-6]|BLOCKQUOTE|PRE)$/;
  function editorRules(root) {
    var path = cssPath(root), rules = [], lines = [], rtlWords = 0, ltrWords = 0;
    (function walk(el, sel, depth) {
      for (var k = 0, c = el.firstElementChild; c; c = c.nextElementSibling) {
        k++;
        if (!EDITOR_BLOCK.test(c.tagName)) continue;
        var cs = sel + '>:nth-child(' + k + ')';
        if (depth < 3 && c.querySelector('p,div,li,h1,h2,h3,h4,h5,h6,blockquote')) { walk(c, cs, depth + 1); continue; }
        if (c.tagName === 'PRE') { rules.push(cs + '{direction:ltr!important;text-align:left!important;unicode-bidi:isolate!important}'); continue; }
        var d = decideText(c.textContent || '');
        lines.push([cs, d]);
        if (d === 'rtl') rtlWords++; else if (d === 'ltr') ltrWords++;
      }
    })(root, path, 0);
    if (!lines.length) { // plain editor without block children: one direction for the box, or each line on its own
      var d0 = decideEditable(root.innerText || '');
      return [path + (d0 ? '{direction:' + d0 + '!important;unicode-bidi:isolate!important;text-align:' + (d0 === 'rtl' ? 'right' : 'left') + '!important}' : '{unicode-bidi:plaintext!important;text-align:start!important}')];
    }
    var base = rtlWords >= ltrWords && rtlWords ? 'rtl' : null; // empty lines follow the text around them
    for (var j = 0; j < lines.length; j++) {
      var dir = lines[j][1] || base;
      rules.push(lines[j][0] + (dir ? '{direction:' + dir + '!important;unicode-bidi:isolate!important;text-align:' + (dir === 'rtl' ? 'right' : 'left') + '!important}' : '{unicode-bidi:plaintext!important;text-align:start!important}'));
    }
    return rules;
  }
  function editorRootOf(n) {
    var el = n && (n.nodeType === 3 ? n.parentElement : n);
    if (!el || !el.isContentEditable) return null;
    while (el.parentElement && el.parentElement.isContentEditable) el = el.parentElement;
    return el;
  }
  function queueEditor(n) {
    var r = editorRootOf(n);
    if (!r) return;
    editorRoots.add(r);
    if (!editorTimer) editorTimer = setTimeout(flushEditors, 60);
  }
  function flushEditors() {
    editorTimer = 0;
    if (!editorSheet) return;
    var all = [];
    editorRoots.forEach(function (r) {
      if (!r.isConnected || !r.isContentEditable) { editorRoots.delete(r); return; }
      all = all.concat(editorRules(r));
    });
    editorSheet.css(all.join('\n'));
  }

  /* ---------- analysis ---------- */
  function inSkip(el) { return !!(el && el.closest && el.closest(SKIP)); }

  function count(root) {
    var ar = 0, lat = 0, seen = 0, text = '';
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var t;
    while ((t = w.nextNode())) {
      var p = t.parentElement;
      if (p && p !== root && p.closest(SKIP) && root.contains(p.closest(SKIP))) continue;
      var v = t.nodeValue;
      if (!v) continue;
      var a = v.match(RTL_RE), l = v.match(LTR_RE);
      if (a) ar += a.length;
      if (l) lat += l.length;
      text += v + " ";
      seen += v.length;
      if (seen > 4000) break;
    }
    return { ar: ar, lat: lat, text: text };
  }
  function decide(el) {
    var c = count(el);
    if (!c.ar && !c.lat) return null;
    return decideText(c.text);
  }
  /* A paragraph is RTL when it starts in Arabic (what the browser does too) or when at least a quarter
   * of its WORDS are Arabic (what the browser gets wrong: "MacBook M2: بيخلص في 9.6 ث").
   * Words, not letters: one long English name must not outweigh the Arabic sentence around it.
   * Scored on 32 real lines (test/allcases.mjs): browser 18/32, letters-only 28/32, this rule 32/32. */
  var FIRST_LETTER = /[A-Za-z\u00C0-\u024F\u0370-\u03FF\u0400-\u04FF\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;
  function decideText(s) {
    var f = s.match(FIRST_LETTER);
    if (!f) return null;
    if (RTL_ONE.test(f[0])) return 'rtl';
    var w = s.split(/\s+/), a = 0, l = 0;
    for (var i = 0; i < w.length; i++) { if (RTL_ONE.test(w[i])) a++; else if (/[A-Za-z\u00C0-\u024F\u0370-\u04FF]/.test(w[i])) l++; }
    return a && a * RATIO >= l ? 'rtl' : 'ltr';
  }

  /* Prompt boxes: the browser already gives each line its own direction from its first letter
   * (unicode-bidi: plaintext), which is right for most lines. One direction for the whole box is only
   * worth it when it gets more text right than that: count the letters each choice would show in the
   * wrong direction and keep the cheapest; null = leave the native per-line behaviour. */
  var FIRST_STRONG = /[A-Za-z\u00C0-\u024F\u0370-\u03FF\u0400-\u04FF]|[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;
  function decideEditable(text) {
    var lines = text.split('\n'), plain = 0, asRtl = 0, asLtr = 0;
    for (var i = 0; i < lines.length; i++) {
      var ln = lines[i], maj = decideText(ln);
      if (!maj) continue;
      var w = (ln.match(RTL_RE) || []).length + (ln.match(LTR_RE) || []).length;
      var f = ln.match(FIRST_STRONG), first = f && RTL_ONE.test(f[0]) ? 'rtl' : 'ltr';
      if (maj !== first) plain += w;
      if (maj === 'ltr') asRtl += w; else asLtr += w;
    }
    // RTL for the whole box when it costs nothing (all Arabic lines): then empty lines and the caret sit on the right too
    if (asRtl <= plain && asRtl <= asLtr && (asLtr || plain)) return 'rtl';
    if (plain <= asRtl && plain <= asLtr) return null;
    return asRtl <= asLtr ? 'rtl' : 'ltr';
  }

  var displayCache = new WeakMap();
  function isInline(el) {
    var d = displayCache.get(el);
    if (d === undefined) {
      d = getComputedStyle(el).display;
      displayCache.set(el, d);
    }
    return d.indexOf('inline') === 0 || d === 'contents';
  }
  function textOnly(el) {
    var all = el.getElementsByTagName('*');
    if (all.length > 300) return false;
    for (var i = 0; i < all.length; i++) if (!INLINE[all[i].tagName]) return false;
    return true;
  }

  /* host = the element whose direction should be decided for this text */
  function hostFor(node) {
    var el = node.nodeType === 3 ? node.parentElement : node;
    if (!el || el.id === 'arb-bidi-toggle' || inSkip(el)) return null;
    if (WEB && el.isContentEditable) { queueEditor(el); return null; } // website editors: stylesheet only (see editorRules)
    for (var e = el; e && e !== document.body && e !== document.documentElement; e = e.parentElement) {
      if (BLOCK[e.tagName]) return { el: e, block: true };
      if (e.isContentEditable && !(e.parentElement && e.parentElement.isContentEditable)) return { el: e, block: true };
    }
    // no semantic block: climb inline chain to the first block-display box
    var top = el, b = el;
    while (b && b !== document.body && isInline(b)) { top = b; b = b.parentElement; }
    if (!b || b === document.body || b === document.documentElement) return null;
    if (textOnly(b)) return { el: b, block: false };
    if (top !== b) return { el: top, inline: true };
    return null;
  }

  /* ---------- marking ---------- */
  function mark(el, dir, inline) {
    var before = MIRROR[el.tagName] && dir === 'rtl' && !el.__arbMirror ? snap(el) : null;
    if (!el.hasAttribute('data-arb-orig')) el.setAttribute('data-arb-orig', el.hasAttribute('dir') ? el.getAttribute('dir') : '\u0000');
    if (inline) el.setAttribute('data-arb-inline', ''); else el.removeAttribute('data-arb-inline');
    if (el.getAttribute('data-arb-dir') !== dir) el.setAttribute('data-arb-dir', dir);
    if (el.getAttribute('dir') !== dir) el.setAttribute('dir', dir);
    if (MIRROR[el.tagName]) { if (dir === 'rtl') { if (before) mirror(el, before); } else unmirror(el); }
  }
  function unmark(el) {
    if (!el.hasAttribute('data-arb-dir')) return;
    unmirror(el);
    var o = el.getAttribute('data-arb-orig');
    if (o === '\u0000' || o === null) el.removeAttribute('dir'); else el.setAttribute('dir', o);
    el.removeAttribute('data-arb-dir');
    el.removeAttribute('data-arb-orig');
    el.removeAttribute('data-arb-inline');
  }
  /* swap left/right padding + border so bullets and quote bars move to the right */
  var PROPS = ['padding-left', 'padding-right', 'border-left-width', 'border-right-width', 'border-left-style', 'border-right-style', 'border-left-color', 'border-right-color'];
  function snap(el) {
    var cs = getComputedStyle(el), o = {};
    PROPS.forEach(function (p) { o[p] = cs.getPropertyValue(p); });
    return o;
  }
  function mirror(el, before) {
    if (el.__arbMirror) return;
    var cs = getComputedStyle(el);
    // Claude uses padding-inline-start / border-inline-start, so in RTL the indent is already on the right.
    if (parseFloat(cs.paddingLeft) <= parseFloat(cs.paddingRight) && parseFloat(cs.borderLeftWidth) <= parseFloat(cs.borderRightWidth)) return;
    var saved = {};
    PROPS.forEach(function (p) { saved[p] = [el.style.getPropertyValue(p), el.style.getPropertyPriority(p)]; });
    PROPS.forEach(function (p) {
      var twin = p.indexOf('left') > -1 ? p.replace('left', 'right') : p.replace('right', 'left');
      el.style.setProperty(p, before[twin], 'important');
    });
    el.__arbMirror = saved;
  }
  function unmirror(el) {
    var saved = el.__arbMirror;
    if (!saved) return;
    PROPS.forEach(function (p) {
      if (saved[p][0]) el.style.setProperty(p, saved[p][0], saved[p][1]); else el.style.removeProperty(p);
    });
    el.__arbMirror = null;
  }

  function applyHost(h) {
    var el = h.el;
    if (el.previousElementSibling && mirrorOf(el.previousElementSibling) === el && el.previousElementSibling.isContentEditable) return; // follows its editable (syncMirror)
    var editable = el.isContentEditable && !(el.parentElement && el.parentElement.isContentEditable);
    var dir = editable ? decideEditable(el.innerText || '') : decide(el);
    if (editable && !dir) { unmark(el); return; }
    // Non-semantic hosts (UI rows, labels) are only touched when they actually need RTL.
    if (!h.block && dir !== 'rtl') { unmark(el); setIsolation(el, false); return; }
    if (!dir) { unmark(el); setIsolation(el, false); return; }
    if (WEB && dir === 'ltr' && !(el.parentElement && el.parentElement.closest('[dir="rtl"],[data-arb-dir="rtl"]'))) { unmark(el); setIsolation(el, false); return; }
    mark(el, dir, !!h.inline);
    setIsolation(el, dir === 'rtl');
    // Claude wraps text in dir="auto" spans (first-strong rule) — override them to the host's direction.
    var desc = el.getElementsByTagName('*');
    for (var i = 0; i < desc.length && i < 400; i++) {
      var a = desc[i];
      if (BLOCK[a.tagName] || inSkip(a)) continue;
      if (!(a.hasAttribute('data-arb-auto') || a.getAttribute('dir') === 'auto' || getComputedStyle(a).unicodeBidi === 'plaintext')) continue;
      a.setAttribute('data-arb-auto', '');
      mark(a, dir, true);
    }
    // containing list / table follows the majority of its content
    var c = el.parentElement;
    while (c && !CONTAINER[c.tagName] && c !== document.body) c = c.parentElement;
    if (c && CONTAINER[c.tagName]) pendingContainers.add(c);
  }
  function applyContainer(c) {
    if (!c.isConnected) return;
    var dir = decide(c);
    if (!dir || (WEB && dir === 'ltr' && !c.hasAttribute('data-arb-dir'))) unmark(c); else mark(c, dir, false);
  }
  function applyField(f) {
    var dir = f.tagName === 'TEXTAREA' ? decideEditable(f.value || '') : decideText(f.value || '');
    if (!dir) {
      unmark(f);
      if (f.tagName === 'TEXTAREA' && /[A-Za-z\u0590-\u08FF]/.test(f.value || '')) { f.style.setProperty('unicode-bidi', 'plaintext'); f.style.setProperty('text-align', 'start'); }
      else { f.style.removeProperty('unicode-bidi'); f.style.removeProperty('text-align'); }
      return;
    }
    f.style.removeProperty('unicode-bidi');
    mark(f, dir, true);
    if (dir === 'rtl') f.style.setProperty('text-align', 'right'); else f.style.removeProperty('text-align');
  }

  /* ---------- prompt-box overlay ----------
   * Chat inputs often draw the visible text in an aria-hidden mirror laid over a transparent
   * contenteditable that only shows the caret (Claude Code does). In RTL the editable's scrollbar
   * gutter jumps to the left while the mirror keeps its right-hand spacer, so caret and text drift
   * apart. Re-align the mirror's content box to the editable's, measured, whatever the cause. */
  function mirrorOf(ed) {
    var m = ed.nextElementSibling;
    if (!m || m.getAttribute('aria-hidden') !== 'true' || getComputedStyle(m).position !== 'absolute') return null;
    return m;
  }
  function contentEdges(e) {
    var r = e.getBoundingClientRect(), cs = getComputedStyle(e);
    var l = r.left + e.clientLeft + parseFloat(cs.paddingLeft);
    return [l, r.left + e.clientLeft + e.clientWidth - parseFloat(cs.paddingRight)];
  }
  function syncMirror(ed) {
    var m = mirrorOf(ed);
    if (!m) return;
    if (!ed.__arbWatch) {
      // the scrollbar comes and goes as the draft grows (Claude flips data-draft-fits): re-align then too
      var again = function () { syncMirror(ed); };
      ed.__arbWatch = true;
      try { new ResizeObserver(again).observe(ed); } catch (e) {}
      new MutationObserver(again).observe(ed, { attributes: true, attributeFilter: ['data-draft-fits', 'class', 'style'] });
    }
    var base = ed.getAttribute('data-arb-base');
    if (base) m.setAttribute('data-arb-base', base); else m.removeAttribute('data-arb-base');
    if (!enabled || !(ed.hasAttribute('data-arb-dir') || base)) { unmark(m); unsyncMirror(m); return; }
    if (!ed.hasAttribute('data-arb-dir')) unmark(m);
    else if (m.getAttribute('data-arb-dir') !== ed.getAttribute('data-arb-dir')) mark(m, ed.getAttribute('data-arb-dir'), false);
    for (var k = 0; k < 4; k++) {
      var a = contentEdges(ed), b = contentEdges(m), dl = a[0] - b[0], dr = b[1] - a[1];
      if (Math.abs(dl) < 0.5 && Math.abs(dr) < 0.5) return;
      if (!m.__arbPad) m.__arbPad = SYNC_PROPS.map(function (p) { return [m.style.getPropertyValue(p), m.style.getPropertyPriority(p)]; });
      var cs = getComputedStyle(m);
      [['left', dl], ['right', dr]].forEach(function (x) {
        var pad = parseFloat(cs['padding' + (x[0] === 'left' ? 'Left' : 'Right')]) + x[1];
        if (pad < 0) { // not enough padding: take the rest from that side's (transparent) border spacer
          var bw = parseFloat(cs['border' + (x[0] === 'left' ? 'Left' : 'Right') + 'Width']);
          m.style.setProperty('border-' + x[0] + '-width', Math.max(0, bw + pad) + 'px', 'important');
          pad = 0;
        }
        m.style.setProperty('padding-' + x[0], pad + 'px', 'important');
      });
    }
  }
  var SYNC_PROPS = ['padding-left', 'padding-right', 'border-left-width', 'border-right-width'];
  function unsyncMirror(m) {
    var o = m.__arbPad;
    if (!o) return;
    SYNC_PROPS.forEach(function (p, i) { if (o[i][0]) m.style.setProperty(p, o[i][0], o[i][1]); else m.style.removeProperty(p); });
    m.__arbPad = null;
  }
  function syncAllMirrors() {
    if (WEB) return; // Claude Code prompt box only
    var eds = document.querySelectorAll('[contenteditable]');
    for (var i = 0; i < eds.length; i++) {
      var ed = eds[i];
      if (ed.parentElement && ed.parentElement.isContentEditable) continue;
      // VS Code panel: an empty prompt box starts on the right; once there are letters each line follows its own text
      if (enabled && !WEB && !ed.hasAttribute('data-arb-dir') && !/[A-Za-z\u00C0-\u024F\u0370-\u04FF\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/.test(ed.textContent)) ed.setAttribute('data-arb-base', 'rtl'); else ed.removeAttribute('data-arb-base');
      syncMirror(ed);
    }
  }

  /* ---------- Latin-run isolation ----------
   * Unicode glues a number to the English word before it ("ThinkPad T14: 14" becomes one LTR block),
   * which separates the number from its Arabic unit. Wrapping each English run in invisible
   * LRI…PDI marks makes the number follow the Arabic flow. Only in RTL prose, never in inputs
   * or code; stripped again on copy and when switched off. */
  var LRI = '\u2066', PDI = '\u2069', ISO_RE = /[\u2066\u2069]/g, ISO_TEST = /[\u2066\u2069]/;
  var TOK = "(?:(?:~|\\.{1,2})?/)?(?:[A-Za-z\u00C0-\u024F]|\\d+[A-Za-z])(?:[\\w\u00C0-\u024F\\-+#@/'\u2019.:~?=&%]*[A-Za-z0-9\u00C0-\u024F+#])?";
  var RUN_RE = new RegExp(TOK + "(?:(?:[ \\t]+[-\u2013&+/:,]?[ \\t]*|[-\u2013&+/:,][ \\t]+)(?:" + TOK + "|\\d+(?:[.,]\\d+)*(?=[ \\t]+" + TOK + ")))*", 'g');
  var NO_ISO = '[contenteditable],textarea,input,[class*="mentionMirror"],[class*="messageInput"],[class*="inputContainer_"]';
  function isolateText(v) {
    var plain = v.replace(ISO_RE, '');
    if (!/[A-Za-z]/.test(plain)) return plain;
    return plain.replace(RUN_RE, function (m) { return LRI + m + PDI; });
  }
  function setIsolation(el, on) {
    if (on && el.closest(NO_ISO)) on = false;
    var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null), t, list = [];
    while ((t = w.nextNode())) list.push(t);
    for (var i = 0; i < list.length; i++) {
      t = list[i];
      var v = t.nodeValue;
      if (!v) continue;
      var p = t.parentElement;
      var want = on && !(p && p.closest(SKIP)) ? isolateText(v) : v.replace(ISO_RE, '');
      if (want !== v) t.nodeValue = want;
    }
  }
  function stripAll() { if (document.body) setIsolation(document.body, false); }
  document.addEventListener('copy', function (e) {
    var sel = document.getSelection();
    if (!sel || sel.isCollapsed || !e.clipboardData) return;
    var text = sel.toString();
    if (!ISO_TEST.test(text)) return;
    var box = document.createElement('div');
    for (var i = 0; i < sel.rangeCount; i++) box.appendChild(sel.getRangeAt(i).cloneContents());
    e.clipboardData.setData('text/plain', text.replace(ISO_RE, ''));
    e.clipboardData.setData('text/html', box.innerHTML.replace(ISO_RE, ''));
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);

  /* ---------- double-click selects the whole English phrase ----------
   * In RTL text the mouse can't extend a selection across English (the browser selects in memory
   * order while you see visual order). So a double-click on English selects the whole thing at once:
   * an inline-code span or link text entirely (`/Users/me/Documents`, `web-before.png`), otherwise the
   * longest of: the English phrase ("MacBook Air M2") or the space-free chunk (paths, file names, URLs). */
  var DBL_TRIM = /^[\s"'«»(\[{<،؛؟⁦⁩]+|[\s"'«»)\]}>,;:!?.،؛؟⁦⁩]+$/g;
  function inRtlFlow(el) { return !!(el.closest('[dir="rtl"],[data-arb-dir="rtl"]') || getComputedStyle(el).direction === 'rtl'); }
  function selectBox(sel, box) {
    var w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT), first = null, last = null, n;
    while ((n = w.nextNode())) { if (!first) first = n; last = n; }
    if (!first) return false;
    var s0 = first.nodeValue.search(/[^\s\u2066\u2069]/), e0 = last.nodeValue.replace(/[\s\u2066\u2069]+$/, '').length;
    if (s0 < 0) return false;
    sel.setBaseAndExtent(first, s0, last, e0);
    return true;
  }
  var CODE_EDITORS = '.monaco-editor,.CodeMirror,.cm-editor,.ace_editor';
  /* best range to select around [a,b) in text v: the English phrase or the space-free chunk */
  function pickRange(v, a, b) {
    if (!/[A-Za-z0-9]/.test(v.slice(a, b))) return null;
    var best = null;
    // 1) the English phrase (words joined by spaces)
    RUN_RE.lastIndex = 0; var m;
    while ((m = RUN_RE.exec(v))) {
      if (m.index <= a && b <= m.index + m[0].length + 1) { best = [m.index, m.index + m[0].length]; break; }
      if (m.index > b) break;
    }
    // 2) the space-free chunk around the click, if it has no Arabic in it (paths, file names, URLs)
    var cs = a, ce = b;
    while (cs > 0 && !/\s/.test(v[cs - 1])) cs--;
    while (ce < v.length && !/\s/.test(v[ce])) ce++;
    var chunk = v.slice(cs, ce), lead = chunk.match(/^[\s"'«»(\[{<،؛؟⁦⁩]*/)[0].length;
    var core = chunk.replace(DBL_TRIM, '');
    if (core && /[A-Za-z]/.test(core) && !RTL_ONE.test(core) && /[\/.\-_@:]/.test(core.replace(/[⁦⁩]/g, ''))) {
      var c0 = cs + lead, c1 = c0 + core.length;
      if (c0 <= a && (!best || c1 - c0 > best[1] - best[0])) best = [c0, c1];
    }
    return best && (best[0] !== a || best[1] !== b) ? best : null;
  }
  document.addEventListener('dblclick', function (ev) {
    if (!enabled) return;
    var target = ev.target && ev.target.nodeType === 1 ? ev.target : null;
    setTimeout(function () {
      if (target && target.closest('pre,' + CODE_EDITORS + ',#arb-bidi-toggle')) return;
      // text fields (textarea / input) keep their own selection model
      if (target && /^(TEXTAREA|INPUT)$/.test(target.tagName)) {
        if (target.selectionStart == null || !(getComputedStyle(target).direction === 'rtl' || RTL_ONE.test(target.value))) return;
        var fr = pickRange(target.value, target.selectionStart, target.selectionEnd);
        if (fr) target.setSelectionRange(fr[0], fr[1]);
        return;
      }
      var sel = document.getSelection();
      if (!sel) return;
      // inline code / kbd / link inside RTL text: select the whole span (links don't always select on their own)
      var box = target && !target.isContentEditable && target.closest(':not(pre)>code,kbd,samp,a');
      if (box && box.parentElement && inRtlFlow(box.parentElement) && /[A-Za-z0-9]/.test(box.textContent) && !RTL_ONE.test(box.textContent) && box.textContent.length < 400) {
        if (selectBox(sel, box)) return;
      }
      if (sel.rangeCount !== 1 || sel.isCollapsed) return;
      var r = sel.getRangeAt(0), t = r.startContainer;
      if (t.nodeType !== 3 || r.endContainer !== t) return;
      var p = t.parentElement;
      if (!p || p.closest('pre,textarea,input,' + CODE_EDITORS)) return;
      if (!inRtlFlow(p) && !RTL_ONE.test(t.nodeValue)) return;
      var best = pickRange(t.nodeValue, r.startOffset, r.endOffset);
      if (best) sel.setBaseAndExtent(t, best[0], t, best[1]);
    }, 0);
  }, true);

  /* ---------- scheduling ---------- */
  var pendingNodes = new Set(), pendingContainers = new Set(), timer = 0;
  function queue(n) {
    if (!enabled) return;
    pendingNodes.add(n);
    if (!timer) timer = setTimeout(flush, 40);
  }
  function collectHosts(node, hosts) {
    if (node.nodeType === 3) {
      if (!node.nodeValue || !node.nodeValue.trim()) return;
      if (WEB && !RTL_ONE.test(node.nodeValue) && !(node.parentElement && node.parentElement.closest('[dir="rtl"],[data-arb-dir="rtl"]'))) return;
      var h = hostFor(node);
      if (h) hosts.set(h.el, h);
      return;
    }
    if (node.nodeType !== 1 || node.id === 'arb-bidi-toggle' || node.id === 'arb-bidi-alert' || (node.hasAttribute && node.hasAttribute('data-arb-probe'))) return;
    if (node.querySelectorAll) {
      var fields = node.matches('textarea,input[type="text"],input[type="search"],input:not([type])') ? [node] : node.querySelectorAll('textarea,input[type="text"],input[type="search"],input:not([type])');
      for (var i = 0; i < fields.length; i++) applyField(fields[i]);
    }
    var w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, null), t, n = 0;
    while ((t = w.nextNode())) {
      if (!t.nodeValue.trim()) continue;
      if (WEB && !RTL_ONE.test(t.nodeValue) && !(t.parentElement && t.parentElement.closest('[dir="rtl"],[data-arb-dir="rtl"]'))) continue;
      var h2 = hostFor(t);
      if (h2) hosts.set(h2.el, h2);
      if (++n > 20000) break;
    }
  }
  function flush() {
    timer = 0;
    if (!enabled) { pendingNodes.clear(); return; }
    var hosts = new Map();
    pendingNodes.forEach(function (n) { if (n.isConnected !== false) collectHosts(n, hosts); });
    pendingNodes.clear();
    hosts.forEach(function (h) { if (h.el.isConnected) applyHost(h); });
    var cs = Array.from(pendingContainers); pendingContainers.clear();
    cs.forEach(applyContainer);
    syncAllMirrors();
    selfTest();
  }
  function fullScan() { if (document.body) { pendingNodes.add(document.body); flush(); } }

  function setEnabled(on, fromUser) {
    if (!bidiSheet) { enabled = on; return; }
    enabled = on;
    if (fromUser) { if (CFG.onToggle) CFG.onToggle(on); else { try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (e) {} } }
    bidiSheet.set(on);
    if (editorSheet) editorSheet.set(on);
    paintButton();
    if (on) fullScan();
    else {
      var els = document.querySelectorAll('[data-arb-dir]');
      for (var i = 0; i < els.length; i++) { unmark(els[i]); els[i].removeAttribute('data-arb-auto'); if (/^(TEXTAREA|INPUT)$/.test(els[i].tagName)) els[i].style.removeProperty('text-align'); }
      var tas = document.querySelectorAll('textarea[style*="plaintext"]');
      for (var j = 0; j < tas.length; j++) { tas[j].style.removeProperty('unicode-bidi'); tas[j].style.removeProperty('text-align'); }
      stripAll();
      syncAllMirrors();
    }
  }

  var btn = null;
  function makeButton() {
    btn = document.createElement('button');
    btn.id = 'arb-bidi-toggle';
    btn.type = 'button';
    btn.setAttribute('data-arb-skip', '');
    btn.setAttribute('aria-label', 'تبديل اتجاه العربي');
    btn.textContent = '\u0639';
    btn.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); setEnabled(!enabled, true); });
    paintButton();
    return btn;
  }
  function paintButton() {
    if (!btn) return;
    btn.setAttribute('aria-pressed', String(enabled));
    var t = enabled ? 'العربي يمين لشمال — اضغط للعرض الطبيعي' : 'العرض الطبيعي — اضغط لتفعيل العربي';
    if (health === 'bad') { btn.setAttribute('data-health', 'bad'); t = '⚠ تحديث كلود الأخير بوّظ العرض العربي — الإضافة محتاجة تحديث\n' + t; }
    btn.title = t;
  }

  /* ---------- self-test ----------
   * Runs once per load inside the real panel: renders "Node20: 90 ثانية" next to a real RTL paragraph
   * (so it gets Claude's real CSS) and checks the reading order. If a Claude update broke us,
   * the button gets a red dot and a one-time notice explains it. */
  var health = 'unknown';
  function rectOf(t, s, e) { var r = document.createRange(); r.setStart(t, s); r.setEnd(t, e); return r.getBoundingClientRect(); }
  function selfTest() {
    if (WEB || health !== 'unknown' || !enabled) return;
    var ref = document.querySelector('p[data-arb-dir="rtl"]:not([data-arb-probe]),li[data-arb-dir="rtl"],td[data-arb-dir="rtl"]');
    if (!ref || !ref.parentNode || !ref.getClientRects().length) return;
    var probe = document.createElement(ref.tagName);
    probe.className = ref.className;
    probe.setAttribute('data-arb-probe', '');
    probe.style.cssText = 'position:absolute!important;visibility:hidden!important;pointer-events:none!important;white-space:nowrap!important;width:auto!important';
    probe.textContent = 'Node20: 90 \u062b\u0627\u0646\u064a\u0629 \u0641\u064a \u0627\u0644\u0628\u0646\u0627\u0621';
    var problems = [];
    try {
      ref.parentNode.insertBefore(probe, ref);
      applyHost({ el: probe, block: true });
      var cs = getComputedStyle(probe);
      if (cs.direction !== 'rtl') problems.push('direction=' + cs.direction);
      if (cs.unicodeBidi !== 'isolate') problems.push('unicode-bidi=' + cs.unicodeBidi);
      var t = probe.firstChild, v = t && t.nodeValue || '';
      var a = v.indexOf('Node20'), n = v.indexOf('90'), w = v.indexOf('\u062b\u0627\u0646\u064a\u0629');
      if (a < 0 || n < 0 || w < 0) problems.push('text');
      else {
        var ra = rectOf(t, a, a + 6), rn = rectOf(t, n, n + 2), rw = rectOf(t, w, w + 5);
        if (!(rn.right <= ra.left + 1)) problems.push('number after English');
        if (!(rw.right <= rn.left + 1)) problems.push('Arabic after number');
      }
    } catch (e) { problems.push('error ' + e.message); }
    probe.remove();
    health = problems.length ? 'bad' : 'ok';
    if (health === 'bad') { console.warn('[arabic-rtl] self-test failed:', problems.join(', ')); paintButton(); showAlert(); }
  }
  function showAlert() {
    if (document.getElementById('arb-bidi-alert')) return;
    var box = document.createElement('div');
    box.id = 'arb-bidi-alert';
    box.setAttribute('role', 'alert');
    box.setAttribute('data-arb-skip', '');
    var msg = document.createElement('div');
    msg.textContent = 'عربي RTL: تحديث كلود الأخير غيّر حاجة، فالعربي ممكن يظهر متلخبط. الإضافة شغالة بس محتاجة تتحدّث. النقطة الحمرا على زرار «ع» هتفضل لحد ما تتصلح.';
    var x = document.createElement('button');
    x.type = 'button'; x.textContent = '×'; x.setAttribute('aria-label', 'اقفل التنبيه');
    x.addEventListener('click', function () { box.remove(); });
    box.appendChild(msg); box.appendChild(x);
    document.body.appendChild(box);
  }
  /* Same spot as the old RTL extension: end of Claude's top header; else above the input; else a corner. */
  function findHeader() {
    var h = document.querySelector('[class*="header_aqhumA"]');
    if (h) return h;
    var all = document.querySelectorAll('[class^="header_"],[class*=" header_"]');
    for (var i = 0; i < all.length; i++) {
      var r = all[i].getBoundingClientRect();
      if (r.top < 60 && r.width > window.innerWidth * 0.6 && r.height > 0) return all[i];
    }
    return null;
  }
  var placing = false;
  function ensureButton() {
    if (WEB || !document.body || placing) return;
    placing = true;
    try {
      if (!btn) makeButton();
      var header = findHeader();
      if (header) {
        if (btn.parentNode !== header) { removeWrap(); btn.removeAttribute('data-pos'); header.appendChild(btn); }
        return;
      }
      var input = document.querySelector('[class*="inputContainer_"]');
      if (input && input.parentNode && document.querySelector('[class*="messagesContainer_"]')) {
        var wrap = document.getElementById('arb-bidi-wrap');
        if (!wrap || wrap.nextSibling !== input) {
          removeWrap();
          wrap = document.createElement('div');
          wrap.id = 'arb-bidi-wrap';
          wrap.setAttribute('data-arb-skip', '');
          input.parentNode.insertBefore(wrap, input);
        }
        if (btn.parentNode !== wrap) { btn.removeAttribute('data-pos'); wrap.appendChild(btn); }
        return;
      }
      if (btn.parentNode !== document.body) { removeWrap(); btn.setAttribute('data-pos', 'float'); document.body.appendChild(btn); }
    } finally { placing = false; }
  }
  function removeWrap() { var w = document.getElementById('arb-bidi-wrap'); if (w) w.remove(); }
  var btnTick = 0;
  function scheduleButton() { if (btnTick) return; btnTick = 1; requestAnimationFrame(function () { btnTick = 0; ensureButton(); }); }

  function start() {
    bidiSheet = makeSheet(BIDI_CSS);
    if (WEB) { editorSheet = makeSheet(''); editorSheet.set(enabled); }
    uiSheet = makeSheet(UI_CSS);
    bidiSheet.set(enabled);
    ensureButton();
    new MutationObserver(function (muts) {
      scheduleButton();
      if (!enabled) return;
      for (var i = 0; i < muts.length; i++) {
        var m = muts[i];
        if (m.type === 'characterData') queue(m.target);
        else for (var j = 0; j < m.addedNodes.length; j++) queue(m.addedNodes[j]);
        if (m.type === 'childList' && m.removedNodes.length && m.target.nodeType === 1) queue(m.target);
      }
    }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
    document.addEventListener('input', function (e) {
      var t = e.target;
      if (!enabled || !t) return;
      if (/^(TEXTAREA|INPUT)$/.test(t.tagName)) applyField(t);
      else if (t.isContentEditable) { if (WEB) queueEditor(t); else queue(t); }
    }, true);
    if (enabled) fullScan();
  }

  window.__arbBidi = { apply: function (on) { setEnabled(!!on, false); }, isOn: function () { return enabled; }, health: function () { return health; } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
