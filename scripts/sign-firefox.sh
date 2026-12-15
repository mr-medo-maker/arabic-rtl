#!/bin/sh
# Submits the Firefox add-on to Mozilla.
#   scripts/sign-firefox.sh                    → public listing on addons.mozilla.org (Mozilla reviews it; can take weeks)
#   scripts/sign-firefox.sh unlisted 1.3.0.1   → signed .xpi in dist/ within minutes, for GitHub Releases
#                                                (needs a version number not used by any listed version)
# AMO API keys (https://addons.mozilla.org/developers/addon/api/key/) go in .amo-keys (git-ignored):
#   AMO_JWT_ISSUER=user:12345:678
#   AMO_JWT_SECRET=abcdef...
set -e
cd "$(dirname "$0")/.."
[ -f .amo-keys ] && . ./.amo-keys
: "${AMO_JWT_ISSUER:?missing AMO_JWT_ISSUER (see .amo-keys)}"
: "${AMO_JWT_SECRET:?missing AMO_JWT_SECRET (see .amo-keys)}"
CHANNEL="${1:-listed}"
./build-browser.sh
SRC=dist/firefox
if [ "$CHANNEL" = listed ]; then
  EXTRA="--amo-metadata docs/store/amo-metadata.json --approval-timeout 0"
else
  EXTRA=""
  if [ -n "$2" ]; then
    SRC=dist/firefox-unlisted
    rm -rf "$SRC" && cp -R dist/firefox "$SRC"
    python3 -c "import json,sys;p='$SRC/manifest.json';m=json.load(open(p));m['version']=sys.argv[1];json.dump(m,open(p,'w'),ensure_ascii=False,indent=2)" "$2"
  fi
fi
npx -y web-ext sign --source-dir "$SRC" --artifacts-dir dist --channel "$CHANNEL" $EXTRA \
  --api-key "$AMO_JWT_ISSUER" --api-secret "$AMO_JWT_SECRET"
