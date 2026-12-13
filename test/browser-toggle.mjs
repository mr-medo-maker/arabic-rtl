import { createRequire } from 'module';
const require = createRequire('/opt/homebrew/lib/node_modules/@playwright/cli/');
const pw = require('playwright');
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, ''); const EXT = ROOT + '/browser';
const out = (process.env.TMPDIR || '/tmp/') ;
const ctx = await pw.chromium.launchPersistentContext(out + 'profile-' + Date.now(), {
  executablePath: '/Users/malgbaly/Library/Caches/ms-playwright/chromium-1254/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
  headless: true, args: ['--headless=new', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`], viewport: { width: 820, height: 600 } });
let sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
const swErr = []; 
const URL1 = 'http://arb.test/test/web.html';
const fs = await import('fs');
await ctx.route('http://arb.test/**', r => { const f = ROOT + new URL(r.request().url()).pathname; r.fulfill({ body: fs.readFileSync(f), contentType: f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : 'text/html; charset=utf-8' }); });
const a = await ctx.newPage(), b = await ctx.newPage();
const errs = []; for (const p of [a, b]) p.on('pageerror', e => errs.push(e.message));
await a.goto(URL1); await b.goto(URL1); await a.waitForTimeout(800);
const state = p => p.evaluate(() => ({ marked: document.querySelectorAll('[data-arb-dir]').length, iso: /[⁦⁩]/.test(document.body.textContent) }));
const titles = () => sw.evaluate(async () => { const ts = (await chrome.tabs.query({})); return Promise.all(ts.map(async t => [t.id, await chrome.action.getTitle({ tabId: t.id })])); });
console.log('start  A', JSON.stringify(await state(a)), 'B', JSON.stringify(await state(b)));
console.log('titles', JSON.stringify(await titles()));
const ids = (await sw.evaluate(() => chrome.tabs.query({}))).map(t => t.id);
// click icon on tab A (simulate action click)
const clickA = async () => { await sw.evaluate(([id, url]) => toggle({ id, url }), [ids.at(-2), URL1]); await a.waitForTimeout(500); };
await clickA();
console.log('OFF    A', JSON.stringify(await state(a)), 'B (other tab, same site)', JSON.stringify(await state(b)));
console.log('titles', JSON.stringify(await titles()));
await b.reload(); await b.waitForTimeout(800);
console.log('B reload remembers OFF', JSON.stringify(await state(b)));
await clickA();
console.log('ON     A', JSON.stringify(await state(a)), 'B', JSON.stringify(await state(b)));
console.log('titles', JSON.stringify(await titles()));
// the extension card on chrome://extensions: must show no "Warnings"/"Errors" button
const ce = await ctx.newPage(); await ce.setViewportSize({ width: 900, height: 700 });
await ce.goto('chrome://extensions'); await ce.waitForTimeout(800);
const card = await ce.evaluate(() => { const m = document.querySelector('extensions-manager'); const list = m.shadowRoot.querySelector('extensions-item-list'); const item = list.shadowRoot.querySelector('extensions-item'); const r = item.shadowRoot; return { name: r.querySelector('#name').textContent.trim(), warnings: !!r.querySelector('#warnings-button:not([hidden])') && getComputedStyle(r.querySelector('#warnings-button')).display !== 'none', errors: !!r.querySelector('#errors-button') && getComputedStyle(r.querySelector('#errors-button')).display !== 'none' }; }).catch(e => 'n/a ' + e.message);
console.log('chrome://extensions card', JSON.stringify(card));
await ce.screenshot({ path: out + 'chrome-ext-card.png' });
console.log('errors', errs);
await ctx.close();
