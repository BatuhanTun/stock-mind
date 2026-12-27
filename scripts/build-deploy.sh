#!/usr/bin/env bash
set -euo pipefail

repo_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
artifacts="$repo_dir/.artifacts"
mkdir -p -- "$artifacts"
staging=$(mktemp -d "$artifacts/build.XXXXXXXX")
trap 'rm -rf -- "$staging"' EXIT

cd "$repo_dir"
./node_modules/.bin/esbuild services/api/main.ts \
  --bundle --platform=node --target=node24 --format=cjs --outfile="$staging/index.js"

(
  cd "$staging"
  TZ=UTC touch -t 200001010000 index.js
  TZ=UTC zip -q -X api.zip index.js
)

VITE_API_BASE_URL=/api VITE_PRODUCT_API_BASE_URL=/api \
  npm run build -w @stock-mind/web -- --outDir "$staging/web" --emptyOutDir

rm -rf -- "$artifacts/web"
mv -- "$staging/web" "$artifacts/web"
mv -- "$staging/api.zip" "$artifacts/api.zip"
