#!/usr/bin/env bash
# Web-vs-firmware parity (v0.9): APP's JS engine (reference) vs the C++ port EntiteV09Engine.h, same seeds, same event runs.
# Usage: tools/test_parity_v09.sh [APP repo or dir, default /workspace/apps/entite-mallette-v09] [seeds, default 600]
# With a git repo, the PUSHED ref $APP_REF (default origin/v09-case) is extracted, so APP's uncommitted work never leaks in.
# APP_REF=WORKTREE uses the files as they are on disk.
# Compares byte for byte: puzzles of max(4*seeds, 2000) seeds + 4 edge seeds, and per seed: 1 perfect run (some with 1.5 s
# voices, some with every add-on flag on), 1 random run (400 events), + 12 trap runs every 6th seed. Uses the pushed engine as-is (no CLOCK / J8_MISS_SHAKE override). 0.9.2: CLOCK 720, J8_MISS_SHAKE false, wiggleUntil + view.hatch.wiggleA/B.
set -euo pipefail; cd "$(dirname "$0")"
APP=${1:-/workspace/apps/entite-mallette-v09}; N=${2:-600}
CXX="${CXX:-$(command -v g++ || echo "/home/box/opt/zig-venv/bin/python -m ziglang c++")}"
B=$(mktemp -d); trap 'rm -rf "$B"' EXIT
REF=${APP_REF:-origin/v09-case}
if [ "$REF" != WORKTREE ] && git -C "$APP" rev-parse -q --verify "$REF^{commit}" >/dev/null 2>&1; then
  echo "APP engine: $REF = $(git -C "$APP" log -1 --format='%h %ci %s' "$REF")"
  mkdir "$B/app"; git -C "$APP" archive "$REF" js | tar -x -C "$B/app"; APP="$B/app"
else echo "APP engine: files on disk in $APP"; fi
$CXX -std=c++17 -O2 -Wall -Wno-misleading-indentation parity_v09/replay.cpp -o "$B/replay"
if [ -f "$APP/js/v09/parity-vectors.json" ]; then   # APP's frozen vectors (seeds 0, 1, 3, 42): C++ must match them too
  node parity_v09/vectors.mjs "$APP/js/v09/parity-vectors.json" "$B/vec.txt"
  "$B/replay" "$B/vec.txt" "$B/vec-cpp.txt" 2>/dev/null
  if cmp -s "$B/vec.txt" "$B/vec-cpp.txt"; then echo "VECTORS OK: $(wc -l < "$B/vec.txt") seeds from parity-vectors.json match the C++ puzzles"; else echo "VECTORS FAIL:"; diff "$B/vec.txt" "$B/vec-cpp.txt"; exit 1; fi
else echo "parity-vectors.json not in $APP yet"; fi
node parity_v09/driver.mjs "$APP" "$B/js.txt" "$N"
"$B/replay" "$B/js.txt" "$B/cpp.txt"
runs=$(grep -c '^> run' "$B/js.txt"); puz=$(grep -c '^P ' "$B/js.txt"); lines=$(wc -l < "$B/js.txt")
if cmp -s "$B/js.txt" "$B/cpp.txt"; then
  echo "PARITY OK: $puz puzzles, $runs runs ($N seeds), $lines lines identical, 0 diffs"
else
  echo "PARITY FAIL: first differences:"; diff "$B/js.txt" "$B/cpp.txt" | head -20; exit 1
fi
