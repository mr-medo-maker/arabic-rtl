// Runs when the extension is uninstalled (package.json "vscode:uninstall"): removes our block from
// every installed Claude Code panel so nothing is left behind.
const fs = require('fs');
const os = require('os');
const path = require('path');
const START = '/* ARB-BIDI:START */';
const END = '/* ARB-BIDI:END */';
const roots = ['.vscode', '.vscode-insiders', '.vscode-oss', '.cursor', '.windsurf'].map(d => path.join(os.homedir(), d, 'extensions'));
for (const root of roots) {
  let names = [];
  try { names = fs.readdirSync(root); } catch (_) { continue; }
  for (const name of names.filter(n => n.startsWith('anthropic.claude-code-'))) {
    const file = path.join(root, name, 'webview', 'index.js');
    try {
      let src = fs.readFileSync(file, 'utf8'), i, changed = false;
      while ((i = src.indexOf(START)) !== -1) {
        const j = src.indexOf(END, i);
        if (j === -1) break;
        src = src.slice(0, i) + src.slice(j + END.length);
        changed = true;
      }
      if (changed) fs.writeFileSync(file, src.replace(/\s+$/, '') + '\n', 'utf8');
    } catch (_) {}
  }
}
