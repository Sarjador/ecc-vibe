#!/bin/sh
# Regenerate plugin/ from an everything-claude-code checkout.
# Usage: ECC_REPO=/path/to/everything-claude-code ./sync-from-ecc.sh
set -eu

ECC_REPO="${ECC_REPO:-$(CDPATH= cd -- "$(dirname -- "$0")/../everything-claude-code" && pwd)}"
DEST="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)/plugin"

if [ ! -f "$ECC_REPO/scripts/export-vibe-plugin.js" ]; then
  echo "error: $ECC_REPO is not an everything-claude-code checkout" >&2
  exit 1
fi

node "$ECC_REPO/scripts/export-vibe-plugin.js" --out "$DEST"
echo "plugin/ regenerated from $ECC_REPO"
