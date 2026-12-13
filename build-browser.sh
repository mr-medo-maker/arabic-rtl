#!/bin/sh
# Builds the browser extension from the shared engine.
#   browser/      → load this folder unpacked in Chrome / Brave (chrome://extensions → Load unpacked)
#   dist/firefox/ → Firefox build (background.scripts instead of a service worker)
#   dist/*.zip    → zipped copies of both
set -e
cd "$(dirname "$0")"
cp media/engine.js browser/engine.js
rm -rf dist/firefox dist/*.zip && mkdir -p dist/firefox
cp -R browser/. dist/firefox/
python3 - <<'PY'
import json
p = 'dist/firefox/manifest.json'
m = json.load(open(p))
m['background'] = {'scripts': ['background.js']}
json.dump(m, open(p, 'w'), ensure_ascii=False, indent=2)
PY
(cd browser && zip -qr ../dist/arabic-rtl-chrome.zip . -x '.*')
(cd dist/firefox && zip -qr ../arabic-rtl-firefox.zip . -x '.*')
echo "built: browser/ (Chrome, Brave), dist/firefox/ (Firefox), dist/*.zip"
