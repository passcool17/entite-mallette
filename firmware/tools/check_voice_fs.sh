#!/usr/bin/env bash
# Check the hub LittleFS voice image. Prints PASS / AVERT / ECHEC.
# Compares every file unpacked from the image to the source mp3, byte for byte.
set -euo pipefail
cd "$(dirname "$0")/.."
LIST="$(dirname "$0")/voice-files-v095.txt"
SRC="${VOICE_SRC:-/workspace/apps/entite-mallette-case/audio-fr}"
OUT="${VOICE_OUT:-$(pwd)/voice-image}"
IMAGE="${1:-$OUT/voix-littlefs.bin}"
SIZE=$((0xCE0000))
PAGE=256
BLOCK=4096
NEED=119
fails=0
warns=0
say() { printf '%s\n' "$*"; }
fail() { say "ECHEC: $*"; fails=$((fails+1)); }
warn() { say "AVERT: $*"; warns=$((warns+1)); }

MK=$(ls -d "$HOME"/.arduino15/packages/esp32/tools/mklittlefs/*/mklittlefs 2>/dev/null | tail -1 || true)
if [[ -z "${MK}" || ! -x "$MK" ]]; then
  fail "mklittlefs not found"
  say "ECHEC"
  exit 1
fi
if [[ ! -f "$IMAGE" ]]; then
  fail "image missing: $IMAGE"
  say "ECHEC"
  exit 1
fi

actual=$(stat -c%s "$IMAGE")
if [[ "$actual" -eq $SIZE ]]; then
  say "OK size: $actual = 0x$(printf '%X' $SIZE)"
else
  fail "image size $actual != $SIZE (0xCE0000)"
fi

mapfile -t EXPECTED < <(grep -v '^#' "$LIST" | grep -v '^$' | sed 's/\r$//')
if [[ ${#EXPECTED[@]} -ne $NEED ]]; then
  fail "$LIST has ${#EXPECTED[@]} names, expected $NEED"
fi

UNPACK=$(mktemp -d)
trap 'rm -rf "$UNPACK"' EXIT
if ! "$MK" -u "$UNPACK" -p "$PAGE" -b "$BLOCK" -s "$SIZE" "$IMAGE" >/dev/null; then
  fail "mklittlefs -u failed"
  say "ECHEC"
  exit 1
fi

# firmware layout: /v/<id>.mp3 at the LittleFS root
mapfile -t IMG < <(find "$UNPACK" -type f -name '*.mp3' -printf '%P\n' | sort)
# normalize: expect paths v/<name>.mp3
img_names=()
for p in "${IMG[@]+"${IMG[@]}"}"; do
  if [[ "$p" != v/*.mp3 ]]; then
    fail "unexpected path in image: $p (firmware looks up /v/<id>.mp3)"
  else
    img_names+=("${p#v/}")
  fi
done
if [[ ${#img_names[@]} -ne $NEED ]]; then
  fail "image has ${#img_names[@]} mp3, expected $NEED"
else
  say "OK count: ${#img_names[@]} files in image (/v/<id>.mp3)"
fi

python3 - "$SRC/v" "$UNPACK/v" "$LIST" <<'PY' || fails=$((fails+1))
import hashlib, sys
from pathlib import Path
src, unpacked, list_path = map(Path, sys.argv[1:])
want = [l.strip() for l in list_path.read_text().splitlines() if l.strip() and not l.startswith('#')]
def sha(p):
    h = hashlib.sha256()
    with p.open('rb') as f:
        for chunk in iter(lambda: f.read(1 << 16), b''):
            h.update(chunk)
    return h.hexdigest()
missing_src = []
missing_img = []
mismatch = []
ok = 0
for name in want:
    a, b = src / name, unpacked / name
    if not a.is_file():
        missing_src.append(name); continue
    if not b.is_file():
        missing_img.append(name); continue
    if a.read_bytes() != b.read_bytes():
        mismatch.append(f"{name} src={sha(a)} img={sha(b)}")
    else:
        ok += 1
        print(f"  OK {name}  sha256={sha(a)}")
extra = sorted(p.name for p in unpacked.iterdir() if p.suffix == '.mp3') 
extra = [n for n in extra if n not in set(want)]
rc = 0
if missing_src:
    print(f"ECHEC: {len(missing_src)} listed files missing in source", file=sys.stderr); rc = 1
if missing_img:
    print(f"ECHEC: {len(missing_img)} listed files missing in image", file=sys.stderr); rc = 1
if mismatch:
    print(f"ECHEC: {len(mismatch)} byte mismatches:", file=sys.stderr)
    for line in mismatch: print("  "+line, file=sys.stderr)
    rc = 1
if extra:
    print(f"ECHEC: extra files in image: {', '.join(extra)}", file=sys.stderr); rc = 1
print(f"OK byte-for-byte: {ok}/{len(want)}")
sys.exit(rc)
PY

# used / free estimate (LittleFS block rounding)
set +e
python3 - "$UNPACK" "$SIZE" "$BLOCK" <<'PY'
import math, os, sys
from pathlib import Path
root, size, block = Path(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3])
payload = 0
blocks = 0
n = 0
for p in root.rglob('*'):
    if p.is_file():
        n += 1
        sz = p.stat().st_size
        payload += sz
        blocks += math.ceil(sz / block) + 1  # data + inode, approximate
used = blocks * block
free = size - used
print(f"OK payload: {payload} bytes in {n} files")
print(f"OK free (approx, block={block}): {free} bytes ({free/1024/1024:.2f} MiB used-est {used/1024/1024:.2f} MiB / partition {size/1024/1024:.2f} MiB)")
if used > size:
    print("ECHEC: estimated used space exceeds partition", file=sys.stderr)
    sys.exit(1)
if free < 1024*1024:
    print("AVERT: less than 1 MiB estimated free", file=sys.stderr)
    sys.exit(2)
PY
fs_rc=$?
set -e
if [[ $fs_rc -eq 1 ]]; then fails=$((fails+1)); fi
if [[ $fs_rc -eq 2 ]]; then warns=$((warns+1)); fi

# names the firmware can load: /v/<id>.mp3 already checked; also no subdirs
extra_dirs=$(find "$UNPACK" -type d ! -path "$UNPACK" ! -path "$UNPACK/v" | wc -l)
if [[ "$extra_dirs" -ne 0 ]]; then
  fail "unexpected directory in image (firmware only reads /v/<id>.mp3)"
fi

img_sha=$(sha256sum "$IMAGE" | awk '{print $1}')
say "OK image sha256: $img_sha"

if [[ "$fails" -gt 0 ]]; then
  say "ECHEC ($fails fail, $warns avert)"
  exit 1
fi
if [[ "$warns" -gt 0 ]]; then
  say "AVERT ($warns avert)"
  exit 0
fi
say "PASS"
exit 0
