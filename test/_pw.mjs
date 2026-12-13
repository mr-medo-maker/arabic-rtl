// Finds Playwright and a Chromium both on this Mac (global install) and in CI (npm install playwright).
import { createRequire } from 'module';
import fs from 'fs';
let pw;
try { pw = createRequire(import.meta.url)('playwright'); }
catch (_) { pw = createRequire('/opt/homebrew/lib/node_modules/@playwright/cli/')('playwright'); }
const SHELL = '/Users/malgbaly/Library/Caches/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-mac-arm64/chrome-headless-shell';
const FULL = '/Users/malgbaly/Library/Caches/ms-playwright/chromium-1254/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
export const chromium = pw.chromium;
export const shellOpts = fs.existsSync(SHELL) ? { executablePath: SHELL } : {};
export const fullOpts = fs.existsSync(FULL) ? { executablePath: FULL } : { channel: 'chromium' };
