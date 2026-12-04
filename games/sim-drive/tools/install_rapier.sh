#!/bin/sh
# Run from any location. Requires npm, tar, and network. Never overwrites a local installation.
set -eu
cd "$(dirname "$0")/.."
root="$PWD"; target="$root/libs/rapier"
[ ! -e "$target" ] || { echo 'libs/rapier already exists; not overwritten'; exit 1; }
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
cd "$tmp"; npm pack @dimforge/rapier3d-compat@0.19.3 --ignore-scripts --silent; tar -xzf dimforge-rapier3d-compat-0.19.3.tgz
# Compatibility package includes WASM embedded in the ESM module.
mod=$(find package -name rapier.mjs -print | head -n 1)
[ -n "$mod" ] && [ -f package/LICENSE ] || { echo 'Expected module or license missing; no install'; exit 1; }
mkdir -p "$target"; cp "$mod" "$target/rapier.mjs"; cp package/LICENSE "$target/LICENSE"; cp package/package.json "$target/package.json"
[ ! -f package/NOTICE ] || cp package/NOTICE "$target/NOTICE"
echo 'Rapier 0.19.3 local module installed.'
