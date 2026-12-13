// Renders the demo video (MP4 + GIF) and store screenshots from docs/media-src/stage.html.
// Uses the real Claude Code stylesheet from your local install. Run: node scripts/make-media.mjs
import { createRequire } from 'module';
import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
const require = createRequire('/opt/homebrew/lib/node_modules/@playwright/cli/');
const pw = require('playwright');
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const OUT = ROOT + '/docs/media/';
const extDir = path.join(os.homedir(), '.vscode/extensions');
const claude = fs.readdirSync(extDir).filter(n => n.startsWith('anthropic.claude-code-')).sort().pop();
const CSS = path.join(extDir, claude, 'webview/newLook.css');
const FPS = +(process.env.FPS || 30);

const b = await pw.chromium.launch({ executablePath: '/Users/malgbaly/Library/Caches/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-mac-arm64/chrome-headless-shell' });
const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.route('http://demo.test/**', r => {
  const u = new URL(r.request().url()).pathname;
  const send = (body, type) => r.fulfill({ body, contentType: type });
  if (u === '/demo/stage.html') return send(fs.readFileSync(ROOT + '/docs/media-src/stage.html'), 'text/html; charset=utf-8');
  if (u === '/claude/newLook.css') return send(fs.readFileSync(CSS), 'text/css');
  if (u === '/media/engine.js') return send(fs.readFileSync(ROOT + '/media/engine.js'), 'text/javascript');
  if (u === '/demo/claude-sim.js') return send(fs.readFileSync(ROOT + '/test/claude-sim.js'), 'text/javascript');
  if (u === '/demo/response.html') return send(fs.readFileSync(ROOT + '/test/response.html', 'utf8').replace(/href="file:[^"]+newLook\.css"/, 'href="/claude/newLook.css"').replace('../media/engine.js', '/media/engine.js').replace('</head>', '<style>body{display:block!important}.wrap{width:auto!important}.header_aqhumA{justify-content:space-between!important;align-items:center;padding:6px 14px!important;background:#f0efec!important}</style></head>'), 'text/html; charset=utf-8');
  if (u === '/demo/web.html') return send(fs.readFileSync(ROOT + '/test/web.html', 'utf8').replace('</body>', '<script>window.__arbBidiConfig={web:true,enabled:false}</script><script src="/media/engine.js"></script></body>').replace('<h2 id="en-title">', '<div style="padding:4px 18px"><h2 id="en-title">').replace('</body>', '</div></body>'), 'text/html; charset=utf-8');
  return r.fulfill({ status: 404, body: '' });
});
await p.goto('http://demo.test/demo/stage.html');
await p.evaluate(() => document.fonts.ready);
const total = await p.evaluate(() => window.TOTAL);

if (!process.env.STILLS_ONLY) {
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'slow', '-movflags', '+faststart', OUT + 'demo.mp4'], { stdio: ['pipe', 'inherit', 'inherit'] });
  const n = Math.round(total * FPS);
  for (let i = 0; i < n; i++) {
    await p.evaluate(t => window.render(t), i / FPS);
    const buf = await p.screenshot({ type: 'png' });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
  }
  ff.stdin.end(); await new Promise(r => ff.on('close', r));
  await new Promise((res, rej) => spawn('ffmpeg', ['-y', '-loglevel', 'error', '-i', OUT + 'demo.mp4', '-vf', 'fps=12,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle', OUT + 'demo.gif'], { stdio: 'inherit' }).on('close', c => c ? rej(c) : res()));
}
// stills at key moments (also used as Firefox Add-ons screenshots, 1280x720)
for (const [name, t] of [['claude-before', 8.6], ['claude-after', 14.4], ['web-before', 17.2], ['web-after', 21.0], ['title', 24.5]]) {
  await p.evaluate(t => window.render(t), t);
  await p.screenshot({ path: OUT + name + '.png' });
}
console.log('frames done', { total, errors: errs });
await b.close();
