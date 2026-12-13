// Reading-order test: in an RTL block, every unit (Arabic word / number / English run) must appear
// to the LEFT of the unit before it on the same line. Counts the pairs that break that order.
import { createRequire } from 'module';
const require = createRequire('/opt/homebrew/lib/node_modules/@playwright/cli/');
const pw = require('playwright');
const out = (process.env.TMPDIR || '/tmp/') ;
const b = await pw.chromium.launch({ executablePath: '/Users/malgbaly/Library/Caches/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-mac-arm64/chrome-headless-shell' });
const p = await b.newPage({ viewport: { width: 880, height: 1100 }, deviceScaleFactor: 2 });
const errs = []; p.on('pageerror', e => errs.push(e.message));
let first = true;
await p.addInitScript(() => { if (!sessionStorage.x) { localStorage.setItem('arbBidi', 'off'); sessionStorage.x = 1; } });
await p.goto(new URL('./response.html', import.meta.url).href);
async function measure(tag) {
  await p.waitForTimeout(250);
  const r = await p.evaluate(() => {
    const ISO = /[\u2066\u2069]/;
    const TOK = "(?:[A-Za-z]|\\d+[A-Za-z])(?:[\\w\\-+#@/'.:~?=&%]*[A-Za-z0-9+#])?";
    const UNIT = new RegExp(TOK + "(?:(?:[ \\t]+[-–&+/:,]?[ \\t]*|[-–&+/:,][ \\t]+)(?:" + TOK + "|\\d+(?:[.,]\\d+)*(?=[ \\t]+" + TOK + ")))*|\\d+(?:[.,]\\d+)*%?|[\\u0600-\\u06FF\\u0750-\\u077F]+", 'g');
    const res = { pairs: 0, bad: [], blocks: 0, bullets: 0, bulletsVisible: 0 };
    for (const el of document.querySelectorAll('[data-md] :is(p,li,td,th,h3)')) {
      if (getComputedStyle(el).direction !== 'rtl') continue;
      res.blocks++;
      const units = [];
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let t;
      while ((t = w.nextNode())) {
        if (t.parentElement.closest('code,ul,ol') && t.parentElement.closest('code,ul,ol') !== el && el.contains(t.parentElement.closest('code,ul,ol'))) continue;
        // map visible (isolate-free) chars to node offsets
        const idx = []; let plain = '';
        for (let i = 0; i < t.data.length; i++) if (!ISO.test(t.data[i])) { idx.push(i); plain += t.data[i]; }
        let m; UNIT.lastIndex = 0;
        while ((m = UNIT.exec(plain))) {
          const rg = document.createRange(); rg.setStart(t, idx[m.index]); rg.setEnd(t, idx[m.index + m[0].length - 1] + 1);
          const rects = [...rg.getClientRects()].filter(r => r.width > 0);
          if (!rects.length) continue;
          const top = Math.min(...rects.map(r => r.top)), right = Math.max(...rects.map(r => r.right)), left = Math.min(...rects.map(r => r.left));
          const lines = new Set(rects.map(r => Math.round(r.top / 6)));
          if (lines.size > 1) { const f = rects[0], l = rects[rects.length - 1]; units.push({ s: m[0] + ' (line-wrapped)', top: Math.round(f.top / 6), right: f.right, left: f.left, topEnd: Math.round(l.top / 6), leftEnd: l.left, rightEnd: l.right }); continue; }
          units.push({ s: m[0], top: Math.round(top / 6), right, left });
        }
      }
      for (let i = 1; i < units.length; i++) {
        const a = units[i - 1], c = units[i];
        const aTop = a.topEnd ?? a.top, aLeft = a.leftEnd ?? a.left;
        if (aTop !== c.top) continue;
        res.pairs++;
        if (!(c.right <= aLeft + 1)) res.bad.push(a.s + '  →  ' + c.s);
      }
    }
    for (const li of document.querySelectorAll('[data-md] li')) {
      res.bullets++;
      const ul = li.parentElement, cs = getComputedStyle(ul), lr = li.getBoundingClientRect(), ur = ul.getBoundingClientRect();
      const rtl = getComputedStyle(li).direction === 'rtl';
      const room = rtl ? ur.right - lr.right : lr.left - ur.left; // space where the marker sits
      if (room >= 10 && getComputedStyle(li).display === 'list-item') res.bulletsVisible++;
    }
    return res;
  });
  await p.screenshot({ path: out + 'resp-' + tag + '.png', fullPage: true });
  console.log(`\n[${tag}] RTL blocks=${r.blocks}  pairs=${r.pairs}  wrong-order=${r.bad.length}  bullets visible ${r.bulletsVisible}/${r.bullets}`);
  r.bad.forEach(x => console.log('   ✗ ' + x));
}
await measure('before');
await p.click('#arb-bidi-toggle');
await measure('after');
const copied = await p.evaluate(() => { const td = document.querySelectorAll('tbody td')[4]; return { hasIso: /[\u2066\u2069]/.test(td.textContent) }; });
console.log('cell has invisible isolates:', copied.hasIso);
await p.click('#arb-bidi-toggle');
console.log('after switching OFF, isolates left anywhere:', await p.evaluate(() => /[\u2066\u2069]/.test(document.body.textContent)));
console.log('errors', errs);
await b.close();
