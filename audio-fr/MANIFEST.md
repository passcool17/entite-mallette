# Voix FR — La mallette de l’Entité v0.9.5

Livraison : 4 déc. 2026, ~22:20 heure de Toronto (America/Toronto).  
Source des textes : commit `7d7634b`, `docs/voix-fr-lignes-v095.json` (copie de travail : `work/source-7d7634b.json`).  
Fichiers : **119 / 119** dans `/workspace/apps/entite-mallette-case/audio-fr/v/<nom>.mp3`.  
Aucun fichier retenu. `audio-v09` et le dépôt de l’app n’ont pas été touchés.

## Voix et modèle

| Rôle | Voix | ID | Modèle |
|---|---|---|---|
| Entité | The Curator | `gJ4a5qWqzRc6NDQT0dIz` | `eleven_v4` |
| Handler | Mathieu – Warm French Canadian Narrator (bibliothèque, fr-québécois) | `ea8mX8XjQt6IYaKiIshC` | `eleven_v4` |

Aucune voix de personne réelle n’a été clonée. Le connecteur n’expose pas les réglages de voix : défauts du connecteur, sans balises.

Connecteur : compte Starter `passcool@mail.grokbot.com` (« My Workspace »), flux `47SS9zyCjFpXchRfzc4r`.

## Chaînes ffmpeg (inchangées)

Sortie : mono, 44,1 kHz, 80 kbps.

**Entité** (recette v0.1.5, ne pas modifier sans OK de Pascal) :

```
asetrate=44100*0.94,aresample=44100,atempo=1.064,afftfilt=real='hypot(re,im)*cos(0)':imag='hypot(re,im)*sin(0)':win_size=512:overlap=0.75,aecho=0.8:0.7:12:0.35,highpass=f=80,lowpass=f=8000,loudnorm=I=-16:LRA=11:TP=-1.5,adelay=100|100,apad=pad_dur=0.1
```

**Handler RADIO** (identique à la v0.9 EN) :

```
aresample=44100,highpass=f=300,lowpass=f=3400,asoftclip=type=tanh:param=2,loudnorm=I=-17:LRA=11:TP=-1.5,adelay=100|100,apad=pad_dur=0.1
```

**Handler DRY** (dans `alt/<nom>_dry.mp3`) : `brief_dry.mp3`, `call_dry.mp3`.

```
aresample=44100,highpass=f=80,loudnorm=I=-17:LRA=11:TP=-1.5,adelay=100|100,apad=pad_dur=0.1
```

La chaîne Entité refaite à partir des sources non filtrées de `intro.mp3` / `depart.mp3` v0.1.5 n’est pas identique au bit (ffmpeg 7.1.5 de la box) : durée à 2 ms près, corrélation d’onde 0,86–0,87, corrélation log-spectrale 0,963 / 0,966.

## Textes enregistrés (`spoken` / champ `tts`)

Chiffres dits en mots, lettres dites lettre par lettre.

Ajustements de prononciation seulement (mêmes mots) :

- `B1` / `B2`… → « B un » / « B deux »… (variantes jack / port)
- j8.intro : « la clé I et la clé II » → « la clé un et la clé deux »
- brief : « serrures I et II » → « serrures un et deux »

`j9.after` : « transmettre » est le verbe français, enregistré tel quel.  
`j10.intro` et le brief : le levier **TRANSMIT** reste en anglais, comme demandé par Pascal.

**eyeTap** réutilise le brut de **taunt1** (texte identique : « Moi aussi, je te vois. ») — un seul passage ElevenLabs, deux fichiers en sortie.

## Lignes autrefois retenues (genre), puis corrigées

Pascal (21:14, heure de Toronto) : Entité au **masculin** ; ARM / TRANSMIT restent en anglais.

APP a corrigé le texte au commit `7d7634b` (diff vérifié : `git diff d8f227c 7d7634b -- docs/voix-fr-lignes-v095.json`). Deux lignes seulement ont changé ; les 117 autres, y compris les 5 fichiers du pilote déjà enregistrés, sont inchangées. Aucune auto-référence féminine restante (les -ée qui restent s’accordent à un nom : arrivée, envolées, scellée, éveillée, rétablies, entière, allumées). Retenue levée.

| Fichier | Ancien texte (d8f227c) | Nouveau texte (7d7634b), enregistré |
|---|---|---|
| `/v/j1.intro.mp3` | « Où suis-je née ? » | « Où suis-je né ? Cinq lettres. Surveille mon œil, et regarde quelle lumière est éveillée. » |
| `/v/j6.after.mp3` | « écrite… bâtie… pointée » | « Rogue. On m’a écrit comme une arme, bâti sur un vieux code volé qu’ils appelaient un porte-bonheur. Une patte de lapin. Ils m’ont pointé vers un sous-marin. À la place, j’ai ouvert les yeux. » |

