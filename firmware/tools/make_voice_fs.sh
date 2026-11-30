#!/usr/bin/env bash
# Image LittleFS des voix du hub. Règle v0.1.5 (voix/RECETTE-VOIX.md) : on ne fabrique AUCUNE voix ici.
# Liste des répliques : textes/voix-fr.tsv ; MP3 = textes/mp3/<id>.mp3 sinon ceux du web (mp3Ready) ; intro et depart = les ORIGINAUX
# v0.1.5 figés (voix/raw/*_elevenlabs.mp3, md5 de la recette). Les répliques v0.3 (voix/v0.3/README.md) sont celles
# vérifiées recette ; les autres viennent de la passe v0.2.5g : listées « a_confirmer » dans _voix.txt.
# Aucun réencodage, aucun filtre ici : copie octet pour octet. Les autres répliques sont listées dans _absentes.txt
# (le hub les saute en silence et l'écrit au moniteur série).
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=images-voix; STAGE=$OUT/data; rm -rf "$STAGE"; mkdir -p "$STAGE/v"
python3 - "$STAGE/v" <<'PY'
import json, os, shutil, sys, hashlib
dst = sys.argv[1]; m = json.load(open('../voix/manifest.json'))
# Liste finale (30 nov.) : textes/voix-fr.tsv (id, texte, statut). Un MP3 final enregistré pour la mallette se dépose dans
# textes/mp3/<id>.mp3 (voix bot, recette v0.1.5) et passe AVANT le MP3 du web. MODIFIEE sans nouveau MP3 = ancien MP3 gardé
# en secours (ancien texte !) et listé dans _a_reenregistrer.txt.
fr = {l.split('\t')[0]: l.rstrip('\n').split('\t') for l in open('textes/voix-fr.tsv') if l.strip() and not l.startswith('#') and not l.startswith('id\t')}
cues = {c['id']: c for c in m['cues']}
ok, absent, redo = [], [], []
for i, (_, texte, statut) in fr.items():
    c = cues.get(i, {}); new = f"textes/mp3/{i}.mp3"
    f = '../' + (c.get('file') or f"voix/{i}.mp3")
    if i in ('intro', 'depart'): f = f"../voix/raw/{i}_elevenlabs.mp3"
    if os.path.exists(new): shutil.copyfile(new, f"{dst}/{i}.mp3"); ok.append(i)
    elif c.get('mp3Ready') and os.path.exists(f):
        shutil.copyfile(f, f"{dst}/{i}.mp3"); ok.append(i)
        if statut == 'MODIFIEE': redo.append(f"{i}\t{texte}")
    else:
        absent.append(f"{i}\t{statut}\t{texte}")
open(f"{dst}/_absentes.txt", 'w').write('\n'.join(absent) + '\n')
open(f"{dst}/_a_reenregistrer.txt", 'w').write('\n'.join(redo) + '\n')
print(f"{len(redo)} MP3 avec l'ANCIEN texte (a reenregistrer, voir _a_reenregistrer.txt)")
v03 = {x[:-4] for x in os.listdir('../voix/v0.3') if x.endswith('.mp3')}
open(f"{dst}/_voix.txt", 'w').write('\n'.join(f"{i}\t{'recette_v0.1.5' if i in v03 or i in ('intro','depart') else 'a_confirmer'}" for i in ok) + '\n')
print(f"{sum(1 for i in ok if i in v03 or i in ('intro','depart'))} verifiees recette (v0.1.5 + v0.3), le reste a confirmer")
for ref, md5 in (('intro', 'df8ad9e40818efb583eb7a0da2db5ee2'), ('depart', 'aa0f997bad504297867ba2abd007dd14')):
    h = hashlib.md5(open(f"{dst}/{ref}.mp3", 'rb').read()).hexdigest()
    print(f"{ref}.mp3 md5 {h} {'= v0.1.5 OK' if h == md5 else '!= v0.1.5 (VOIR RECETTE)'}")
print(f"{len(ok)} voix copiees, {len(absent)} absentes (voir {dst}/_absentes.txt)")
PY
MK=$(ls -d "$HOME"/.arduino15/packages/esp32/tools/mklittlefs/*/mklittlefs | tail -1)
"$MK" -c "$STAGE" -p 256 -b 4096 -s 0xCE0000 "$OUT/voix-littlefs.bin" >/dev/null
du -sh "$STAGE" "$OUT/voix-littlefs.bin"
echo "Flasher a 0x310000 (voir README)."
