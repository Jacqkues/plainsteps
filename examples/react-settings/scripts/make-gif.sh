#!/usr/bin/env bash
# Records demo/benchmark.feature twice, red (feature not built yet) then green, and stitches a GIF.
set -euo pipefail
cd "$(dirname "$0")/.."
out=${1:-../../assets/red-to-green.gif}
tmp=$(mktemp -d)
pnpm exec bddgen -c playwright.demo.config.ts

VITE_UNFINISHED=1 DEMO_OUT="$tmp/red" pnpm exec playwright test -c playwright.demo.config.ts && {
  echo "expected the unfinished app to fail" >&2; exit 1; } || true
DEMO_OUT="$tmp/green" pnpm exec playwright test -c playwright.demo.config.ts

red=$(find "$tmp/red" -name '*.webm' | head -1)
green=$(find "$tmp/green" -name '*.webm' | head -1)
mkdir -p "$(dirname "$out")"
ffmpeg -loglevel error -y -i "$red" -i "$green" -filter_complex \
  "[0:v][1:v]concat=n=2:v=1[v];[v]fps=12,scale=520:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer:bayer_scale=4" \
  "$out"
echo "wrote $out ($(du -h "$out" | cut -f1))"
