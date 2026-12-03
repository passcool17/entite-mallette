#!/usr/bin/env bash
# Compile les 4 cartes (aucun flash). Usage : tools/build_all.sh   -> tailles dans sizes.txt
# v0.9 (ENTITE_V09=1, défaut) puis l'ancien jeu (ENTITE_V09=0) pour vérifier qu'il compile encore. LEGACY=0 : v0.9 seulement.
set -euo pipefail
cd "$(dirname "$0")/.."
A=${ARDUINO_CLI:-arduino-cli}; command -v "$A" >/dev/null || A=/home/box/.local/bin/arduino-cli
S3="esp32:esp32:esp32s3:FlashSize=16M,PSRAM=opi,CDCOnBoot=cdc,PartitionScheme=app3M_fat9M_16MB"
CYD="esp32:esp32:esp32"
: > sizes.txt
modes="1"; [ "${LEGACY:-1}" = 1 ] && modes="1 0"
for v in $modes; do
  for sk in entite_hub:$S3 entite_s3b:$S3 entite_cyd1:$CYD entite_cyd2:$CYD; do
    name=${sk%%:*}; fq=${sk#*:}; tag=$([ $v = 1 ] && echo v09 || echo legacy)
    echo "== $name ($tag, $fq)"
    out=$("$A" compile -b "$fq" --libraries libraries --warnings default --build-property "compiler.cpp.extra_flags=-DENTITE_V09=$v" --output-dir "bin-$name-$tag" "$name" 2>&1) || { echo "$out" | tail -30; exit 1; }
    echo "$out" | grep -E "Sketch uses|Global variables" | sed "s/^/$name ($tag): /" | tee -a sizes.txt
  done
done
echo "OK : 4 cartes compilees ($modes), 0 erreur (bin-*/ non versionnes)"
