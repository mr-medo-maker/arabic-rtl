// Double-clicking an English word inside Arabic selects the whole English phrase; copy stays clean.
import { chromium, shellOpts, fullOpts } from './_pw.mjs';
const pw = { chromium };
const b = await pw.chromium.launch(shellOpts);
const p = await b.newPage({ viewport: { width: 900, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto(new URL('./response.html', import.meta.url).href); await p.waitForTimeout(600);
async function dbl(selector, word, on) {
  await p.evaluate(on => window.__arbBidi.apply(on), on); await p.waitForTimeout(150);
  const pt = await p.evaluate(([sel, w]) => {
    for (const el of document.querySelectorAll(sel)) {
      const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let t;
      while ((t = tw.nextNode())) { const i = t.nodeValue.indexOf(w); if (i < 0) continue;
        const r = document.createRange(); r.setStart(t, i + 1); r.setEnd(t, i + 2); const q = r.getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2 }; }
    }
  }, [selector, word]);
  await p.mouse.dblclick(pt.x, pt.y); await p.waitForTimeout(100);
  return p.evaluate(() => getSelection().toString().replace(/[⁦⁩]/g, '⁞'));
}
const cases = [['li', 'MacBook', 'MacBook M2'], ['td', 'ThinkPad', 'ThinkPad T14'], ['li', 'Next', 'Next.js'],
  ['p code', 'Projects', '/Users/demo/Projects/shop/vite.config.ts'], ['p code', 'before', 'web-before.png'], ['p code', 'png', 'web-before.png'],
  ['p', 'notes', '/Users/demo/notes/todo.md'], ['p', 'report', 'report-final.pdf'], ['p a', 'setup', 'docs/setup-guide.md']];
let fail = 0;
for (const [sel, w, want] of cases) {
  const got = (await dbl(sel, w, true)).replace(/⁞/g, '');
  const ok = got === want; if (!ok) fail++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${w} → "${got}"${ok ? '' : ' (want "' + want + '")'}`);
}
for (const [sel, w] of []) {
  console.log(`${w}: off → "${await dbl(sel, w, false)}" | on → "${await dbl(sel, w, true)}"`);
}
console.log('arabic word on →', JSON.stringify(await dbl('li', 'الحجم', true)));
console.log('code stays native →', JSON.stringify(await dbl('pre', 'build', true)));
console.log('errors', errs);
if (fail || errs.length) process.exitCode = 1;
await b.close();
