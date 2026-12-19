#!/usr/bin/env bash
# Export Krita's saved composite and bake the game assets.
set -euo pipefail
cd "$(dirname "$0")/../.."
src=art/illumination
dest=frontend/public/assets
batch=$(mktemp -d)
trap 'rm -rf "$batch"' EXIT

if [[ $# == 0 ]]; then
  for file in "$src"/cards/*.kra; do
    id=$(basename "$file" .kra)
    unzip -p "$file" mergedimage.png > "$batch/$id.png"
    if [[ $id == devcard_back ]]; then
      cwebp -quiet -lossless -resize 256 340 "$batch/$id.png" -o "$dest/$id.webp"
    else
      cwebp -quiet -lossless "$batch/$id.png" -o "art/cards/masters/$id.webp"
    fi
  done
  bash tools/cards/encode_faces.sh art/cards/masters "$dest"
elif [[ $# != 1 || $1 != --goods-only ]]; then
  echo "Usage: $0 [--goods-only]" >&2
  exit 2
fi

for file in "$src"/goods/*.kra; do
  id=$(basename "$file" .kra)
  unzip -p "$file" mergedimage.png > "$batch/$id.png"
  if [[ -f "$src/goods/small/$id.kra" ]]; then
    unzip -p "$src/goods/small/$id.kra" mergedimage.png > "$batch/$id-small.png"
  fi
done
node - "$batch" <<'JS'
const fs = require("node:fs");
const { items } = require("./frontend/src/lib/resourceArt.json");
const batch = Object.fromEntries(Object.keys(items).map(id => {
  const small = id + "-small.png";
  const variant = { n: "01", file: id + ".png" };
  if (fs.existsSync(process.argv[2] + "/" + small)) variant.small = small;
  return [id, [variant]];
}));
fs.writeFileSync(process.argv[2] + "/manifest.json", JSON.stringify({ items: batch }));
JS
node frontend/scripts/resource-art.mjs --src "$batch"
