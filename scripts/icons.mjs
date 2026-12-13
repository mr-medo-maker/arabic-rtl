// Renders the toolbar icons: orange = on, gray = off. Run: node scripts/icons.mjs
import { fileURLToPath } from 'url';
import { chromium, shellOpts, fullOpts } from '../test/_pw.mjs';
const pw = { chromium };
const out = fileURLToPath(new URL('../browser/icons/', import.meta.url));
const b = await pw.chromium.launch(shellOpts);
for (const [prefix, bg] of [['', '#d97757'], ['off-', '#8a8a8e']]) {
  for (const n of [16, 32, 48, 128]) {
    const p = await b.newPage({ viewport: { width: n, height: n } });
    await p.setContent(`<html><body style="margin:0;background:transparent"><div style="width:${n}px;height:${n}px;border-radius:${Math.round(n*0.22)}px;background:${bg};color:#fff;display:grid;place-items:center;font:700 ${Math.round(n*0.72)}px/1 'Geeza Pro','Noto Sans Arabic',sans-serif"><span style="transform:translateY(-${Math.round(n*0.06)}px)">ع</span></div></body></html>`);
    await p.screenshot({ path: `${out}${prefix}${n}.png`, omitBackground: true });
    await p.close();
  }
}
await b.close();
