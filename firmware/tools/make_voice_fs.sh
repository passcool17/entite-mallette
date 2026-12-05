#!/usr/bin/env bash
# Hub LittleFS voice image for Entité v0.9.5 FR.
# No encoding, no filters: byte-copy only. The hub plays /v/<id>.mp3
# (entite_hub/hw.h voiceFileExists / AudioFileSourceLittleFS; game09.h playSay:
#  /v/<id>.mp3 or /v/<id>-<v1>[-<v2>].mp3 with values in key order).
# Source: audio-fr/v/*.mp3 (119 files, list voice-files-v095.txt from
# docs/voix-fr-lignes-v095.json @ 7d7634b / MANIFEST.md). Skip alt/ and _preview.
# Image: mklittlefs -p 256 -b 4096 -s 0xCE0000, flash at 0x310000 (do not flash here).
# Refuse unless exactly 119 files and the image fits.
set -euo pipefail
cd "$(dirname "$0")/.."
LIST="$(dirname "$0")/voice-files-v095.txt"
SRC="${VOICE_SRC:-/workspace/apps/entite-mallette-case/audio-fr}"
OUT="${VOICE_OUT:-$(pwd)/voice-image}"
IMAGE="$OUT/voix-littlefs.bin"
SIZE=$((0xCE0000))
PAGE=256
BLOCK=4096
NEED=119

if [[ ! -d "$SRC/v" ]]; then
  echo "ECHEC: source folder missing: $SRC/v" >&2
  exit 1
fi

mapfile -t EXPECTED < <(grep -v '^#' "$LIST" | grep -v '^$' | sed 's/\r$//')
if [[ ${#EXPECTED[@]} -ne $NEED ]]; then
  echo "ECHEC: $LIST has ${#EXPECTED[@]} names, expected $NEED" >&2
  exit 1
fi

# Manifest count (does not enumerate every file; the JSON list does).
if [[ -f "$SRC/MANIFEST.md" ]]; then
  if ! grep -qE '119[[:space:]]*/[[:space:]]*119' "$SRC/MANIFEST.md"; then
    echo "ECHEC: $SRC/MANIFEST.md does not say 119 / 119" >&2
    exit 1
  fi
else
  echo "ECHEC: $SRC/MANIFEST.md missing" >&2
  exit 1
fi

mapfile -t HAVE < <(find "$SRC/v" -maxdepth 1 -type f -name '*.mp3' -printf '%f\n' | sort)
# any non-mp3 in v/ is a refuse
extra_types=$(find "$SRC/v" -maxdepth 1 -type f ! -name '*.mp3' | wc -l)
if [[ "$extra_types" -ne 0 ]]; then
  echo "ECHEC: non-mp3 files in $SRC/v" >&2
  find "$SRC/v" -maxdepth 1 -type f ! -name '*.mp3' >&2
  exit 1
fi
if [[ ${#HAVE[@]} -ne $NEED ]]; then
  echo "ECHEC: $SRC/v has ${#HAVE[@]} mp3, expected $NEED" >&2
  exit 1
fi

python3 - "$SRC/v" "$LIST" <<'PY'
import sys
from pathlib import Path
src, list_path = Path(sys.argv[1]), Path(sys.argv[2])
want = [l.strip() for l in list_path.read_text().splitlines() if l.strip() and not l.startswith('#')]
have = sorted(p.name for p in src.iterdir() if p.suffix == '.mp3' and p.is_file())
missing = sorted(set(want) - set(have))
extra = sorted(set(have) - set(want))
if missing or extra:
    print(f"ECHEC: folder vs list — missing {len(missing)} extra {len(extra)}", file=sys.stderr)
    if missing: print("  missing:", ", ".join(missing[:20]), file=sys.stderr)
    if extra: print("  extra:", ", ".join(extra[:20]), file=sys.stderr)
    sys.exit(1)
print(f"list OK: {len(want)} names match {src}")
PY

MK=$(ls -d "$HOME"/.arduino15/packages/esp32/tools/mklittlefs/*/mklittlefs 2>/dev/null | tail -1 || true)
if [[ -z "${MK}" || ! -x "$MK" ]]; then
  echo "ECHEC: mklittlefs not found under ~/.arduino15/packages/esp32/tools/mklittlefs/" >&2
  exit 1
fi

STAGE=$(mktemp -d)
trap 'rm -rf "$STAGE"' EXIT
mkdir -p "$STAGE/v"
# byte-copy, keep filenames; never touch alt/ or _preview.mp3
for name in "${EXPECTED[@]}"; do
  cp -a -- "$SRC/v/$name" "$STAGE/v/$name"
done
staged=$(find "$STAGE/v" -maxdepth 1 -type f -name '*.mp3' | wc -l)
if [[ "$staged" -ne $NEED ]]; then
  echo "ECHEC: staged $staged files, expected $NEED" >&2
  exit 1
fi

mkdir -p "$OUT"
# refuse if packed data cannot fit the partition (mklittlefs exits non-zero)
if ! "$MK" -c "$STAGE" -p "$PAGE" -b "$BLOCK" -s "$SIZE" "$IMAGE" >/dev/null; then
  echo "ECHEC: mklittlefs failed (image does not fit 0x$(printf '%X' $SIZE)?)" >&2
  exit 1
fi

actual=$(stat -c%s "$IMAGE")
if [[ "$actual" -ne $SIZE ]]; then
  echo "ECHEC: image size $actual != $SIZE" >&2
  rm -f "$IMAGE"
  exit 1
fi

in_image=$("$MK" -l -p "$PAGE" -b "$BLOCK" -s "$SIZE" "$IMAGE" | grep -cE '/v/[^/]+\.mp3' || true)
if [[ "$in_image" -ne $NEED ]]; then
  echo "ECHEC: image lists $in_image mp3, expected $NEED" >&2
  rm -f "$IMAGE"
  exit 1
fi

sha=$(sha256sum "$IMAGE" | awk '{print $1}')
echo "OK: $IMAGE"
echo "  files: $NEED  size: $actual (0x$(printf '%X' $SIZE))"
echo "  sha256: $sha"
echo "  flash address: 0x310000 (do not flash from this script)"
