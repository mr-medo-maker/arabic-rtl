// Arabic RTL for Claude Code panel + Markdown preview.
// Claude's panel is another extension's isolated webview, so the only way in is to append
// our engine to its webview/index.js. We re-apply automatically after every Claude update.
const vscode = require('vscode');
const fs = require('fs');
const os = require('os');
const path = require('path');

const START = '/* ARB-BIDI:START */';
const END = '/* ARB-BIDI:END */';
const CLAUDE_ID = 'anthropic.claude-code';

function claudeDirs() {
  const dirs = new Set();
  const ext = vscode.extensions.getExtension(CLAUDE_ID);
  if (ext) dirs.add(ext.extensionPath);
  const root = ext ? path.dirname(ext.extensionPath) : path.join(os.homedir(), '.vscode', 'extensions');
  try {
    for (const name of fs.readdirSync(root)) {
      if (name.startsWith(CLAUDE_ID + '-')) dirs.add(path.join(root, name));
    }
  } catch (_) {}
  return [...dirs];
}

function strip(src) {
  let i;
  while ((i = src.indexOf(START)) !== -1) {
    const j = src.indexOf(END, i);
    if (j === -1) break;
    src = src.slice(0, i) + src.slice(j + END.length);
  }
  return src.replace(/\s+$/, '');
}

function patchFile(file, engine) {
  if (!fs.existsSync(file)) return 'missing';
  const src = fs.readFileSync(file, 'utf8');
  const next = engine === null ? strip(src) + '\n' : strip(src) + '\n\n' + START + '\n' + engine + '\n' + END + '\n';
  if (next === src) return 'same';
  fs.writeFileSync(file, next, 'utf8');
  return 'changed';
}

function run(context, engineOrNull) {
  const results = [];
  for (const dir of claudeDirs()) {
    try {
      results.push(patchFile(path.join(dir, 'webview', 'index.js'), engineOrNull));
    } catch (e) {
      results.push('error');
      console.error('[arabic-rtl]', dir, e);
    }
  }
  return results;
}

/* Structural check of the installed Claude: does its panel still load webview/index.js?
 * If Anthropic changes how the panel loads, our injection silently stops reaching it — say so. */
function structureProblem() {
  const ext = vscode.extensions.getExtension(CLAUDE_ID);
  if (!ext) return null;
  const dir = ext.extensionPath;
  if (!fs.existsSync(path.join(dir, 'webview', 'index.js'))) return 'ملف لوحة Claude (webview/index.js) مبقاش موجود';
  const main = path.join(dir, (ext.packageJSON && ext.packageJSON.main) || 'extension.js');
  try {
    if (!fs.readFileSync(main, 'utf8').includes('webview/index.js')) return 'Claude مبقاش بيحمّل webview/index.js في اللوحة';
  } catch (_) {}
  return null;
}

async function warnOnce(context, key, msg) {
  if (context.globalState.get(key)) return;
  await context.globalState.update(key, true);
  const pick = await vscode.window.showWarningMessage(msg, 'فتح صفحة المشروع');
  if (pick) vscode.env.openExternal(vscode.Uri.parse('https://github.com/mr-medo-maker/arabic-rtl/issues'));
}

async function offerReload(msg) {
  const pick = await vscode.window.showInformationMessage(msg, 'Reload Window');
  if (pick) vscode.commands.executeCommand('workbench.action.reloadWindow');
}

function activate(context) {
  const engine = fs.readFileSync(path.join(context.extensionPath, 'media', 'engine.js'), 'utf8');
  const apply = (silentIfSame) => {
    const r = run(context, engine);
    if (r.includes('changed')) offerReload('Arabic RTL: اتفعّل في لوحة Claude — اعمل Reload عشان يظهر.');
    else if (!silentIfSame) vscode.window.showInformationMessage('Arabic RTL: مفعّل بالفعل في لوحة Claude.');
    if (r.includes('error')) vscode.window.showWarningMessage('Arabic RTL: ماقدرتش أعدّل ملفات Claude (صلاحيات؟). شوف Output > Log.');
    const ext = vscode.extensions.getExtension(CLAUDE_ID);
    const problem = structureProblem();
    if (problem && ext) warnOnce(context, 'warned:' + ext.packageJSON.version, `Arabic RTL: تحديث Claude ${ext.packageJSON.version} غيّر طريقة تحميل اللوحة (${problem})، فالعربي مش هيتظبط لحد ما الإضافة تتحدّث.`);
  };

  apply(true);

  context.subscriptions.push(
    vscode.extensions.onDidChange(() => apply(true)),
    vscode.commands.registerCommand('arabicRtl.apply', () => apply(false)),
    vscode.commands.registerCommand('arabicRtl.remove', () => {
      const r = run(context, null);
      if (r.includes('changed')) offerReload('Arabic RTL: اتشال من لوحة Claude — اعمل Reload.');
      else vscode.window.showInformationMessage('Arabic RTL: مش موجود في لوحة Claude أصلًا.');
    })
  );
}

function deactivate() {}

module.exports = { activate, deactivate };
