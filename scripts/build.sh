#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p dist/host
# Extract the browser host from the exact commit used by the Shiki library.
rev=$(node -p 'JSON.parse(require("node:fs").readFileSync("shiki.lock", "utf8")).packages.find(p => p.name === "miyabi").rev')
cache=.cache/miyabi
if [[ ! -d "$cache" ]]; then git init -q --bare "$cache"; fi
if ! git -C "$cache" cat-file -e "$rev^{commit}" 2>/dev/null; then
  git -C "$cache" fetch --quiet --depth=1 https://github.com/ks250206/miyabi.git "$rev"
fi
for file in app.mjs dom.mjs state.mjs; do
  git -C "$cache" show "$rev:host/$file" > "dist/host/$file"
done
shiki build examples/catalog/src/lib.shiki --target js -o dist/catalog.mjs
cp host/iroha.mjs dist/host/
cp styles/iroha.css examples/catalog/web/* dist/
