#!/bin/sh
# Submits the Firefox add-on to Mozilla.
#   scripts/sign-firefox.sh            → public listing on addons.mozilla.org (reviewed by Mozilla)
#   scripts/sign-firefox.sh unlisted   → signed .xpi for yourself only, not shown in the store
# Needs AMO API keys from https://addons.mozilla.org/developers/addon/api/key/
# Put them in .amo-keys (git-ignored):
#   AMO_JWT_ISSUER=user:12345:678
#   AMO_JWT_SECRET=abcdef...
set -e
cd "$(dirname "$0")/.."
[ -f .amo-keys ] && . ./.amo-keys
: "${AMO_JWT_ISSUER:?missing AMO_JWT_ISSUER (see .amo-keys)}"
: "${AMO_JWT_SECRET:?missing AMO_JWT_SECRET (see .amo-keys)}"
CHANNEL="${1:-listed}"
./build-browser.sh
if [ "$CHANNEL" = listed ]; then META="--amo-metadata docs/store/amo-metadata.json"; else META=""; fi
npx -y web-ext sign --source-dir dist/firefox --artifacts-dir dist --channel "$CHANNEL" $META --approval-timeout 0 \
  --api-key "$AMO_JWT_ISSUER" --api-secret "$AMO_JWT_SECRET"
echo "Done. Listed: watch the review at https://addons.mozilla.org/developers/addons — then upload the screenshots from docs/media/."
