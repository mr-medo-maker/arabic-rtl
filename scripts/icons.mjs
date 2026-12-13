// Renders the toolbar icons: orange = on, gray = off. Run: node scripts/icons.mjs
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
const require = createRequire('/opt/homebrew/lib/node_modules/@playwright/cli/');
const pw = require('playwright');
const out = fileURLToPath(new URL('../browser/icons/', import.meta.url));
const b = await pw.chromium.launch({ executablePath: process.env.CHROME || '/Users/malgbaly/Library/Caches/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-mac-arm64/chrome-headless-shell' });
for (const [prefix, bg] of [['', '#d97757'], ['off-', '#8a8a8e']]) {
  for (const n of [16, 32, 48, 128]) {
    const p = await b.newPage({ viewport: { width: n, height: n } });
    await p.setContent(`<html><body style="margin:0;background:transparent"><div style="width:${n}px;height:${n}px;border-radius:${Math.round(n*0.22)}px;background:${bg};color:#fff;display:grid;place-items:center;font:700 ${Math.round(n*0.72)}px/1 'Geeza Pro','Noto Sans Arabic',sans-serif"><span style="transform:translateY(-${Math.round(n*0.06)}px)">ع</span></div></body></html>`);
    await p.screenshot({ path: `${out}${prefix}${n}.png`, omitBackground: true });
    await p.close();
  }
}
await b.close();
