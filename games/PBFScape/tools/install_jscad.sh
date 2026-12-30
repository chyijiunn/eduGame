#!/bin/sh
# Optional local installation; requires npm and network; does not overwrite assets.
set -eu
cd "$(dirname "$0")/.."
root="$PWD"; target="$root/libs/jscad"
[ ! -e "$target" ] || { echo 'libs/jscad already exists; not overwritten'; exit 1; }
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
cd "$tmp"; npm pack @jscad/modeling@2.12.1 --ignore-scripts --silent; tar -xzf jscad-modeling-2.12.1.tgz
[ -f package/dist/jscad-modeling.min.js ] && [ -f package/LICENSE ] || { echo 'Expected bundle/license missing'; exit 1; }
mkdir -p "$target"; cp package/dist/jscad-modeling.min.js "$target/"; cp package/LICENSE package/package.json "$target/"
[ ! -f package/NOTICE ] || cp package/NOTICE "$target/NOTICE"
echo 'JSCAD 2.12.1 installed.'
