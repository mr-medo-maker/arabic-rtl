// Prompt-box test: Claude's input is a transparent contenteditable (caret) under a mirror div (visible text).
// Both must lay out identically, or the caret appears away from the text. Compares the caret position at
// every offset in the input vs the same offset in the mirror, with the engine off and on.
import { chromium, shellOpts } from './_pw.mjs';
import fs from 'fs';
import path from 'path';
import os from 'os';
const ext = path.join(os.homedir(), '.vscode/extensions');
const claude = fs.existsSync(ext) ? fs.readdirSync(ext).filter(d => d.startsWith('anthropic.claude-code-')).sort().pop() : null;
const css = claude ? fs.readFileSync(path.join(ext, claude, 'webview/newLook.css'), 'utf8') : '';
// without Claude (CI): a minimal stand-in with the same idea, per-line direction in a plain-text box
const STAND_IN = '.messageInput_x{unicode-bidi:plaintext;white-space:pre-wrap;padding:10px;position:relative;z-index:1;color:#0000;caret-color:#ddd}.messageInputContainer_x{position:relative}.mentionMirror_x{unicode-bidi:plaintext;white-space:pre-wrap;padding:10px;position:absolute;inset:0;pointer-events:none}';
// Claude's new look stacks two class sets on the same elements (base + new-look); test each variant Claude ships.
const sets = [...new Set([...css.matchAll(/messageInput_([A-Za-z0-9-]+)[{ :\[]/g)].map(m => m[1]))];
const base = sets.find(c => new RegExp('\\.mentionMirror_' + c + '\\{[^}]*position:absolute').test(css)) || sets[0];
const looks = [];
if (!css) console.log('SKIP caret check: Claude Code is not installed here (its stylesheet is needed)');
for (const c of sets) { looks.push({ c: [base, c], fits: false }); if (c !== base) looks.push({ c: [base, c], fits: true }); }
const engine = fs.readFileSync(new URL('../media/engine.js', import.meta.url), 'utf8');
const page = L => { const k = n => L.c.map(c => n + '_' + c).join(' '); return `<!doctype html><html><head><style>${css || STAND_IN}</style><style>body{background:#1e1e1e;color:#ddd;font:13px system-ui;width:520px}</style></head>
<body data-look="new"><div class="${k('inputContainer')}" style="width:500px"><div class="${k('messageInputContainer')}" style="width:500px">
<div id="in" contenteditable="plaintext-only" class="${k('messageInput')}" ${L.fits ? 'data-draft-fits' : ''} role="textbox"></div>
<div id="mi" class="${k('mentionMirror')}" aria-hidden="true"></div></div></div>
</body></html>`; };
const CASES = [
  'hi ثم كلام عربي A10G مع 90 طلب في الثانية',
  'الحد لكل مفتاح: max_inflight لكل الموديلات، أو',
  'Node 20 بيبني المشروع في 12 ثانية بس',
  'كلام عربي بس من غير أي إنجليزي',
  'هل في مشكله لو بدات بموضوع ال s2s المؤجل الحين؟ الحد لكل مفتاح على كل موديل: 32 طلب مفتوح في نفس اللحظة وانا عاوز طبقات ال rate limiting من الاول للاخد على كل مودل',
  'max_inflight_by_model أو حد لكل مفتاح لوحده: max_inflight لكل الموديلات'
];
const b = await chromium.launch(shellOpts);
let fail = 0;
for (const cls of (css ? looks : [])) for (const on of [false, true]) {
  for (const text of CASES) {
    const html = page(cls);
    const p = await b.newPage({ viewport: { width: 560, height: 400 } });
    await p.setContent(html);
    await p.evaluate(() => { const i = document.getElementById('in'), m = document.getElementById('mi'); i.addEventListener('input', () => { m.textContent = i.innerText; }); });
    if (on) { await p.addScriptTag({ content: 'window.__arbBidiConfig={enabled:true};' + engine }); }
    await p.click('#in');
    await p.keyboard.type(text);
    await p.waitForTimeout(150);
    const measureNow = () => p.evaluate(() => {
      const i = document.getElementById('in'), m = document.getElementById('mi');
      i.normalize(); m.normalize(); const ti = i.firstChild, tm = m.firstChild; if (!ti || !tm || ti.nodeType!==3 || tm.nodeType!==3) return { err: 'no text', a: i.innerHTML.slice(0,80), b: m.innerHTML.slice(0,80) };
      const at = (t, k) => { const g = document.createRange(); g.setStart(t, k); g.collapse(true); const rc = g.getClientRects()[0] || g.getBoundingClientRect(); return [rc.left, rc.top]; };
      let worst = 0, where = -1;
      for (let k = 0; k <= ti.data.length; k++) { const a = at(ti, k), c = at(tm, k); const d = Math.max(Math.abs(a[0] - c[0]), Math.abs(a[1] - c[1])); if (d > worst) { worst = d; where = k; } }
      return { worst: Math.round(worst), where, dirIn: getComputedStyle(i).direction, dirMi: getComputedStyle(m).direction, len: ti.data.length };
    });
    let r = await measureNow();
    if (on && r.worst <= 1) {
      // the draft outgrows the box (Claude flips data-draft-fits) and later the user switches the extension off
      await p.evaluate(() => { const i = document.getElementById('in'); i.toggleAttribute('data-draft-fits'); });
      await p.waitForTimeout(120);
      const r2 = await measureNow(); if (r2.worst > 1) r = { ...r2, step: 'resize' };
      if (r.worst <= 1) {
        await p.evaluate(() => window.__arbBidi.apply(false));
        await p.waitForTimeout(120);
        const r3 = await measureNow();
        const left = await p.evaluate(() => document.getElementById('mi').getAttribute('style'));
        if (r3.worst > 1 || left) r = { ...r3, step: 'off', style: left };
      }
    }
    await p.close();
    const ok = r.worst <= 1;
    if (on && !ok) fail++;
    console.log(cls.c.join('+') + (cls.fits ? '[fits]' : '') + ' ' + (on ? 'ON ' : 'OFF') + ' ' + (ok ? 'ok  ' : 'BAD ') + JSON.stringify(r) + '  ' + text);
  }
}
// several lines in one box: every English line must stay left-to-right, Arabic lines right-to-left
{
  const L = looks.find(l => l.c.length > 1 && l.c[0] !== l.c[1] && !l.fits) || looks[0] || { c: ['x'], fits: false };
  const lines = [
    'newera-segment is down. The status page shows it as an outage and a resolved message follows when it recovers.',
    'Thanks, that works now. One more question about the retry logic and the queue size.',
    '> اتصالات الفحص: 32 لكل pod، 8 منهم يفضلوا مفتوحين على طول',
    'هل القديم اتشال الحين عن stt اتحدث ولا لسه؟'
  ];
  for (const on of [false, true]) {
    const p = await b.newPage({ viewport: { width: 900, height: 500 } });
    await p.setContent(page(L));
    await p.evaluate(() => { const i = document.getElementById('in'), m = document.getElementById('mi'); i.addEventListener('input', () => { m.textContent = i.innerText; }); });
    if (on) await p.addScriptTag({ content: 'window.__arbBidiConfig={enabled:true};' + engine });
    await p.click('#in');
    for (let k = 0; k < lines.length; k++) { if (k) await p.keyboard.press('Shift+Enter'); await p.keyboard.type(lines[k]); }
    await p.waitForTimeout(200);
    const res = await p.evaluate(() => {
      const i = document.getElementById('in'); i.normalize(); const t = i.firstChild, v = t.data, out = [];
      let start = 0;
      for (const ln of v.split('\n')) {
        // the line's first and last characters, punctuation included: an RTL paragraph puts a final '.' on the far left
        const f = start + ln.search(/\S/), l = start + ln.replace(/\s+$/, '').length - 1;
        const x = k => { const r = document.createRange(); r.setStart(t, k); r.setEnd(t, k + 1); return r.getBoundingClientRect().left; };
        out.push(x(f) > x(l) ? 'rtl' : 'ltr'); start += ln.length + 1;
      }
      return { shown: out, box: i.getAttribute('data-arb-dir') };
    });
    const want = ['ltr', 'ltr', 'rtl', 'rtl'];
    const ok = res.shown.every((d, k) => d === want[k]);
    if (on && !ok) fail++;
    console.log(`multi-line ${on ? 'ON ' : 'OFF'} ${ok ? 'ok  ' : 'BAD '}${JSON.stringify(res)}`);
    await p.close();
  }
}
// empty box: the caret starts on the right with the extension on, on the left with it off; English typed after still goes LTR
{
  const L = looks.find(l => l.c.length > 1 && l.c[0] !== l.c[1] && !l.fits) || looks[0] || { c: ['x'], fits: false };
  for (const on of [false, true]) {
    const p = await b.newPage({ viewport: { width: 900, height: 400 } });
    await p.setContent(page(L));
    await p.evaluate(() => { const i = document.getElementById('in'), m = document.getElementById('mi'); i.addEventListener('input', () => { m.textContent = i.innerText; }); });
    if (on) await p.addScriptTag({ content: 'window.__arbBidiConfig={enabled:true};' + engine });
    await p.click('#in'); await p.keyboard.type(' '); await p.waitForTimeout(150);
    const side = await p.evaluate(() => { const i = document.getElementById('in'), q = getSelection().getRangeAt(0).getBoundingClientRect(), b = i.getBoundingClientRect(); return JSON.stringify([q.left > b.left + b.width / 2 ? 'right' : 'left', Math.round(q.left), Math.round(b.left), Math.round(b.width), getComputedStyle(i).direction, i.getAttribute('data-arb-base')]); }).then(JSON.parse);
    const sideInfo = side.slice(1); side.length = 1; const sideS = side[0];
    // Arabic line, then a new empty line (Shift+Enter): the caret must stay on the right
    await p.keyboard.press('Backspace'); await p.keyboard.type('سطر عربي فيه prompt tokenize وكلام تاني'); await p.keyboard.press('Shift+Enter'); await p.waitForTimeout(150);
    await p.keyboard.type(' '); await p.waitForTimeout(100);
    // a lone space on the new line has no direction of its own, like an empty line: measure where it lands
    const side2 = await p.evaluate(() => { const i = document.getElementById('in'); i.normalize(); const t = i.firstChild, r = document.createRange(); r.setStart(t, t.data.length - 1); r.setEnd(t, t.data.length); const q = r.getBoundingClientRect(), b = i.getBoundingClientRect(); return (q.left > b.left + b.width / 2 ? 'right' : 'left') + ' x=' + Math.round(q.left) + ' box=' + i.getAttribute('data-arb-dir'); });
    if (!side2.startsWith(on ? 'right' : 'left')) { fail++; console.log(`empty-line ${on ? 'ON ' : 'OFF'} BAD caret ${side2} on the new line under Arabic`); } else console.log(`empty-line ${on ? 'ON ' : 'OFF'} ok  caret ${side2} on the new line under Arabic`);
    await p.keyboard.press('Control+A'); await p.keyboard.press('Meta+A'); await p.keyboard.press('Backspace'); await p.keyboard.type('hello there.'); await p.waitForTimeout(150);
    const eng = await p.evaluate(() => { const t = document.getElementById('in').firstChild, x = k => { const r = document.createRange(); r.setStart(t, k); r.setEnd(t, k + 1); return r.getBoundingClientRect().left; }; return x(0) < x(t.data.length - 1) ? 'ltr' : 'rtl'; });
    const mi = await p.evaluate(() => { const i = document.getElementById('in'), m = document.getElementById('mi'); const t = i.firstChild, u = m.firstChild, at = (n, k) => { const g = document.createRange(); g.setStart(n, k); g.collapse(true); return g.getClientRects()[0].left; }; let w = 0; for (let k = 0; k <= t.data.length; k++) w = Math.max(w, Math.abs(at(t, k) - at(u, k))); return Math.round(w); });
    const ok = sideS === (on ? 'right' : 'left') && eng === 'ltr' && mi <= 1;
    if (!ok) fail++;
    console.log(`empty-box ${on ? 'ON ' : 'OFF'} ${ok ? 'ok  ' : 'BAD '}caret ${sideS} ${JSON.stringify(sideInfo)}, English line ${eng}, caret/text gap ${mi}px`);
    await p.close();
  }
}
// double-click inside the prompt box (contenteditable) and a textarea selects the whole English thing
{
  const L = looks.find(l => l.c.length > 1 && l.c[0] !== l.c[1] && !l.fits) || looks[0] || { c: ['x'], fits: false };
  const text = 'جرب max_inflight_by_model مع ملف /Users/demo/notes/todo.md على MacBook Air M2 بسرعة';
  const want = { inflight: 'max_inflight_by_model', notes: '/Users/demo/notes/todo.md', Air: 'MacBook Air M2' };
  for (const kind of ['editable', 'textarea']) {
    const p = await b.newPage({ viewport: { width: 760, height: 400 } });
    await p.setContent(kind === 'editable' ? page(L) : '<!doctype html><body><textarea id="in" style="width:600px;height:120px;font:15px system-ui"></textarea></body>');
    if (kind === 'editable') await p.evaluate(() => { const i = document.getElementById('in'), m = document.getElementById('mi'); i.addEventListener('input', () => { m.textContent = i.innerText; }); });
    await p.addScriptTag({ content: 'window.__arbBidiConfig={enabled:true};' + engine });
    await p.click('#in'); await p.keyboard.type(text); await p.waitForTimeout(150);
    for (const [w, exp] of Object.entries(want)) {
      const at = text.indexOf(w) + 1;
      let got;
      if (kind === 'editable') {
        const pt = await p.evaluate(k => { const t = document.getElementById('in').firstChild; const r = document.createRange(); r.setStart(t, k); r.setEnd(t, k + 1); const q = r.getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2 }; }, at);
        await p.mouse.dblclick(pt.x, pt.y); await p.waitForTimeout(80);
        got = await p.evaluate(() => getSelection().toString());
      } else {
        // a textarea has no text ranges to aim at: emulate the native word selection, then the dblclick event
        got = await p.evaluate(([k, w]) => { const t = document.getElementById('in'); t.focus(); t.setSelectionRange(k - 1, k - 1 + w.length); t.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); return new Promise(r => setTimeout(() => r(t.value.slice(t.selectionStart, t.selectionEnd)), 30)); }, [at, w]);
      }
      const ok = got === exp; if (!ok) fail++;
      console.log(`dblclick ${kind} ${ok ? 'ok  ' : 'BAD '}${w} → "${got}"${ok ? '' : ' (want "' + exp + '")'}`);
    }
    await p.close();
  }
}
await b.close();
console.log(fail ? 'FAIL' : 'PASS');
if (fail) process.exitCode = 1;
