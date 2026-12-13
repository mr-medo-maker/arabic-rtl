// VS Code side: button colors + tooltips, and the self-test (healthy page vs. a page where a "Claude update" breaks our CSS).
import { chromium, shellOpts, fullOpts } from './_pw.mjs';
const pw = { chromium };
const out = process.env.OUT || (process.env.TMPDIR || '/tmp/');
const b = await pw.chromium.launch(shellOpts);
const url = new URL('./response.html', import.meta.url).href;
const results = {}, allErrs = [];
async function run(label, broken) {
  const p = await b.newPage({ viewport: { width: 760, height: 520 }, deviceScaleFactor: 2 });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  if (broken) await p.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
    const s = document.createElement('style'); s.textContent = 'html body p[dir][data-arb-dir],html body li[dir][data-arb-dir],html body td[dir][data-arb-dir]{direction:ltr!important;unicode-bidi:plaintext!important}'; document.head.appendChild(s); }));
  await p.goto(url); await p.waitForTimeout(900);
  const st = () => p.evaluate(() => { const b = document.getElementById('arb-bidi-toggle'); return { health: window.__arbBidi.health(), on: window.__arbBidi.isOn(), bg: getComputedStyle(b).backgroundColor, title: b.title, dot: b.getAttribute('data-health'), alert: !!document.getElementById('arb-bidi-alert'), probeLeft: !!document.querySelector('[data-arb-probe]') }; });
  const first = await st(); results[label] = first; allErrs.push(...errs);
  console.log(label, 'ON ', JSON.stringify(first));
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
const ok = results.healthy.health === 'ok' && !results.healthy.alert && results.broken.health === 'bad' && results.broken.alert && !allErrs.length;
console.log(ok ? 'PASS' : 'FAIL'); if (!ok) process.exitCode = 1;
