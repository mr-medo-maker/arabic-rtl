// Website rich editors (LinkedIn, Quill, ProseMirror…) own their DOM: they undo any attribute they did not
// write. If the extension marks paragraphs inside them, the editor reverts, the extension re-marks, forever:
// spell-check underlines flicker and Ctrl+A / the selection keeps resetting. In browser mode the extension
// must not write into a contenteditable at all, yet each paragraph should still follow its own text.
import { chromium, shellOpts } from './_pw.mjs';
import fs from 'fs';
const engine = fs.readFileSync(process.argv[2] || new URL('../media/engine.js', import.meta.url), 'utf8');
const b = await chromium.launch(shellOpts);
const p = await b.newPage({ viewport: { width: 700, height: 500 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.setContent(`<!doctype html><html><body style="font:16px system-ui">
  <h3>منشور جديد</h3>
  <div id="ed" contenteditable="true" spellcheck="true" style="width:600px;min-height:200px;border:1px solid #999;padding:8px"><p><br></p></div>
  <script>
    // stand-in for an editor that normalizes its DOM (strips foreign attributes, like Quill does)
    window.__muts = 0; window.__reverts = 0;
    new MutationObserver(ms => { for (const m of ms) { window.__muts++;
      if (m.type === 'attributes' && m.target !== ed || (m.type === 'attributes' && m.attributeName.startsWith('data-arb'))) {
        if (m.target.hasAttribute(m.attributeName) && !['contenteditable','spellcheck','style','id'].includes(m.attributeName)) { m.target.removeAttribute(m.attributeName); window.__reverts++; }
      } } }).observe(ed, { attributes: true, childList: true, characterData: true, subtree: true });
  </script></body></html>`);
await p.evaluate(src => { window.__arbBidiConfig = { web: true }; (0, eval)(src); window.__arbBidi.apply(true); }, engine);
await p.click('#ed');
await p.keyboard.type('بقالي فترة بستخدم Claude بالعربي في الشغل', { delay: 5 });
await p.keyboard.press('Enter');
await p.keyboard.type('Hello LinkedIn, this line is English.', { delay: 5 });
await p.keyboard.press('Enter');
await p.keyboard.type('دبل كليك على /Users/demo/notes.md بيحدده كله', { delay: 5 });
await p.waitForTimeout(300);
const before = await p.evaluate(() => [window.__muts, window.__reverts]);
await p.waitForTimeout(1500);                       // idle: nothing should keep changing
const after = await p.evaluate(() => [window.__muts, window.__reverts]);
await p.keyboard.press('ControlOrMeta+a');
await p.waitForTimeout(400);
const r = await p.evaluate(() => {
  const sel = getSelection().toString();
  const dirs = [...ed.querySelectorAll('p')].map(q => { const t = q.firstChild; const rg = document.createRange();
    rg.setStart(t, 0); rg.setEnd(t, 1); const x = rg.getBoundingClientRect().left - q.getBoundingClientRect().left; return x > q.clientWidth / 2 ? 'rtl' : 'ltr'; });
  return { sel, dirs, hidden: /[⁦⁩]/.test(ed.textContent), foreign: ed.querySelectorAll('[data-arb-dir],[data-arb-auto]').length + (ed.hasAttribute('data-arb-dir') ? 1 : 0) };
});
const idle = after[0] - before[0];
const ok = idle === 0 && after[1] === 0 && !r.hidden && r.foreign === 0 && r.sel.includes('بقالي') && r.sel.includes('بيحدده') && JSON.stringify(r.dirs) === '["rtl","ltr","rtl"]' && !errs.length;
console.log(JSON.stringify({ idleMutations: idle, editorReverts: after[1], ...r, sel: r.sel.length, errs }));
console.log(ok ? 'PASS rich editor left alone' : 'FAIL rich editor');
await b.close();
process.exit(ok ? 0 : 1);
