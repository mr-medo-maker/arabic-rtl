// Every line we have met so far (test/corpus.mjs, labelled the way an Arabic reader reads it),
// in every place the extension works, with the extension off and on. Each line's direction is
// measured on screen: in an RTL line the text ends on the left of where it starts.
// usage: node test/allcases.mjs [engine.js] [--compare old-engine.js] [--firefox]
import { chromium, shellOpts } from './_pw.mjs';
import { createRequire } from 'module';
import fs from 'fs';
import { CASES } from './corpus.mjs';
const args = process.argv.slice(2);
const ff = args.includes('--firefox');
const cmpI = args.indexOf('--compare');
const enginePath = args.find((a, i) => !a.startsWith('--') && i !== cmpI + 1) || new URL('../media/engine.js', import.meta.url);
const engines = [['off', null], ['on', fs.readFileSync(enginePath, 'utf8')]];
if (cmpI >= 0) engines.splice(1, 0, ['published', fs.readFileSync(args[cmpI + 1], 'utf8')]);
let browserType = chromium, opts = shellOpts;
if (ff) { let pw; try { pw = createRequire(import.meta.url)('playwright'); } catch (_) { pw = createRequire('/opt/homebrew/lib/node_modules/@playwright/cli/')('playwright'); } browserType = pw.firefox; opts = {}; }
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const SURFACES = {
  'Claude reply (VS Code)': { web: false, html: `<div data-md style="unicode-bidi:plaintext">${CASES.map(([s], i) => `<p data-c="${i}" style="unicode-bidi:plaintext">${esc(s)}</p>`).join('')}</div>` },
  'Claude reply list (VS Code)': { web: false, html: `<div data-md><ul>${CASES.map(([s], i) => `<li data-c="${i}" style="unicode-bidi:plaintext">${esc(s)}</li>`).join('')}</ul></div>` },
  'Website (dir=auto)': { web: true, html: CASES.map(([s], i) => `<p data-c="${i}" dir="auto">${esc(s)}</p>`).join('') },
  'Website editor (LinkedIn-like)': { web: true, editor: true, html: `<div id="ed" contenteditable="true" dir="auto">${CASES.map(([s], i) => `<p data-c="${i}">${esc(s)}</p>`).join('')}</div>` },
  'Claude prompt box, one line (VS Code)': { web: false, html: CASES.map(([s], i) => `<div data-c="${i}" contenteditable="plaintext-only" style="unicode-bidi:plaintext">${esc(s)}</div>`).join('') },
};
const b = await browserType.launch(opts);
const results = {}; let failNew = 0, regressions = [];
for (const [sname, S] of Object.entries(SURFACES)) {
  results[sname] = {};
  for (const [ename, src] of engines) {
    const p = await b.newPage({ viewport: { width: 2600, height: 1400 } });
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.setContent(`<!doctype html><html><body style="font:12px system-ui;white-space:nowrap"><style>[data-c]{margin:2px 0;width:2500px}</style>${S.html}
      <script>window.__rev=0;const ed=document.getElementById('ed');
      if(ed)new MutationObserver(ms=>{for(const m of ms)if(m.type==='attributes'&&m.target!==ed&&m.target.hasAttribute(m.attributeName)){m.target.removeAttribute(m.attributeName);window.__rev++;}}).observe(ed,{attributes:true,subtree:true});</script></body></html>`);
    if (src) await p.evaluate(([src, web]) => { window.__arbBidiConfig = web ? { web: true } : {}; (0, eval)(src); window.__arbBidi.apply(true); }, [src, S.web]);
    if (S.editor && src) { await p.click('#ed p:last-child'); await p.keyboard.press('End'); await p.keyboard.type(' '); await p.keyboard.press('Backspace'); }
    await p.waitForTimeout(400);
    const dirs = await p.evaluate(() => [...document.querySelectorAll('[data-c]')].map(el => {
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), pts = []; let t;
      while ((t = w.nextNode())) for (let i = 0; i < t.data.length; i++) if (!/[\s⁦-⁩]/.test(t.data[i])) pts.push([t, i]);
      const x = ([t, i]) => { const r = document.createRange(); r.setStart(t, i); r.setEnd(t, i + 1); const q = r.getBoundingClientRect(); return q.left + q.width / 2; };
      return x(pts[pts.length - 1]) < x(pts[0]) ? 'rtl' : 'ltr';
    }));
    const rev = await p.evaluate(() => window.__rev);
    results[sname][ename] = { dirs, rev, errs };
    await p.close();
  }
}
await b.close();
console.log(`${CASES.length} lines · ${ff ? 'Firefox' : 'Chromium'}\n`);
console.log('place'.padEnd(40) + engines.map(([e]) => e.padStart(11)).join(''));
for (const [sname, r] of Object.entries(results)) {
  console.log(sname.padEnd(40) + engines.map(([e]) => { const x = r[e]; const ok = x.dirs.filter((d, i) => d === CASES[i][1]).length; return `${ok}/${CASES.length}${x.rev ? ' R' + x.rev : ''}${x.errs.length ? ' E' : ''}`.padStart(11); }).join(''));
}
console.log('\nlines the new version still gets wrong, and lines that were right before and are wrong now:');
for (const [sname, r] of Object.entries(results)) {
  const now = r.on, before = r.published || r.off;
  CASES.forEach(([s, want], i) => {
    if (now.dirs[i] !== want) { failNew++; console.log(`  ✗ [${sname}] want ${want}: ${s.slice(0, 70)}`); }
    if (now.dirs[i] !== want && before.dirs[i] === want) regressions.push(`${sname}: ${s.slice(0, 60)}`);
  });
  if (now.rev || now.errs.length) { failNew++; console.log(`  ✗ [${sname}] editor reverts=${now.rev} errors=${now.errs.join('; ')}`); }
}
console.log(regressions.length ? '\nREGRESSIONS:\n  ' + regressions.join('\n  ') : '\nno regressions');
// the prompt box cannot give each line of one box its own direction; it is scored, not required
const required = failNew - Object.keys(results).filter(n => n.startsWith('Claude prompt box')).reduce((a, n) => a + results[n].on.dirs.filter((d, i) => d !== CASES[i][1]).length, 0);
console.log(required === 0 && !regressions.length ? 'PASS all cases' : 'FAIL');
process.exit(required === 0 && !regressions.length ? 0 : 1);