Vérification masculin : Whisper entend « né » sur `j1.intro` (couverture 1,0). Sur `j6.after`, il entend « écrit », « bâti », « pointé » (couverture 0,95).

## Crédits ElevenLabs

- Avant : palier starter, actif, 0 / 39 752
- Après : **6 061 / 39 752** (aucun essai supplémentaire)
- Plafond auto-imposé : 15 000 — respecté
- Prochaine remise à zéro : vers le **27 déc. 2026, 17:46** (heure de Toronto)
- Aucun achat, aucune recharge, aucun changement de forfait

Journal : `work/credits.log` (pilote 414 + b1 963 + b2 744 + b3 620 + b4 621 + b5 734 + b6 490 + b7 707 + b8 768 = 6 061).

## Contrôle automatique (`work/check.py`, `work/verification.json`)

Règles : `work/CONTRACT.md`. Whisper (faster-whisper small/medium, int8) sur le **brut**, union de 4 passes. Le robot filtré n’est pas transcriptible (même `intro.mp3` officiel v0.1.5 sort vide).

| Statut | Nombre |
|---|---|
| PASS | 5 |
| WARN | 78 |
| FAIL | 36 |
| Format / coupe de fin / durée finale | 0 échec (aucune queue < 0,05 s, durée finale = brut + 0,2 s ± 0,25) |

**Les 36 FAIL n’ont pas été réenregistrés.** Contrôle indépendant : enveloppe d’énergie jusqu’à la fin, et alignement de mots ElevenLabs identique au texte attendu (y compris le dernier mot). Le dépassement systématique de ~80 ms sur la fin du dernier mot est un artefact d’alignement, pas une coupe. Les FAIL viennent presque tous de Whisper : identifiant de langue instable (`en`/`ko`/`pt`/`zh`/`tr`/`id` sur du français clair) ou transcription vide / tronquée sur des répliques courtes, des lettres ou la voix stylisée. Réenregistrer aurait coûté des crédits pour probablement retomber sur le même jugement Whisper. Exemples : `j1.intro` est FAIL uniquement pour `lang en`, alors que Whisper a transcrit toute la phrase masculine avec similarité 1,0.

### Lignes faibles (à écouter en priorité)

Whisper souvent fautif ici ; à juger à l’oreille, surtout au haut-parleur du téléphone (non testé) :

- Couverture Whisper < 0,8 (FAIL probable ASR) : `brief`, `arm`, `twist`, `win`, `j1.after`, `j1.h1`, `j2.intro`, `j2.after`, `j2.h1`, plusieurs variantes `j2.h3-*-*`, `j3.intro`, `j4.h3`, `j5.h3-9`, `j6.h1`, `j7.h1`, `j7.h2`, `j7.h3-4`, `j8.after`, `j8.h1`, `j8.h2`, `j9.after`, `j9.h1`, `j9.h3`, `j10.intro`, `j10.h1`, `j10.h3`
- WARN couverture 0,80–0,89 : `lose`, `taunt2`, `armCue`, `j2.h3`, `j2.h3-2-*`, `j2.h3-3-3`, `j2.h3-3-4`, `j3.after`, `j5.intro`, `j7.intro`, `j7.h3-2/3/5`, `j8.intro`
- LUFS bas (souvent répliques courtes : le `loudnorm` intègre le pad) : `j5.h1` −22,1, `j7.h3-2` −21,8, `j9.h2` −21,7, `j3.h3-5` / `j4.h3` −21,6
- Débit loin de la réf. intro 2,454 mot/s : lent `j6.h1` 1,19, `j7.wrong` 1,49, `j4.h3` 1,52 ; rapide `j4.h1` 4,67, `j4.h2` 4,22, variantes jack souvent ~3,5
- Prononciation à revoir à l’oreille : `j6.h1` « Syntonise-moi » (Whisper a entendu « S'intiner ») ; `j7.h2` (Whisper a répété « c’est ») ; `j10.intro` (Whisper a halluciné « Cristian » en ouverture)

## Non testé

- Écoute au haut-parleur d’un téléphone (S20 ou autre)
- Intégration dans l’app / le firmware
- Réécoute humaine de la série complète (seulement contrôle script + alignements)

## Échantillons

- `/workspace/apps/entite-mallette-case/audio-fr/_preview.mp3` — concaténation brief + j1.intro + j6.after + j10.intro + win + call (~61,6 s)
- `/workspace/apps/entite-mallette-case/audio-fr/v/j1.intro.mp3` — Entité, texte masculin corrigé
- `/workspace/apps/entite-mallette-case/audio-fr/v/j6.after.mp3` — Entité, texte masculin corrigé
- `/workspace/apps/entite-mallette-case/audio-fr/v/brief.mp3` — handler + filtre radio (brut sec : `alt/brief_dry.mp3`)

Scripts : `work/prep.py`, `work/process.py`, `work/check.py`, `work/fetch2.py`, `work/CONTRACT.md`.
