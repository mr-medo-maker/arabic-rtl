#!/bin/sh
# Publishes the VS Code extension to the Visual Studio Marketplace and to Open VSX (Cursor, VSCodium, Windsurf).
# Tokens go in .publish-keys (git-ignored):
#   VSCE_PAT=...   (Azure DevOps token, scope "Marketplace: Manage", see README)
#   OVSX_PAT=...   (https://open-vsx.org/user-settings/tokens)
set -e
cd "$(dirname "$0")/.."
[ -f .publish-keys ] && . ./.publish-keys
rm -f *.vsix
npx -y @vscode/vsce package
VSIX=$(ls *.vsix)
[ -n "$VSCE_PAT" ] && npx -y @vscode/vsce publish --packagePath "$VSIX" -p "$VSCE_PAT" || echo "skipped Marketplace (no VSCE_PAT)"
[ -n "$OVSX_PAT" ] && npx -y ovsx publish "$VSIX" -p "$OVSX_PAT" || echo "skipped Open VSX (no OVSX_PAT)"
