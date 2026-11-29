#!/bin/sh
# ECC for Vibe CLI — installer.
#
# Installs the generated ECC plugin into your Vibe home:
#   ~/.vibe/plugins/ecc   (symlink to ./plugin, or a copy with --copy)
#   ~/.vibe/prompts/*.md  (the 60 slash commands)
#   ~/.vibe/AGENTS.md     (only with --with-rules, and only if absent)
#
# Usage: ./install.sh [--with-rules] [--force] [--copy]
# Env:   VIBE_HOME=/path   (default ~/.vibe)
set -eu

SRC_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
PLUGIN_SRC="$SRC_DIR/plugin"
VIBE_HOME="${VIBE_HOME:-$HOME/.vibe}"
WITH_RULES=0
FORCE=0
METHOD=link

for arg in "$@"; do
  case "$arg" in
    --with-rules) WITH_RULES=1 ;;
    --force) FORCE=1 ;;
    --copy) METHOD=copy ;;
    -h|--help)
      sed -n '2,10p' "$0"; exit 0 ;;
    *) echo "unknown option: $arg (see --help)" >&2; exit 2 ;;
  esac
done

if [ ! -f "$PLUGIN_SRC/plugin.json" ]; then
  echo "error: $PLUGIN_SRC/plugin.json not found — run ./sync-from-ecc.sh first" >&2
  exit 1
fi

mkdir -p "$VIBE_HOME/plugins" "$VIBE_HOME/prompts"
TARGET="$VIBE_HOME/plugins/ecc"

if [ -e "$TARGET" ] || [ -L "$TARGET" ]; then
  if [ "$FORCE" = 1 ]; then
    rm -rf "$TARGET"
  else
    echo "ecc plugin already present at $TARGET — use --force to reinstall"
  fi
fi

if [ ! -e "$TARGET" ] && [ ! -L "$TARGET" ]; then
  if [ "$METHOD" = "link" ]; then
    if ln -s "$PLUGIN_SRC" "$TARGET" 2>/dev/null; then
      echo "plugin: linked $TARGET -> $PLUGIN_SRC"
    else
      cp -R "$PLUGIN_SRC" "$TARGET"
      echo "plugin: copied to $TARGET (symlink unavailable)"
    fi
  else
    cp -R "$PLUGIN_SRC" "$TARGET"
    echo "plugin: copied to $TARGET"
  fi
fi

count=0
for f in "$PLUGIN_SRC"/prompts/*.md; do
  [ -e "$f" ] || continue
  b=$(basename "$f")
  if [ ! -e "$VIBE_HOME/prompts/$b" ] || [ "$FORCE" = 1 ]; then
    cp "$f" "$VIBE_HOME/prompts/$b"
    count=$((count + 1))
  fi
done
echo "prompts: $count slash command(s) installed into $VIBE_HOME/prompts"

if [ "$WITH_RULES" = 1 ]; then
  if [ -e "$VIBE_HOME/AGENTS.md" ] && [ "$FORCE" != 1 ]; then
    echo "AGENTS.md: skipped (already exists at $VIBE_HOME/AGENTS.md)"
  else
    cp "$PLUGIN_SRC/optional/AGENTS.md" "$VIBE_HOME/AGENTS.md"
    echo "AGENTS.md: written to $VIBE_HOME/AGENTS.md (delete it to opt out)"
  fi
fi

echo ""
echo "Done. In Vibe CLI run /reload (or restart), then check /plugins for 'ecc'."
echo "Slash commands like /tdd, /plan, /e2e are available immediately."
