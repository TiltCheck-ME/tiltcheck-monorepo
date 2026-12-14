#!/usr/bin/env bash
# © 2024–2026 TiltCheck Ecosystem. All Rights Reserved. Last Updated: 2026-12-14
# Copies the built TiltCheck web extension into the Safari Web Extension target.
# Usage (from repo root):
#   pnpm --filter @tiltcheck/chrome-extension build
#   bash apps/ios/scripts/sync-extension.sh
# Pass --build to run the extension build first.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
IOS_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
REPO_ROOT="$(cd "$IOS_DIR/../.." && pwd)"
EXT_DIR="$REPO_ROOT/apps/chrome-extension"
DIST_DIR="$EXT_DIR/dist"
DEST_DIR="$IOS_DIR/TiltCheckExtension/Resources"

if [[ "${1:-}" == "--build" ]]; then
  (cd "$REPO_ROOT" && pnpm --filter @tiltcheck/chrome-extension build)
fi

if [[ ! -f "$DIST_DIR/manifest.json" ]]; then
  echo "No built extension at $DIST_DIR. Run: pnpm --filter @tiltcheck/chrome-extension build" >&2
  exit 1
fi

# Clear old copies, keep the tracked placeholder files.
find "$DEST_DIR" -mindepth 1 \
  ! -name '.gitkeep' ! -name 'README.md' \
  -exec rm -rf {} +

# Copy the build. Source maps are left out of the app bundle.
(cd "$DIST_DIR" && find . -type f ! -name '*.map' -print0) | while IFS= read -r -d '' file; do
  mkdir -p "$DEST_DIR/$(dirname "$file")"
  cp "$DIST_DIR/$file" "$DEST_DIR/$file"
done

# Xcode needs the icons folder to exist for the folder reference in project.yml.
mkdir -p "$DEST_DIR/icons"

count=$(find "$DEST_DIR" -type f ! -name '.gitkeep' ! -name 'README.md' | wc -l | tr -d ' ')
echo "Synced $count files from $DIST_DIR to $DEST_DIR"
