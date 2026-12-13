// VS Code side: button colors + tooltips, and the self-test (healthy page vs. a page where a "Claude update" breaks our CSS).
import { createRequire } from 'module';
const require = createRequire('/opt/homebrew/lib/node_modules/@playwright/cli/');
const pw = require('playwright');
const out = process.env.OUT || (process.env.TMPDIR || '/tmp/');
const b = await pw.chromium.launch({ executablePath: '/Users/malgbaly/Library/Caches/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-mac-arm64/chrome-headless-shell' });
const url = new URL('./response.html', import.meta.url).href;
async function run(label, broken) {
  const p = await b.newPage({ viewport: { width: 760, height: 520 }, deviceScaleFactor: 2 });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  if (broken) await p.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
    const s = document.createElement('style'); s.textContent = 'html body p[dir][data-arb-dir],html body li[dir][data-arb-dir],html body td[dir][data-arb-dir]{direction:ltr!important;unicode-bidi:plaintext!important}'; document.head.appendChild(s); }));
  await p.goto(url); await p.waitForTimeout(900);
  const st = () => p.evaluate(() => { const b = document.getElementById('arb-bidi-toggle'); return { health: window.__arbBidi.health(), on: window.__arbBidi.isOn(), bg: getComputedStyle(b).backgroundColor, title: b.title, dot: b.getAttribute('data-health'), alert: !!document.getElementById('arb-bidi-alert'), probeLeft: !!document.querySelector('[data-arb-probe]') }; });
  console.log(label, 'ON ', JSON.stringify(await st()));
  await p.screenshot({ path: out + `ui-${label}-on.png` });
  if (!broken) {
    await p.click('#arb-bidi-toggle'); await p.waitForTimeout(200); await p.mouse.move(5, 300);
    console.log(label, 'OFF', JSON.stringify(await st()));
    await p.screenshot({ path: out + `ui-${label}-off.png` });
    await p.click('#arb-bidi-toggle');
  }
  console.log(label, 'errors', errs);
  await p.close();
}
await run('healthy', false);
await run('broken', true);
await b.close();
