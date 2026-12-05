# La mallette de l’Entité

Simulateur web (PWA, téléphone d’abord, portrait 412×915 et paysage 915×412) de la mallette de désamorçage
ESP32 de PassCool_17, dans une valise Lykus HC-3010. Un seul joueur : l’Entité dicte tout à voix haute, ment, et
presse pendant que tu choisis. Aucune réponse calculée n’est écrite (sauf `?debug=1`).

Lien : https://passcool17.github.io/entite-mallette/

## Version 0.9.5 (5 déc. 2026) — français (Québec), manuel dans l'application

État : **en ligne** (5 déc. 2026). Go de Pascal le 5 déc. à 8 h 03, heure de Toronto (« go publier l'Entité »). Cache : `entite-mallette-v0.9.5-fr-case2`. Build : `9cd65d7`. Testeur QA : PASS sur l’aperçu `9cd65d7` (5 déc., delta voix : CI verte, gains, TTS, victoire tactile graine 1). La v0.9.4 est gardée telle quelle dans Prototypes : https://passcool17.github.io/entite-mallette-v094/ (dépôt passcool17/entite-mallette-v094, cache `entite-mallette-v094-0.9.4`, build `678d429`, fusion `0b109a1`). Le service worker garde les caches des archives `v015-` à `v094-`. Voix françaises 119/119 (liste `7d7634b`, masculin) : en français l'app joue `audio-fr/v/`, en anglais `audio/v/`, `?voix=tts` reste disponible. Dix-sept répliques FR trop basses ou trop fortes reçoivent un gain à la lecture (cible −17,5 LUFS, vrai pic plafonné sous −1 dBTP) ; les fichiers mp3 ne sont pas réencodés. En mode `?voix=tts`, les mp3 de voix ne sont plus préchargés. La CI installe ffmpeg pour le contrôle ffprobe. Le moteur est inchangé (`engine.js` VERSION 0.9.2, vecteurs de parité identiques). La disposition paysage 870 px n'a pas été touchée.

- **Français par défaut**, anglais en option : `?lang=en` ou `?lang=fr`, et un bouton dans le manuel (choix retenu dans `localStorage`, clé `entite-mallette.v09.lang`). Les textes sont dans `strings/v09-fr.json` et `strings/v09-en.json` (mêmes clés). Accents affichés (é è à ç ô î ù « »), espaces insécables devant `: ? ! »`.
- **Manuel dans l'application** (bouton **?** dans la barre d'outils, zone tactile de 45 px). Une page d'introduction, puis une page par épreuve (`cal`, J1 à J10 et l'appel) : but, commandes sur la valise et sur le téléphone, exemple, erreurs et temps, indices. Les textes du manuel **ne sont pas dits** (aucune réplique Voix). Le chrono **ne s'arrête pas** pendant la lecture : le manuel le dit clairement et affiche l'heure en direct. Fermer le manuel (✕, Échap, ou le bord sombre) ramène à la même épreuve, dans le même état. Les exemples sont inventés : ils ne donnent pas les vrais mots (OCEAN, ROGUE, EUGOR) ni un vrai code des graines 0 à 9999.
- **Voix.** Liste `docs/voix-fr-lignes-v095.md` / `.json` (commit `7d7634b`, masculin). **119 enregistrements français** dans `audio-fr/v/` (mêmes noms que `audio/v/`, mono 44,1 kHz 80 kbps). En français, l'app joue ces fichiers ; `?lang=en` joue les enregistrements anglais ; `?voix=tts` (ou le bouton du manuel) utilise la synthèse du téléphone (`fr-CA` si disponible). Les légendes suivent la langue et le défilement suit la durée du mp3 (dernière ligne visible ≥ 2 s). Notes de livraison : `audio-fr/MANIFEST.md` (`eyeTap` = même enregistrement que `taunt1`). Les copies « dry » du handler ne sont pas livrées dans l'app. Dix-sept répliques hors cible ont un gain à la lecture dans `js/v09/voice-gain.js` : les 15 plus basses que −20 LUFS (dont `j5.h1`, `j7.h3-2`, `j9.h2`) montent d’environ +0,8 à +1,1 dB seulement, à cause du plafond de vrai pic (sous −1 dBTP), et restent donc un peu plus basses que la médiane (−17,4 LUFS) ; `j3.intro` (−15,5) et `j7.h2` (−15,7) baissent jusqu’à −17,5 LUFS.
- **Plaques.** Textes traduits (RÉCUPÉRÉ, ACCÈS AU NOYAU, SONAR BÂBORD/TRIBORD, TRAPPE A/B, bandeau « NE PAS TRANSMETTRE · NOYAU FERMÉ »). Les leviers restent **ARM** et **TRANSMIT** (choix de Pascal du 4 déc. 21 h 14). Le bouton des cadres turquoise n'affiche plus le texte « FR » (icône, pour ne pas le confondre avec la langue).
- **Légendes longues.** Une réplique plus longue que le cadre (souvent le briefing) défile vers le haut pendant qu'elle est dite, pour que la fin reste lisible. Avec « réduire les animations », on peut faire défiler à la main.
- **Contrôle :** `npm run check:v09` (ajoute `tests/v09-fr.mjs`, `tests/v09-manual.mjs`, `tests/v09-caption.mjs`, `tests/v09-fr-voices.mjs`). Paramètres de plus : `?lang=fr|en`, `?voix=tts`.
- **Pas dans cette version :** fusion dans `main`, publication en ligne, correctif paysage 870 px, changement de moteur, flashage de la valise réelle.

**Ce qui marche :** les textes français (et l'anglais en option) sur les plaques, les légendes, le manuel et les répliques ; les indices J1 (OCEAN), J6 (ROGUE) et J10 (EUGOR) restent valides sans changer le moteur ; le bouton ? ouvre le manuel sur l'épreuve en cours ; le chrono continue ; les tests `check:v09` passent en local ; les rectangles des contrôles en portrait et en paysage restent ceux de la 0.9.4 (`678d429`), à l'exception des plaques un peu plus larges ou hautes et du nouveau bouton ?.

**Ce qui reste faible :** les répliques FR les plus douces restent environ 1 dB trop basses (plafond de vrai pic, jusqu’à −21,15 LUFS) ; « REQUISE . » se retrouve seul sur une ligne ; en paysage on ne voit que deux lignes de légende à la fois ; l'autocollant « ACCÈS AU NOYAU » passe sur trois lignes ; en 360×800 la légende reste dans le coin étroit sous le CYD 2 (disposition 0.9.4).

**Ce qui n'est pas testé :** le vrai Galaxy S20 FE, Safari et iOS, Firefox, l'écoute complète des 119 répliques, les écrans de victoire et de défaite en 870 px. Choix de Pascal du 4 déc. 21 h 14 déjà appliqués : l'Entité se dit au masculin (« né », « bâti », « pointé ») ; les leviers restent ARM et TRANSMIT.

**Prochaines étapes :** installer cette version dans la vraie mallette (plan relu par Électronique ; image des voix à préparer par Électronique ; Pascal flashe lui-même, rien n’est flashé pour l’instant). Le correctif 870 px n’est pas demandé.

## Version 0.9.4 (4 déc. 2026) — audio plus léger, muet retenu, toucher en paysage

État : remplacée par la 0.9.5, archive figée à https://passcool17.github.io/entite-mallette-v094/ (dépôt passcool17/entite-mallette-v094, cache `entite-mallette-v094-0.9.4`, build `678d429`, fusion `0b109a1`). Go de Pascal le 4 déc. à 18 h 29 (« Publie la 0.9.4 avec cette limite après QA »). Testeur QA : PASS portrait et paysage sur l’aperçu `678d429` (4 déc.). La v0.9.3 reste à https://passcool17.github.io/entite-mallette-v093/ (dépôt passcool17/entite-mallette-v093, cache `entite-mallette-v093-0.9.3`, build `34f70bf`). `?musicrate=main` reste disponible : Pascal n’a pas encore écouté la musique.

Les 5 choix de Pascal (revue du 4 déc.) :

1. **Charger seulement les sons proches, et réessayer un fichier raté.** Au premier tap : les 28 effets (~0,2 Mo, 4 à la fois, ceux du clavier et des leviers d’abord) et la musique m1. Les voix se chargent par fenêtre : l’étape en cours (avec ses variantes d’indice 3) et l’étape suivante, plus les répliques possibles partout (moqueries, « no hint », TX trop tôt). « lose » seulement quand il reste ≤ 3 min. La musique de la section suivante est téléchargée 8 s après le début de la section en cours. Un fichier en échec est réessayé 2 fois (+0,6 s, +2 s), puis oublié : il sera redemandé plus tard, jamais gardé en échec. Un 404 (fichier qui n’existe pas) n’est demandé qu’une fois par visite. Code : `js/v09/prefetch.js` (fenêtre, sans DOM) et `js/v09/audio.js`.
2. **Musique plus légère à décoder.** La musique se décode dans son propre AudioContext à 32 kHz, toujours en stéréo. Les mesures sur fichier ne montrent rien au-dessus de ~14 kHz ; Pascal n’a pas encore écouté, donc on ne dit pas que ça sonne pareil. Une boucle décodée prend 2/3 de la mémoire d’avant (m1 : 55,8 → 37,2 Mo). On garde -16 LUFS, le fondu de boucle et le ducking (le ducking agit sur ce contexte). Pour comparer sur le téléphone, `?musicrate=main` remet la musique sur le contexte principal (chemin 0.9.3). Fichiers A/B et chiffres : `/workspace/apps/entite-mallette-case/audio-v09/compare-v094/` sur la box (voir `COMPARE.md`). Safari / iOS garde le chemin 0.9.3 (un 2ᵉ contexte à une autre fréquence y a déjà craqué) : non testé.
3. **Les zones tactiles du CYD 2 ne sont plus réécrites à chaque image.** `layoutHits()` ne tourne que quand l’écran change de mode (indice, pupille, chiffres J9) ou après un redimensionnement. Avant : ~1 700 accès par seconde (styles + lecture de la taille de l’écran) ; maintenant : 0 au repos. Le compteur `RecalcStyleCount` ne baisse pas (~720 en 12 s, avant comme après) : il vient des animations CSS (levier ARM qui pulse, valise qui parle), pas de ces zones.
4. **Le bouton muet est retenu** après un rechargement (`localStorage`, clé `entite-mallette.v09.muted`). `?mute=1` / `?mute=0` passent avant.
5. **Paysage : toutes les zones tactiles à 44 px sur 915 px de large et plus (go de Pascal du 4 déc., 16 h 38 : « bouger un peu le dessin »).** Sur un téléphone en paysage (915×412, 915×388, 915×360, 960×390), la disposition passe en mode `data-land="wide"` : couvercle (CYD 1 + prises) | boutons rotatifs (ports au-dessus, leviers, horloge et serrures en dessous) | clavier (trappes en dessous) | croix + CYD 2. Mêmes pièces, même style ; seules les positions changent, et les boutons rotatifs gardent leur taille visible (la zone de 44 px est invisible). Mesuré en 915×412 : 0 contrôle sous 44 px sur 59 (avant : 42/53 sous 44). Portrait, ordinateur (1280×800, 1920×1080) et 1024×500 : rectangles identiques à la 0.9.3 (0 écart > 0,75 px). **Limite :** le mode large (`data-land="wide"`) commence entre 881 et 890 px de large. Dès ~890 px (915×412, 915×388, 915×360) : 0 contrôle sous 44 px (53 mesurés par le Testeur QA ; plus petite zone 45 px). Sous ~890 px (880×360, 844×390, 800×360, 740×360, et un S20 FE avec la barre de 3 boutons, environ 870 px), l’ancienne disposition est gardée : 44 à 45 contrôles sur 53 restent sous 44 px (plus petite : 33–35 px). Les trappes A/B font 21–25 px si on les compte aussi. Le mode large n’est jamais pris sans la colonne des boutons du haut (sinon ils couvriraient le clavier). `?musicrate=main` remet la musique sur le chemin 0.9.3. Code : `html[data-land="wide"]` dans `css/case09.css`, choix dans `fitStage()` (`sim.js`).

Version du moteur inchangée (`engine.js` VERSION 0.9.2, vecteurs de parité identiques). Voix et fichiers de voix inchangés. Pas de micrologiciel.

## Version 0.9.3 (4 déc. 2026) — toucher, musique, voix anglaises temporaires

État : remplacée par la 0.9.4, archive figée à https://passcool17.github.io/entite-mallette-v093/ (dépôt passcool17/entite-mallette-v093, cache `entite-mallette-v093-0.9.3`, build `34f70bf`). Go de Pascal le 4 déc. à 5 h 59 (« Publie la 0.9.3 en ligne »). Testeur QA : PASS léger sur l’aperçu `34f70bf` (3 déc.). La v0.9.2 reste à https://passcool17.github.io/entite-mallette-v092/ (dépôt passcool17/entite-mallette-v092, cache `entite-mallette-v092-0.9.2`).

Dix jeux J1–J10 + le faux appel, chrono **12:00**, textes en anglais seulement (`strings/v09-en.json`). Matériel v0.8 seulement : pas de socle cristal ni de NFC ; « cristal » = la clé en croix I+II. Les drapeaux lumières et vibration restent **éteints** par défaut (`?hw=lights,vibe`). Le moteur `js/v09/engine.js` n’a pas changé (VERSION 0.9.2) ; les vecteurs de parité sont les mêmes.

- Simulateur en ligne : `index.html` (la page d’accueil). Même jeu : `case09.html`.
  Paramètres : `?seed=N`, `?ep=j1…j10|call`, `?hw=lights,vibe`, `?fast=1`, `?debug=1`, `?frames=turq`, `?mute=1`, `?assets=0`.
- Contrôle : `npm run check:v09` (logique, toucher, zones, deux doigts, audio, parties graines 1 et 3, souris bureau).
- Apparence v0.9.3 (plaques, bandeau, boîtier usé) ; les cadres turquoise restent **éteints** par défaut (bouton FR ou `?frames=turq`).
- Toucher : le bouton au centre des molettes s’enfonce vraiment ; chaque contrôle réagit ; ligne d’instruction visible (`#live`) et compteur d’étape (ex. « J1 · 1/11 ») ; J10 se gagne à deux doigts (un doigt tient la pupille, l’autre tire TRANSMIT ; événements pointeur, pas `click`).
- Audio (chargement à la demande, après le premier geste) : 6 pistes de musique à environ −16 LUFS (boucles avec fondu, la musique baisse sous la voix, bouton muet), 28 effets, 119 voix anglaises temporaires (remplacement par la synthèse si un fichier manque). « He told you » pour le faux appel (`callTrap`).
- Correctifs : plus d’erreur Firefox au Reset en cours de partie ; police Chakra Petch lue par Firefox ; plaques SONAR dans le couvercle ; bandeau « DO NOT TRANSMIT BEFORE CORE OPEN » sur une ligne.

**Ce qui marche :** les 10 jeux et le faux appel (y compris J10 à la souris et, en émulation, à deux doigts), le chrono 12:00, la consigne à l’écran, le compteur d’étape, le bouton au centre des molettes, les zones tactiles d’au moins 44 px en portrait téléphone et sur bureau, le d-pad entier dans sa base, les boutons du haut qui ne recouvrent pas CYD 1 à 360×800, la musique et les voix qui partent après un tap, 0 erreur console sur les tests automatiques, le Reset Firefox.

**Ce qui reste faible :** en paysage téléphone (915×412, 800×360) beaucoup de zones tactiles restent sous 44 px (plus petite : 38 px à 915×412, 33 px à 800×360) — le correctif d’agencement n’a pas été demandé ; le bouton muet n’est pas retenu après un rechargement ; le mot « core » reste sur les plaques et le bandeau ; les joints des boucles musicales n’ont été mesurés que sur le fichier, pas écoutés.

**Ce qui n’est pas testé :** le vrai Galaxy S20 FE (y compris J10 à deux doigts), Safari et iOS, l’écoute humaine de la musique et des voix, le toucher dans Firefox, la parité firmware sur cette version côté Électronique, l’orientation écran (rotation 3, USB à l’ouest) sur le banc.

## Version 0.9.2 (3 déc. 2026) — 10 jeux pour la valise physique

État : remplacée par la 0.9.3, archive figée à https://passcool17.github.io/entite-mallette-v092/ (cache `entite-mallette-v092-0.9.2`, moteur `74b15e2`). Go de Pascal le 3 déc. 15 h 06 (« ok go »), 15 h 47 (« go pour l’app ») et 17 h 03 (narration et épreuves sur les pièces prévues de la v0.8 ; publication après tests et PASS de Testeur QA). La v0.8.3 reste à https://passcool17.github.io/entite-mallette-v083/.

Nouveaux jeux pour la **vraie valise** : 10 jeux J1–J10 + le faux appel, chrono **12:00** (Pascal, 3 déc. 15 h 45 ; les voix comptent, l’horloge ne s’arrête pas),
textes en anglais seulement (`strings/v09-en.json`, le français viendra plus tard). Matériel v0.8 seulement : pas de socle cristal ni de NFC ; « cristal » = la clé en croix I+II tournée dans les deux serrures Gebildet. Les drapeaux lumières des leviers et vibration restent **éteints** par défaut (`?hw=lights,vibe`) ; `flags.crystal` reste à 0 (J10 se gagne avec TRANSMIT, le doigt sur la pupille).

- Simulateur en ligne : `index.html` (la page d’accueil). Même jeu : `case09.html`.
  Paramètres : `?seed=N`, `?ep=j1…j10|call` (départ direct), `?hw=lights,vibe` (ajouts non achetés), `?fast=1`, `?debug=1`.
- Moteur de jeu pur (même logique pour le firmware) : `js/v09/engine.js` VERSION 0.9.2. Protocole partagé : `docs/v09-protocol.md` + `js/v09/protocol.json`.
- Contrôle : `npm run check:v09` (logique graines 0..999 + parties complètes graines 1 et 3 en 412×915 et 915×412).

**Ce qui marche :** les 10 jeux et le faux appel, le chrono 12:00, les indices « ? », la page tient sans défilement en 412×915 et 915×412, toutes les cibles tactiles font au moins 44 px, le clavier et les clés de J8 sont bien séparés, les clés à loquet de J8, les pénalités, rejouer depuis l’écran de fin, les états de l’œil (dont le 6e, `twin`), plus de bascule `.wiggle` des trappes à l’arrêt, textes alignés sur la clé en croix, pas de contrôle « socle du cristal ».

**Ce qui reste faible :** les voix sont encore la synthèse du navigateur (placeholders ; 5 répliques de la 0.9.2 à réenregistrer plus tard) ; en paysage les fils sont un peu transparents (opacité 0,5) ; les deux yeux de J9/J10 sont distincts mais pas encore dessinés comme une fusion complète.

**Ce qui n’est pas testé :** le vrai Galaxy S20 FE, le vrai écran tactile résistif du CYD, les voix françaises, la parité firmware sur cette version côté Électronique, l’orientation écran (rotation 3, USB à l’ouest) sur le banc.

## Version 0.9.1 (3 déc. 2026)

Première mise en ligne des 10 jeux (moteur `d42efb9`, cache `entite-mallette-v0.9.1-case`). Remplacée par la 0.9.2.

Archive figée de la v0.1.5 (commit db2b57ad) : https://passcool17.github.io/entite-mallette-v015/
(dépôt passcool17/entite-mallette-v015, cache séparé `entite-mallette-v015-0.1.5`).

Archive figée de la v0.2.6a (commit 7d2ea7b) : https://passcool17.github.io/entite-mallette-v026a/
(dépôt passcool17/entite-mallette-v026a, cache séparé `entite-mallette-v026a-0.2.6a`).

Archive figée de la v0.4.0 (commit d7c1ba2, plan v0.8, n° de série à lettres sur les molettes) : https://passcool17.github.io/entite-mallette-v040/
(dépôt passcool17/entite-mallette-v040, cache séparé `entite-mallette-v040-0.4.0`).

Archive figée de la v0.3.2 (commit 5e9d940, avant la refonte : trois trappes, trois serrures) : https://passcool17.github.io/entite-mallette-v032/
(dépôt passcool17/entite-mallette-v032, cache séparé `entite-mallette-v032-0.3.2`).

Archive figée de la v0.5.4 (commit 588d947, moquerie après la consigne) : https://passcool17.github.io/entite-mallette-v054/
(dépôt passcool17/entite-mallette-v054, cache séparé `entite-mallette-v054-0.5.4`).

Archive figée de la v0.7.5 (commit ec1cf1b, dernier parcours en 12 étapes de l’ancienne série, en français) : https://passcool17.github.io/entite-mallette-v075/
(dépôt passcool17/entite-mallette-v075, cache séparé `entite-mallette-v075-0.7.5`).

Archive figée de la v0.8.0 (commit 0e8377e, les 12 épreuves sur la valise 2D, avant la ligne du clavier sur le CYD 2) : https://passcool17.github.io/entite-mallette-v080/
(dépôt passcool17/entite-mallette-v080, cache séparé `entite-mallette-v080-0.8.0`).

Archive figée de la v0.8.1 (commit e0f5585, ligne « # = enter  * = clear » sur le CYD 2, encore 12 épreuves avec le Menteur) : https://passcool17.github.io/entite-mallette-v081/
(dépôt passcool17/entite-mallette-v081, cache séparé `entite-mallette-v081-0.8.1`).

Archive figée de la v0.8.2 (commit b6b6c0c, 11 épreuves sans le Menteur, Regard et Dernière coupe en mono, voix de synthèse) : https://passcool17.github.io/entite-mallette-v082/
(dépôt passcool17/entite-mallette-v082, cache séparé `entite-mallette-v082-0.8.2`).

Archive figée de la v0.8.3 (commit 881732c, 11 épreuves, 15 répliques anglaises en MP3) : https://passcool17.github.io/entite-mallette-v083/
(dépôt passcool17/entite-mallette-v083, cache séparé `entite-mallette-v083-0.8.3`).

Archive figée de la v0.6.2 (commit 2d72acbe, 20 mots simples, indice 3 = 1re et 2e lettre) : https://passcool17.github.io/entite-mallette-v062/
(dépôt passcool17/entite-mallette-v062, cache séparé `entite-mallette-v062-0.6.2`).

## Version 0.8.3 (2 déc. 2026) — répliques anglaises de base (MP3)

État : remplacée par la 0.9.1, archive figée à https://passcool17.github.io/entite-mallette-v083/ (cache `entite-mallette-v083-0.8.3`). Go de Pascal le 2 déc. (« Publie la 0.8.3 maintenant »). La v0.8.2 reste à https://passcool17.github.io/entite-mallette-v082/.

Les 15 fichiers `voix/en/<id>.mp3` sont branchés (`voix/en/manifest.json`, `js/v08/voice-en.js`). `say()` joue le MP3 s’il est prêt, sinon la synthèse. Indices, chiffres de Gaze, indices de Last Cut et les deux lignes optionnelles restent en synthèse. Les MP3 français ne sont pas touchés.

## Version 0.8.2 (2 déc. 2026) — plus de Menteur, Regard et Dernière coupe en mono

État : remplacée par la 0.8.3, archive figée à https://passcool17.github.io/entite-mallette-v082/ (cache `entite-mallette-v082-0.8.2`). Go de Pascal le 2 déc. à 19 h 55 (« Retire le Menteur et mets le Regard et la Dernière coupe en mono ») et le 2 déc. (« Publie la 0.8.2 maintenant »). La v0.8.1 reste à https://passcool17.github.io/entite-mallette-v081/.

- 11 épreuves (Liar / le Menteur retiré de l’ordre seulement : le code `ep-liar.js` est conservé). Ordre : 1 Code Breaker, 2 Next in Line, 3 Jack Logic, 4 Word Lock, 5 Bar Flip, 6 Safecracker, 7 Simon, 8 Gaze, 9 Clock Lock, 10 Last-Second Cut, 11 Final Handshake. L’écran de fin affiche n/11.
- Trappes A/B : plus utilisées comme portes du Menteur. Safecracker ouvre encore la trappe B en récompense. Rien n’est déplacé.
- Trust the Gaze et Last-Second Cut : plus de panoramique gauche/droite. Les indices tiennent sans stéréo (chiffres gauche/droite dans le bandeau pour Gaze ; indices numérotés dans le bandeau pour Last Cut).
- Halo des barrettes 1 et 5 : c’était branché pour Liar seulement, donc il ne joue plus dans une partie normale. Le halo hors Liar reste côté Électronique. Notes : `docs/v08-case-hardware.md`.
- Liste Voix mise à jour : `voix/v08-en-needed.md` (lignes Liar retirées ; répliques Gaze / Last Cut ajoutées ou ajustées).

## Version 0.8.1 (2 déc. 2026) — « # = enter  * = clear » sur le CYD 2

État : remplacée par la 0.8.2, archive figée à https://passcool17.github.io/entite-mallette-v081/ (cache `entite-mallette-v081-0.8.1`). Go de Pascal le 2 déc. à 19 h 55 (« Publie l'indice maintenant »). La v0.8.0 reste à https://passcool17.github.io/entite-mallette-v080/.

- Sous les chiffres du clavier, le CYD 2 affiche « # = enter  * = clear » (`keypad.hint`). Ça tient en portrait 412×915 et en paysage 915×412, sans chevauchement ni défilement.
- Sur Trust the Gaze, la courte note « Listen. Watch the eye. » a été retirée du CYD 2 (elle était coupée en portrait une fois la ligne ajoutée) ; le bandeau garde la consigne complète.
- Liste des répliques anglaises pour Voix : `voix/v08-en-needed.md`. Fichiers prévus dans `voix/en/<id>.mp3` (les MP3 français dans `voix/<id>.mp3` ne sont pas touchés). Pas encore branchés dans le jeu.

## Version 0.8.0 (2 déc. 2026) — les 12 nouvelles épreuves sur la valise 2D

État : remplacée par la 0.8.1, archive figée à https://passcool17.github.io/entite-mallette-v080/ (cache `entite-mallette-v080-0.8.0`). Go de Pascal le 2 déc. à 16 h 12 (« go en ligne »), après « Oui, bonne direction, go pour les 10 autres épreuves ». La v0.7.5 reste à https://passcool17.github.io/entite-mallette-v075/.

- Le jeu (`index.html`, `js/v08/case.js`) se joue **sur le simulateur 2D de la vraie valise** (même plan que la v0.7.5 : œil, câbles, prises, barrettes, molettes, clavier, joystick, trappes A/B, clés I/II, ARM / TRANSMIT, CYD 2). Ce n’est plus un bac à sable à cartes.
- Les 12 épreuves, dans l’ordre de la ronde 3 : 1 Code Breaker, 2 Liar, 3 Next in Line, 4 Jack Logic, 5 Word Lock, 6 Bar Flip, 7 Safecracker, 8 Simon, 9 Gaze, 10 Clock Lock, 11 Last-Second Cut, 12 Final Handshake. Difficulté moyenne seulement.
- Une seule horloge de 8 min, lancée par ARM (capot bleu, puis levier). Indices comme en v0.7.5 (niveau 1 gratuit, auto après 45 s ; 2 = −15 s ; 3 = −30 s). Écran de fin : temps depuis ARM, indices, erreurs, étape atteinte, graine.
- TRANSMIT avant l’épreuve 12 = piège (−8 s). Le vrai envoi est un des 5 gestes de Final Handshake.
- Trappes et clés utilisées : Liar (portes A/B), Safecracker (la trappe B s’ouvre en récompense, cadrans 1 à 20), Clock Lock et Handshake (clés I+II ensemble).
- Câble noir : la barre s’allume en violet, le texte dit « black ». Les longs textes vont dans le bandeau. Textes joueur en anglais dans `strings/en.json` (le français viendra ensuite). Pas de nouvel enregistrement.
- `?seed=N` fixe la partie ; `?debug=1` affiche la réponse sur le CYD 2.
- Halo des barrettes 1 et 5 avec la voix (go de Pascal) : déjà en place pour Liar. Pour l’intro, les pauses et les épreuves sans barrettes, le miroir est côté Électronique (`bot/v08-bars-glow`, c850775). Pas de modification du micrologiciel ici. Notes : `docs/v08-case-hardware.md`.
- Prochaines étapes : traduction française, enregistrements Voix, et le halo web hors Liar.

## Version 0.7.5 (1er déc. 2026) — voix `patch_cote` réenregistrée

État : remplacée par la 0.8.0, archive figée à https://passcool17.github.io/entite-mallette-v075/ (cache `entite-mallette-v075-0.7.5`). Go de Pascal le 1er déc. à 14 h 20 (« go version A pour côte à côte »).

- `voix/patch_cote.mp3` (« côte à côte. ») est le réenregistrement de Voix, copié tel quel, à environ −17,7 LUFS, au même niveau que l’intro. Elle n’est plus marquée faible.

## Version 0.7.4 (1er déc. 2026) — voix `patch_repos` mise à jour

État : remplacée par la 0.7.5 (pas d’archive Prototypes : fichier voix seulement). Go de Pascal le 1er déc. à 13 h 47 (« go v0.7.4 avec la nouvelle voix des câbles »). Le service worker garde les caches `entite-mallette-v070-`, `v062-` et `v054-`.

- `voix/patch_repos.mp3` est le nouvel enregistrement de Voix, copié tel quel (texte : « D’abord, remets chaque câble dans la prise juste au-dessus de son port sur la base. »). `mp3Ready` est à true. Plus de synthèse pour cette ligne.

## Version 0.7.3 (1er déc. 2026) — 41 nouvelles répliques en MP3

État : remplacée par la 0.7.4 (pas d’archive Prototypes : fichiers voix seulement). Go de Pascal le 1er déc. à 13 h 25 (« go v0.7.3 avec les 41 voix »). Le service worker garde les caches `entite-mallette-v070-`, `v062-` et `v054-`.

- Les 41 répliques v0.7 (pistes 0210–0250) sont dans `voix/<id>.mp3`, copiées telles quelles depuis la livraison Voix (`firmware/textes/mp3/`), sans réglage de volume ni de tempo. `mp3Ready` est à true pour ces 41 lignes.
- `patch_cote` (« côte à côte. ») est installée telle quelle, mais elle est faible : volume bas (environ −23 LUFS) et transcription incertaine. À réécouter.
- `patch_repos` n’utilise pas l’ancien MP3 (il nommait un ordre de couleurs fixe, faux sur le web). Texte actuel, en synthèse tant qu’il n’y a pas de nouvel enregistrement : « D’abord, remets chaque câble dans la prise juste au-dessus de son port sur la base. »

## Version 0.7.2 (1er déc. 2026) — consigne des câbles au repos selon la partie

État : remplacée par la 0.7.3 (pas d’archive Prototypes : texte de consigne seulement). Go de Pascal le 1er déc. à 13 h 21 (« go v0.7.2 »). Le service worker garde les caches `entite-mallette-v070-`, `v062-` et `v054-`.

- Le bandeau « câbles au repos » énumère les couleurs dans l’ordre de la partie (`run.wires`), plus un ordre fixe (noir 1, bleu 2…). Chaque câble va dans la prise juste au-dessus de son port sur la base.
- La réplique `patch_repos` ne nomme plus d’ordre de couleurs : « D’abord, remets chaque câble dans la prise juste au-dessus de son port sur la base. » L’ancien MP3 n’est plus utilisé (`mp3Ready: false`, synthèse en attendant un nouvel enregistrement).
- Le test automatique suit le bandeau à la lettre et doit arriver à `patchReady`.
- Le micrologiciel n’est pas modifié : sur la vraie mallette, les couleurs des ports sont fixes (noir, bleu, vert, rouge, jaune = `PORT_WIRE`), donc sa consigne actuelle reste juste.

## Version 0.7.1 (1er déc. 2026) — trois correctifs d’affichage

État : remplacée par la 0.7.2 (pas d’archive Prototypes : correctifs d’affichage seulement). Go de Pascal le 1er déc. à 12 h 53. L’archive figée de la v0.7.0 reste à https://passcool17.github.io/entite-mallette-v070/. Le service worker de l’app principale garde aussi les caches `entite-mallette-v070-`.

- Le bouton RÉÉCOUTER du CYD 2 montre le mot en entier, en portrait et en paysage (il passe sous le n° ou les lettres quand l’écran est étroit). Aux étapes labyrinthe, il reste une icône 44 × 44 px pour ne pas couvrir la grille.
- Écran de fin : s’il n’y a aucun indice ou aucune erreur, on lit « 0 » (plus « 0 (−0 s) »). La pénalité s’affiche dès qu’il y en a une.
- Le bandeau d’instruction n’est plus coupé par une ellipse : le texte tient sur jusqu’à 5 lignes, ou la police baisse un peu (pas sous 9,5 px). Le clavier reste à au moins 44 × 44 px.

Ces trois changements sont seulement l’interface web : le micrologiciel n’a pas à les recopier.

## Version 0.7.0 (1er déc. 2026) — ordre variable, un seul niveau moyen, écran de fin

État : remplacée par la 0.7.1, archive figée à https://passcool17.github.io/entite-mallette-v070/ (cache `entite-mallette-v070-0.7.0`). Go de Pascal le 1er déc. à 8 h 59 (« 1 à 6 go. et tout l'Entité difficulté moyenne, plus rien de difficile et rien de facile. et ajouter ecran de fin avec ton temps et tes indices utilisés »), précisions à 9 h 06 (règles d'ordre, fragments, Simon piège, « le labyrinthe pas trop facile »).

- **Ordre variable** : ARM au début, TRANSMIT à la fin ; les 11 étapes du milieu changent d'ordre selon la graine, avec les règles C1–C11 de l'Électronique (`v07-contraintes-ordre.md`). Les ids d'étape gardent les anciens numéros (`run.flow`, `run.pos`) ; le bandeau affiche le rang (Étape N/12). Les 4 fragments viennent des 4 premières étapes réussies.
- **Un seul niveau** : tout est en moyen, le palier difficile n'existe plus. Le Simon garde un piège : une partie sur deux, un tour (3, 4 ou 5 notes) se joue à l'envers. Le labyrinthe noir garde 2 éclairs, sans mur qui bouge, avec une route d'au moins 12 cases.
- **Nouvelles variantes** : câbles logiques (règles « dans la prise », « côte à côte », « jamais côte à côte », « dans une prise du bout », toutes les dispositions valides comptent, pas de chrono) ; code à trouver (somme fragment + n° de série, date de fabrication « FAB. 18 JUIL » sur le CYD 2, lettres A=01 du 1er mot) ; écoute (l'Entité dit une seule fois 4 chiffres ou 5 lettres deux étapes avant ; RÉÉCOUTER ne les redit pas, l'indice 2 oui pour 15 s) ; devinette au cryptex.
- L'autre trappe s'ouvre au début de l'étape des clés (comme le micrologiciel, `game.h`).
- **Écran de fin** : ton temps réel depuis ARM, indices utilisés et leur pénalité (détail par niveau), erreurs et leur pénalité, étape atteinte, graine, Rejouer. En victoire comme en défaite, portrait et paysage.
- Voix : 41 nouvelles répliques (1 601 caractères en français) dans `voix/manifest.json` avec `mp3Ready: false` (synthèse en attendant les MP3, pistes 0210–0250). Liste : `/workspace/qa/entite-mallette/v0.7/voix-v070-nouvelles.tsv`.
- Tests : `tests/v070-logic.mjs` (10 000 graines), `tests/fullrun.mjs` suit `run.flow`, 40 graines fixes + 4 au hasard.

## Version 0.6.3 (1er déc. 2026) — clavier ≥ 44 px, câbles hors des leviers en paysage

État : remplacée par la 0.7.0 (cache `entite-mallette-v0.6.3`, imports `?v=0.6.3`). Go de Pascal le 1er déc. à 9 h 36 (« ok règle ça »), étape 0 de la v0.7.

- Clavier 4×4 : chaque touche fait au moins 44 × 44 px au toucher, en portrait 412×915 (44 × 46) et en paysage 915×412 (44 × 44). En paysage, le joystick passe à droite du clavier ; en portrait, la colonne trappes + CYD 2 cède environ 16 px.
- Paysage et bureau : les câbles longent d'abord la rangée des ports jusqu'à la charnière, puis descendent dans le couvercle. Ils ne passent plus sur ARM ni TRANSMIT (vérifié sur 6 dispositions des câbles).
- Le service worker garde aussi le cache de l'archive v0.6.2 (`entite-mallette-v062-`).
- Limites : en dessous de 400 px de large en portrait (ex. 360×800), les touches restent à 34 px de large, faute de place. En paysage, les câbles passent maintenant sur le haut du couvercle (haut-parleur droit, CYD 1).

## Version 0.6.2 (1er déc. 2026) — mots simples, aide pour une 2e lettre

État : remplacée par la 0.6.3 (cache `entite-mallette-v0.6.2`, imports `?v=0.6.2`). Archive figée : https://passcool17.github.io/entite-mallette-v062/ (cache `entite-mallette-v062-0.6.2`), avant la v0.7.
Demande de Pascal : « les mots avec les encodeurs, pas de mots difficiles », « pas de mots pluriels et de l'aide pour une 2e lettre ».

- **Mots** (étapes 1 et 8) : 20 mots simples, au singulier, toutes leurs lettres sur l'anneau de 20 : PORTE TABLE LAMPE VERRE CABLE PIANO PLUME ROUGE FLEUR ARBRE TIGRE NUAGE ORAGE GLACE SABLE TRAIN ROBOT RADIO BOMBE FUSIL. Retirés : SIGNE CODES SONDE PANNE OMBRE TEMPS VAGUE ACIER AGENT LIGNE FORGE PISTE CORDE PHARE. Thèmes de l'étape 1 : objet (CABLE VERRE FUSIL PIANO TABLE PLUME), nature (TIGRE ORAGE NUAGE GLACE FLEUR ARBRE), machine (RADIO BOMBE ROBOT TRAIN) ; toujours sans anagramme courante.
- **Indice 3** des étapes 1 et 8 : donne la 1re ET la 2e lettre (même coût, 30 s). Bandeau : « la 1re et la 2e lettre » (`HINT3_TWO_LETTERS` dans `strings/en.js` puis `strings/fr.js`). Voix, mêmes répliques aux deux étapes (Pascal 06:46) : `hint3_mot_melange` (« Dernier indice. La première lettre : ») + lettre, puis `hint3_deuxieme_lettre` + lettre. À l'étape 8, ce sont les lettres à régler sur E1 et E2 (règle « suivante » comprise).
- **Voix** : `hint3_deuxieme_lettre` (« La deuxième lettre est », piste 0208) enregistrée par Voix (recette v0.1.5, compte ElevenLabs gratuit : usage non commercial), même texte que le micrologiciel. `hint3_molette2` (« Molette deux : », piste 0209) est enregistrée et gardée dans `voix/`, mais le jeu ne la dit plus. Environ 0,85 à 0,9 s de silence avant la lettre (laissé tel quel).
- Test : `node tests/v062.mjs` (liste de mots, thèmes, indice 3 sur 400 graines, manifeste).
- Limites connues : touches du clavier sous 44 px (34×46 portrait, 38×33 paysage) ; en paysage, les câbles passent par-dessus ARM et TRANSMIT.
- Prochaines étapes : flasher le micrologiciel v0.6.2 (Électronique, déjà poussé, non flashé) ; resserrer le silence avant la lettre dans le lecteur si Pascal le trouve long.

## Version 0.6.1 (30 nov. 2026) — cibles du joystick en paysage

État : remplacée par la 0.6.2 (cache `entite-mallette-v0.6.1`, imports `?v=0.6.1`).
Correctif QA : en paysage (zoom 0,991), le bord intérieur des flèches Haut et Gauche du joystick ne déclenche plus l'appui (éclair). Les cinq zones font au moins 44 px après le zoom. Le bandeau des étapes 1 et 8 montre toute la consigne de l'anneau. « VERT » n'est plus coupé sur le CYD 2. Les consignes du labyrinthe disent « point », comme les voix déjà enregistrées. En difficile, l'éclair dit toujours « Un éclair. Une seule fois. », même si une consigne est encore en cours (elle s'ajoute après, sans la couper).

## Version 0.6.0 (30 nov. 2026) — revue des énigmes, Simon, voix

État : remplacée par la 0.6.1 (cache `entite-mallette-v0.6.0`, imports `?v=0.6.0`). Textes d'écran dans `strings/en.js` (source) et `strings/fr.js` (défaut).

- **Simon** : un appui commencé pendant la lecture ne compte plus une fois la saisie ouverte (ça faisait une erreur juste après la 1re couleur, analogue web du double contact des fiches). Un toucher commencé sur une prise reste cette prise, même si le doigt glisse un peu. À l'écran, sans accent : REGARDE / TON TOUR / TOUR n/m, bouton REJOUER (les autres écrans et les voix gardent les accents).
- **Consigne** : mot mêlé / cryptex (étapes 1 et 8) — anneau de 20 lettres, sans K, Q, W–Z ; codes (6 / 11) — `*` efface, mauvais code bloque 3 s ; trappe (2) — couleurs A et B visibles sur l'écran du bas ; baie (4 / 10) — chaque câble doit d'abord être dans sa propre prise (`patch_repos`), le simulateur ne les remet plus tout seul ; labyrinthe — carré blanc vers le cercle vert.
- **Voix** : 32 répliques avec MP3 là où le texte web correspond (ou a été aligné : `cles_pas_ensemble`, préfixes baie 2, `patch_repos`). Les enregistrements viennent d'un compte ElevenLabs gratuit : usage non commercial.

## Version 0.5.4 (26 nov. 2026) — moquerie après la consigne

État : archivée (https://passcool17.github.io/entite-mallette-v054/, cache `entite-mallette-v054-0.5.4`). Correctif seulement : pas de changement de jeu.
À l'étape 1, tourner les molettes (essai presque juste) lançait `taunt_cetait` au bout de 300 ms avec « maintenant », ce qui coupait `obj_mot_melange` quand la vraie voix (synthèse) durait plus longtemps que la voix simulée. Les moqueries passent par `pressure` et une réplique « maintenant » ne coupe plus une consigne en cours : elle s'ajoute après, 1,5 s après la fin de la voix.

## Version 0.5.3 (26 nov. 2026) — labyrinthe dans le noir, mur mobile, clavier bloqué

État : en ligne (cache `entite-mallette-v0.5.3`, imports `?v=0.5.3`). Plan : `revision-jeux-proposition.md` §11, point 4.
Aucune pièce du plan v0.8 déplacée ; les molettes gardent A–V, les chiffres restent au clavier, aucune réponse à l'écran sans `?debug=1`.

- **Simon : filet de lecture corrigé** (graine 18 du premier essai complet) : le minuteur de fin de lecture avait 116 ms de retard
  (à-coup du fil principal) et le filet de la boucle, réglé à +80 ms, passait 9 ms avant lui et sautait la moquerie de saisie. Désormais
  une seule fonction idempotente (`simonEndPlay`) sert le minuteur et le filet, et le filet n'a plus que le rôle de minuteur perdu (+600 ms).
  Le bug existait depuis v0.5.1 (aussi en ligne) ; test déterministe `simonDog` dans `tests/fullrun.mjs`.
- **Moqueries** : plus aucune moquerie (`taunt_*`, y compris `taunt_branche` à l'étape 10) pendant qu'une consigne ou une voix parle ; elle attend la fin + 1,5 s.
- **Étape 9 « dans le noir »** : on ne voit que les cases autour du point (moyen : carré 3×3 ; difficile : la case et ses
  4 voisines). Un **appui sur le joystick** (bouton SW du KY-023) fait un **éclair d'une seconde** qui montre tout le
  labyrinthe, **−5 s** (moyen : 2 éclairs ; difficile : 1 seul). La cible reste un point vert pâle. Le sabotage (axes
  inversés) reste, et dure **8 s** en difficile (5,5 s en moyen). Voix nouvelles (voix de l'appareil) : `obj_noir`,
  `noir_coupe` (« Je coupe la lumière. », après la consigne), `noir_eclair` (difficile), `hint1_noir`.
  Zones de toucher à l'étape 9 : appui 44×44 au centre et 4 flèches 44×44 tout autour (le bloc remonte de quelques px
  parce que le panneau découpé s'arrête sous le joystick ; la flèche du haut recouvre un peu la dernière rangée du clavier,
  inutilisé à cette étape). Rien ne bouge visuellement.
- **Étape 5, difficile : le mur mobile** : 8 s après la fin de la consigne, un mur **apparaît** et un autre **disparaît**
  (glitch ambre sur le CYD 2). C'est un échange (le labyrinthe reste un arbre) : toujours résoluble depuis n'importe quelle
  case. Moyen : labyrinthe fixe. Aucune voix nouvelle.
- **Codes 1 et 2 : clavier bloqué 3 s après une erreur** : « BLOQUÉ » sur le CYD 2, bip bas, les touches ne répondent plus,
  le chrono tourne. Voix nouvelle : `code_bloque` (« Clavier bloqué. Respire. »).
- **Correctif QA (v0.5.2.1, noté par le Testeur QA)** : les moqueries (`taunt_branche`, `taunt_trappe`, `taunt_cetait`,
  `taunt_lent`, `taunt_rouge`, `taunt_regarde`…) et le début du sabotage **attendent la fin de la consigne** : plus de
  consigne coupée puis rejouée depuis le début. Si la consigne a duré plus que le délai, la moquerie vient 1,5 s après
  la voix.
- **`tests/fullrun.mjs`** : contrôles nouveaux (mur échangé, résoluble ; noir lu sur les pixels du canvas ; éclair −5 s ;
  zones joystick étape 9 en portrait et paysage ; clavier bloqué ; aucune consigne coupée par une moquerie).
- Matériel : aucune pièce ni broche nouvelle. Le bouton SW du KY-023 (actif bas) sert aussi à l'étape 9 ; le blocage du
  clavier est du micrologiciel (3 s sans lire la matrice 4×4).

## Version 0.5.2.1 (26 nov. 2026) — correctifs QA de la 0.5.2

État : en ligne sur https://passcool17.github.io/entite-mallette/ (cache `entite-mallette-v0.5.2.1`, imports `?v=0.5.2.1`).
Rien de nouveau dans le jeu ; seulement les 4 retours du Testeur QA (rapport `rapport-2026-11-26-v0.5.2.md`) :

- **Tremblement de la trappe visible** : l'easing « steps » était posé sur tout l'effet (la porte restait à 0°) ; il est
  maintenant sur chaque image clé. La porte bascule bien de −6° à +6°, 3 cycles, 100 ms par pas.
- **Appui du joystick ≥ 44 px** : à l'étape 2, une zone d'appui de 44 px de large couvre le chapeau sur toute la hauteur
  (haut et bas ne servent pas à cette étape) ; les flèches gauche et droite gardent 44 × 44 juste à côté. Zones de
  toucher seulement : aucune pièce ne bouge.
- **L'Entité ne coupe plus une longue consigne** : la réplique d'hésitation (15 s sans geste) attend la fin de la voix ;
  les 15 s comptent depuis la fin de la consigne (le chrono de l'étape 10 et les barrettes du cryptex ne repartent plus).
- **`tests/fullrun.mjs`** : options de `waitForFunction` en 3e argument (6 attentes), `.catch` sorti d'un commentaire,
  Réécouter du cryptex vérifié sur la consigne rejouée ; nouveaux contrôles : angle réel de la porte pendant le
  tremblement (transform calculé) et zones de toucher du joystick.

## Version 0.5.2 (26 nov. 2026) — trappes qui tremblent, « deux clés, deux mains »

État : publiée (commit 975a46c) ; QA FAIL corrigé en 0.5.2.1.
Plan : `revision-jeux-proposition.md` §11, point 3. Aucune pièce du plan v0.8 déplacée.

- **Trappes (étape 2)** : on choisit au **joystick** (gauche = A, droite = B ; la trappe choisie s'entoure de bleu) et on
  **appuie** sur le chapeau (bouton SW du KY-023) pour ouvrir. Toucher la porte marche encore dans le simulateur.
  Mauvaise trappe : le **SG90 secoue la porte** (±6°, 3 cycles, 100 ms par pas, une seule porte), dans les limites
  d'Électronique : pendant le tremblement, la voix se tait et les barrettes restent à 30 % ; l'erreur (son, flash, −5 s)
  vient juste après. **Difficile** : les barrettes **s'éteignent 5 s** après la consigne ; Réécouter les rallume, −5 s.
- **Clés dans les trappes** (Impression 3D) : la **clé I dort derrière la trappe A**, la **clé II derrière la trappe B**,
  debout sur la tranche dans une fente **à gauche**. La bonne trappe de l'étape 2 en donne une, l'autre s'ouvre après le
  code 1. On touche la clé pour la prendre : elle va dans sa serrure.
- **Serrures (étape 7) « deux clés, deux mains »** : « Deux clés. Deux mains. Attends mon signal. » Le vrai signal : les
  **5 barrettes passent au vert** et un bip. **Moyen** : tourner les deux clés **ensemble** (moins d'1 s d'écart).
  **Difficile** : l'Entité crie deux fois un faux « Maintenant ! » (œil rouge), puis au vert on tourne dans l'ordre du
  poids (règles légère / lourde d'avant). Tourner avant le vert : « Trop tôt. », −5 s ; pas ensemble : « Pas ensemble. »,
  −5 s ; les clés reviennent et un nouveau signal suit.
- **Voix de base** (synthèse de l'appareil, `mp3Ready: false`) : `obj_trappe_joy`, `obj_cles_ensemble`, `obj_cles_signal`,
  `cles_intro`, `cles_maintenant`, `cles_trop_tot`, `cles_pas_ensemble`, `cles_ensemble`, `hint1/2/3_cles_ensemble`.
- Test (QA v0.5.1) : `tests/fullrun.mjs` attend la fin de la vraie voix au cryptex et au chrono de l'étape 10 (plus
  d'attente fixe trop courte en mode voix réelle).

## Version 0.5.1 (26 nov. 2026) — barrettes vivantes

État : publiée (commit 7a4e463, QA PASS).
Plan : `revision-jeux-proposition.md` §11, point 2. Aucune pièce du plan v0.8 déplacée.

- **Simon (étape 3)** : une note par barrette, gamme pentatonique (do ré mi sol la, barrette 1 → 5), donc on joue un air.
  L'Entité dit « Écoute les notes. ». **Difficile** : au dernier tour, « Cette fois, à l'envers. » : la série se joue dans
  l'ordre, on la touche **à l'envers** (bandeau « À l'envers », CYD 2 « SIMON 4/4 ↺ » ; l'indice 3 dit la dernière barrette).
- **Câbles (étapes 4 et 10)** : la barrette au-dessus d'une prise prend la **couleur du câble** qui y est branché
  (câble noir → violet, une LED ne fait pas de noir). C'est un retour d'état, jamais la réponse. Une fiche fautive fait un
  **éclair rouge** sur sa barrette et un **zap** dans les haut-parleurs (et −8 s, comme avant).
- **Étape 10 contre la montre** : la **barrette 1 se vide** LED par LED (moyen 30 s, difficile 20 s), à partir de la fin de
  la consigne ; dernier quart en rouge clignotant. À zéro : −8 s, une erreur, et elle se recharge.
- **Cryptex (étape 8)** : en **moyen**, à chaque lettre épelée la barrette n s'allume (molette n) ; règle « à l'envers » :
  barrettes 5 → 1. En **difficile** : pas de barrettes, et **Réécouter coûte 5 s** (sans erreur).
- Petits correctifs (QA v0.5.0) : le bandeau de l'étape 1 dit « Mot mêlé : … » (nouvelle réplique `obj_mot_melange`) ;
  la jauge batterie du CYD 2 ne dépasse plus de l'écran en portrait.
- **Voix de base** (synthèse de l'appareil, `mp3Ready: false`) : `obj_mot_melange`, `simon_notes`, `simon_envers`.

## Version 0.5.0 (25 nov. 2026) — refonte des jeux, 1re étape : « Mot mêlé »

État : publiée (commit `1df0188`, QA PASS), remplacée par la 0.5.1.
Plan : `revision-jeux-proposition.md` §11 (Pascal 22:24 : « go avec le plus tripan, on refait les jeux, voix de base »).

- **Étape 1 = Mot mêlé** : le CYD 2 affiche une ligne « MÊLÉ » avec les 5 lettres **mélangées** d’un mot (aucune à sa place,
  jamais le mot lui-même) ; on forme le mot sur E1–E5 et on clique une molette. La grande ligne garde les lettres
  **courantes** des molettes. 19 mots à thème (objet, nature, machine), sans anagramme courante, lettres A–V.
  Moyen : l’Entité dit le thème, et après un essai raté le CYD 2 montre « n/5 » (combien de lettres bien placées, jamais
  lesquelles), −5 s. Difficile : pas de thème, pas de score, −8 s, mensonge de l’Entité sur une lettre.
- Le mot de l’étape 1 est **toujours différent** du mot épelé de l’étape 8 (cryptex).
- **N° de série en chiffres seulement** (`47-19`, 4 chiffres différents) : il sert aux serrures, au code 2 « décalé » et à la
  baie banane « série » (prise = rang d’un **chiffre** du n°). Plus aucune lettre de série sur les molettes.
- **Voix de base** : 8 répliques nouvelles ou réécrites sont dites par la synthèse de l’appareil (`mp3Ready: false`) :
  `clue_mot_melange`, `theme_objet`, `theme_nature`, `theme_machine`, `hint1_mot_melange`, `hint2_mot_melange`,
  `hint3_mot_melange`, `patch_rang_chiffre`, et `hint2_patch_serie` réécrite (chiffres). Voix n’enregistre qu’à la fin,
  les lignes gardées. Les anciennes répliques `clue_enc1_*`, `hint1_plaque`, `hint2_enc1_*` ne sont plus utilisées.
- Portrait : sur le CYD 2 étroit, RÉÉCOUTER passe sous les lettres (les 5 lettres ne sont plus coupées).
- Le service worker garde aussi le cache de l’archive `entite-mallette-v040-`.
- Limites matériel v0.5 (serrures, bouton du joystick, tremblement des trappes, clé dans les trappes) : [`HARDWARE.md`](HARDWARE.md).

## Version 0.4.0 (25 nov. 2026) — « comme la mallette qu’on va imprimer »

État : publiée (commit `d7c1ba2`), remplacée par la 0.5.0 ; archive figée https://passcool17.github.io/entite-mallette-v040/.
Source : plan d’impression **v0.8** (Impression 3D · Bambu P1S, approuvé par Pascal le 25 nov. à 07:32 ; noms 20:28),
cotes dans `js/panel-config.js` (`LAYOUT`) et [`HARDWARE.md`](HARDWARE.md).

- **2 trappes (A, B)** au lieu de 3 : les barrettes gardent 3 couleurs (comptes 5/3/2, 6/3/1, 5/4/1) ; une trappe porte la
  couleur réponse, l’autre un leurre, dans un ordre tiré au hasard. Les 4 règles (plus présente, plus rare, ni l’une ni
  l’autre, barrette tout à gauche) et leurs voix restent justes.
- **2 serrures (I, II)** au lieu de 3 : I pèse le 1er chiffre du n° de série, II le 2e ; de la plus légère à la plus lourde ou
  l’inverse. Étape 7 = « Clés I · II ».
- **Base au plan v0.8** : en haut ports B1–B5, molettes E1–E5 **en ligne** (plus de zigzag), KCD1 à droite ; à gauche ARM +
  TRANSMIT **côte à côte** sous les ports, puis TM1637 et les serrures I II en bas à gauche ; au centre les trappes A B puis
  CYD 2 ; à droite le clavier 4×4 et le joystick dessous. En portrait, E1–E5 passent sur leur propre ligne sous B1–B5
  (10 cibles de 44 px ne tiennent pas sur 390 px). Le couvercle ne change pas (même zigzag que la v0.3).
- **Voix** : aucun nouvel enregistrement. 8 répliques dont l’audio dit encore « trois serrures » ou l’ancienne place des
  leviers sont dites en synthèse du navigateur (`mp3Ready: false`, nouveau texte) : `clue_cles_legere`, `clue_cles_lourde`,
  `obj_cles`, `hint1_cles`, `hint2_cles_legere`, `hint2_cles_lourde`, `hint1_armer`, `hint1_transmit`.
- Cibles de toucher : molettes, trappes, serrures, capots, leviers et Réécouter ≥ 44 px dans les deux orientations ;
  clavier au milieu de l’écart (vérifié par le test complet).
- Le service worker garde aussi le cache de l’archive `entite-mallette-v032-`.

## Version 0.3.2 (25 nov. 2026)

État : publiée (commit `5e9d940`), remplacée par la 0.4.0 ; archive figée https://passcool17.github.io/entite-mallette-v032/.

- **25 voix v0.3** : les enregistrements ElevenLabs (The Curator, eleven_v4) remplacent la synthèse du navigateur pour les 6 répliques Simon nouvelles et les 19 répliques réécrites (cinq encodeurs, cinq barrettes). Fichiers `voix/<id>.mp3`, `mp3Ready: true`.

## Version 0.3.1 (25 nov. 2026)

État : publiée (commit `8c49fd0`), remplacée par la 0.3.2.

- **Cibles de toucher** : les pièces du plan ne bougent pas. Une zone invisible de toucher (au moins 44×44 CSS px quand l’écart au voisin le permet, sinon jusqu’au milieu de l’écart) est centrée sur capots ARM/TRANSMIT, leviers, molettes, trappes, touches du clavier et serrures. Le test complet le vérifie en 412×915 et 915×412 (elementFromPoint).
- **Sérigraphie** des molettes : « KY-040 ×5 · 20 CRANS », 10 px, plus coupée en portrait.
- **CYD 2** : les 5 lettres des molettes se redessinent après un changement d’orientation (la classe et le texte ne restent plus vides).
- **Filets** : à l’étape 3, pas d’indice automatique ; si la lecture Simon reste coincée en « play », la saisie s’ouvre ; l’écran de fin (#end) s’affiche aussi depuis la boucle d’animation si le minuteur de 2,2 s est en retard.

## Version 0.3.0 (24 nov. 2026) — « version 3 »

État : publiée (commit `9192290`), remplacée par la 0.3.1.
Conception : `qa/entite-mallette/v0.3/DESIGN-v0.3.md` ; matériel : [`HARDWARE.md`](HARDWARE.md).

- **Étape 3 = Simon** : la barre unique de 32 LED disparaît. Le couvercle a **5 barrettes** de 8 LED en zigzag, une
  prise banane sous chacune (noir → pulse violet, bleu, vert, rouge, jaune). Une barrette joue un **effet K2000** dans la
  couleur de son câble ; on reproduit la série en touchant les prises (ou en y glissant un câble, qui revient). La série
  s’allonge : moyen 2→5, difficile 3→6 (plus rapide à chaque tour). Mauvaise prise ou trop lent : −8 s, le tour se rejoue.
  Réécouter et l’indice 1 rejouent le tour sans pénalité. Les étapes 4 et 10 (baie banane) utilisent les mêmes prises.
- **Étape 2 (trappe)** : lue sur les 5 barrettes, 10 moitiés colorées (comptes 5/3/2, 6/3/1 ou 5/4/1).
- **5 molettes KY-040** en zigzag ; mots français de **5 lettres** (lettres A–V de la bague, sans K ni Q) ; n° de série à
  5 lettres (`LCLC-LCLCL`, ex. `U3S9-D1J7M`). Les chiffres se tapent seulement au clavier. Aux étapes 1 et 8 le CYD 2
  affiche en grand les lettres **courantes** des molettes (jamais la réponse).
- **Chrono TM1637 rouge** (7 segments, `MM:SS`) au-dessus des 3 serrures ; plus d’OLED, plus de poche à notes.
- **Base** : trappes A B C en haut ; molettes à gauche, clavier, leviers ARM (bleu) / TRANSMIT (rouge) à droite du clavier
  (capots vers le haut) ; en bas TM1637 + serrures, CYD 2, joystick + KCD1 (12 mm). Haut-parleurs horizontaux dans les coins
  du haut du couvercle, porte-fusible dans la base.
- **Difficulté** tirée au hasard (moyen / difficile) ; 26 variantes (sans la séquence cyan).
- **Jingle de victoire** (Suno « victoire v2 », choisi par Pascal, 14,8 s) : `audio/victoire.mp3` réencodé en 112 kb/s
  (208 Ko). Joué **une fois** à la victoire, par le bus effets (bouton son et volume respectés). Chargé en arrière-plan
  20 s après l’armement (ou à la victoire), jamais dans le chargement critique ; mis en cache par le service worker
  (`entite-mallette-v0.3.0`) au premier chargement. Le test complet vérifie qu’il part une seule fois.
- **Voix** : 6 nouvelles répliques Simon et 19 réécrites sont dites en synthèse en attendant les mp3
  ([`voix/A-ENREGISTRER-v0.3.md`](voix/A-ENREGISTRER-v0.3.md)) ; 8 répliques de la séquence sont retirées.
- **CI** : la v0.2.6a échouait en CI (Chromium de Playwright, polices de repli) : le paysage débordait de 4 px en largeur.
  `.app` / `.case` coupent maintenant tout débordement horizontal et la mise à l’échelle du plateau corrige aussi la largeur.
- Debug (`?debug=1`) : `&simon=rapide` accélère la lecture du Simon (×0,25) pour les tests.

## Version 0.2.6a (24 nov. 2026)

État : publiée (commit `7d2ea7b`), remplacée par la 0.3.0 ; figée sur https://passcool17.github.io/entite-mallette-v026a/.

- **v0.2.6a, cible tactile réelle et labyrinthe** : le bouton RÉÉCOUTER du CYD 2 mesure au moins 44 px *à l’écran*
  après le zoom `fitPlayfield` (`getBoundingClientRect`, portrait 412×915 et paysage 915×412). Aux étapes 5 et 9,
  le n° de série et RÉÉCOUTER ne chevauchent plus la grille du labyrinthe (en paysage : n° en haut à gauche, ≥ 11 px
  visuels, bouton en bas à droite). `tests/fullrun.mjs` vérifie la taille réelle du bouton et l’absence de chevauchement
  dans les deux orientations. Reprend tout le contenu de la 0.2.6 (CYD 2, barre 32 LED, CI).

## Version 0.2.6 (24 nov. 2026)

État : publiée (commit `220a199b119ceed71e9554453bd716d8c99a79db`, cache `entite-mallette-v0.2.6`), remplacée par la 0.2.6a.
Balise git annotée `v0.2.5i` sur le commit `e1293e652ad0cfb8675c8f2626f56f09f023aa1a` (dernière 0.2.5 publiée).

- **v0.2.6, écran du bas + barre 32 LED + CI** : le n° de série (`LCLC-LCLC`, ex. `F9R0-T8B2`, propre à chaque graine)
  s’affiche sur le CYD 2, en grands caractères monoespacés (mention « N° SÉRIE »), à la place de l’ECG / oscilloscope.
  Le bouton tactile **RÉÉCOUTER** (≥ 44 px) est sur le même écran, à côté du n°. Plus de plaque rivetée ni de bouton
  Réécouter sur le couvercle (pas de bouton physique supplémentaire). Aux étapes 5 et 9, le labyrinthe prend l’écran ;
  le n° reste visible en petit dans un coin, avec RÉÉCOUTER ; la vue grande revient ensuite. La jauge batterie reste
  en haut à droite et ne chevauche ni le n° ni le bouton. L’ECG n’était qu’un habillage (aucun puzzle ne s’en servait)
  et a été retiré. Textes à l’écran : « l’écran du bas ». Voix qui parlent encore de la plaque : liste dans
  [`voix/A-ENREGISTRER-v0.2.6.md`](voix/A-ENREGISTRER-v0.2.6.md) (non régénérées ici).
  Barre : quatre barrettes CANADUINO WS2812B de 8 LED (~55 × 10 mm), chaîne DIN→DOUT, ~220 mm, 32 LED, 8 positions
  (la position *p* allume les LED `4p−3` à `4p`). Voir [`HARDWARE.md`](HARDWARE.md).
  Contrôle automatique : `npm run qa` et GitHub Actions `.github/workflows/qa.yml` (≥ 20 graines moyen + 20 difficile,
  29/29 variantes, séquence LED, n° visible à chaque étape, RÉÉCOUTER sur le CYD 2 y compris pendant le labyrinthe).
  Voir [`qa/VERIFY.md`](qa/VERIFY.md). Cache `entite-mallette-v0.2.6` / `?v=0.2.6`.

## Version 0.2.5 (24 nov. 2026)

Dernière 0.2.5 en ligne avant la 0.2.6 : v0.2.5i (`e1293e652ad0cfb8675c8f2626f56f09f023aa1a`, balise `v0.2.5i`).

- **Étape 10, bandeau clair** : plus de « Rebranche les câbles : nouvelle consigne. ». Le bandeau affiche la consigne
  exacte dictée par l’Entité (couleur du câble et prise, ou rang d’une lettre sur la plaque), et reste visible jusqu’à
  la réussite. Ce n’est pas une réponse calculée : c’est le même indice que la voix. Le bouton « Indice » fonctionne
  comme aux autres étapes (gratuit à 45 s, puis −15 s, puis −30 s). Les autres bandeaux, déjà assez clairs, sont inchangés.
- **Voix : 172 mp3 ElevenLabs, synthèse en secours** : les 170 répliques (voix The Curator, `eleven_v4`,
  liste et mesures dans `voix/NOUVELLES-v0.2.4.md` et `voix/verification-v0.2.4.json`) remplacent les fichiers Piper
  (copie de secours dans `voix/raw/v0.2.4-piper/`, non publiée). `intro` et `depart` sont aussi des voix ElevenLabs
  (pass de clarté v0.2.5g, même voix que le reste). Les URL des mp3 portent `?v=0.2.6` pour que le cache ne serve plus
  les anciens octets (Piper, puis v0.2.5f / v0.2.5g).
  Une phrase assemblée (étape 10, fragments…) enchaîne les mp3 dans l’ordre. Si un fichier manque ou échoue, ce morceau
  bascule en synthèse française. Le tutoriel et la jauge batterie n’ont pas de réplique parlée (inchangé).
  Les 170 mp3 ne sont pas dans le précache du service worker (comme avant : seulement `intro`, `depart` et `tension.mp3`) ;
  le préchargement les tire depuis le manifeste.
- **v0.2.5d, overflow portrait** : à l’étape 10 en 412×915, le bandeau long ne fait plus défiler la page
  (consigne entière lisible, clavier et leviers ARM / TRANSMIT dans le premier écran, pastille « ↓ COMMANDES »
  masquée). Typographie un peu plus serrée en portrait, modules légèrement compactés, et si besoin la mallette
  est un peu réduite pour tenir sous le bandeau.
- **v0.2.5e, jauge batterie sur le CYD 2** : le niveau de pile (icône + % + tension) est dans le coin haut droit
  du 2e écran (n° de série et RÉÉCOUTER, ou labyrinthe aux étapes 5 et 9), plus sur le CYD 1. L’alerte < 15 % (clignotement + un bip)
  est inchangée. Le n°, le bouton et le labyrinthe restent dégagés.
- **v0.2.5f, voix ElevenLabs + jauge paysage** : les 170 nouvelles répliques sont les voix ElevenLabs ; le cache
  audio est invalidé (`?v=0.2.5f`). En 915×412, le « V » de la jauge n’est plus coupé.
- **v0.2.5g, voix plus claires** : pass de clarté Voix sur les 172 fichiers (`intro` et `depart` inclus) : filtre
  d’effet plus léger, 20 répliques mal transcrites réenregistrées. Cache audio `?v=0.2.5g` / `entite-mallette-v0.2.5g`.
  Copie de la v0.2.5f dans `voix/raw/v0.2.5f-before-clarity/` (non publiée).
- **v0.2.5h, numéros de la barre LED** : petits chiffres 1 à 8 imprimés au-dessus de chaque DEL de la barre WS2812B,
  lisibles en 412×915 et 915×412, sans dévoiler de réponse. Cache `entite-mallette-v0.2.5h` / `?v=0.2.5h`.
- **v0.2.5i, réécoute, avancée immédiate et contrôle de partie complète** : à l’étape de la barre et du clavier,
  « Réécouter » rejoue aussi la séquence de DEL, après la voix, comme la première fois (même fonction `flashSeq`).
  Les indices 1 et 2 de cette étape aussi. Un second appui annule et reprend proprement.
  Dès qu’une étape est réussie, le jeu passe tout de suite à la suivante : la voix en cours (consigne, indice,
  fragment encore en file) est coupée, puis on entend la réussite et l’objectif suivant — pas de voix de l’étape
  d’avant. `tests/fullrun.mjs` joue assez de parties pour couvrir toutes les variantes, les deux paliers, Réécouter,
  les indices, un faux code puis le bon, et vérifie l’avancée *et* le changement de voix à chaque réussite.
  Obligatoire avant chaque push. Cache `entite-mallette-v0.2.5i` / `?v=0.2.5i`.
### Toujours vrai
Rotatifs E1–E4 = lettres seulement, chiffres au clavier 4×4, baie banane 5×5 (5 couleurs, glisser + toucher), n° de série
et RÉÉCOUTER sur le CYD 2 (labyrinthe aux étapes 5 et 9, n° visible dans un coin), tout dans la valise ouverte. Les archives v0.1.5 / v0.1.6 ne sont pas touchées.

### Prochaines étapes
- Test sur le vrai S20 FE (lisibilité du bandeau étape 10, numéros 1–8 de la barre LED, réécoute de la séquence lumineuse, enchaînement des fragments, clarté des voix ElevenLabs).

## Version 0.2.4 (24 nov. 2026)

État : en ligne sur https://passcool17.github.io/entite-mallette/ (cache `entite-mallette-v0.2.4`, imports `?v=0.2.4`).

### Clarté (priorité, retour de Pascal : « on reste bloqué sans savoir quoi faire »)
- **Bandeau objectif** sous le chrono (portrait) ou dans la barre du haut (paysage / bureau) : « Étape N/12 » + une phrase
  courte qui dit QUOI faire et OÙ (ex. « Branche les câbles dans les bonnes prises. », « Tape le code sur le clavier. »).
  L’Entité dit la même phrase avant chaque consigne ; « Réécouter » rejoue objectif + consigne. Jamais de solution écrite
  (aucun chiffre, lettre ou couleur de réponse ; testé sur les 12 étapes).
- **Module actif** : le ou les modules de l’étape pulsent en bleu (contour statique si « mouvement réduit »). Un leurre
  de l’Entité ne brille jamais ; quand l’œil est rouge, le contour reste sur le vrai module.
- **Indices** : niveau 1 automatique et gratuit après 45 s sans progrès (où regarder : « Regarde la plaque de série »…) ;
  bouton « Indice » (44 px, coût affiché) : niveau 2 = la règle expliquée pas à pas (−15 s ; aux étapes de code, rappel
  des vrais fragments), niveau 3 = un morceau de la réponse DIT à voix haute, jamais écrit (première lettre, premier
  chiffre, premier geste, première direction, bonne trappe…) (−30 s). Le bandeau ne montre que la source de l’indice.
- **Tutoriel** au premier lancement (5 écrans, « Passer » 44 px, retenu dans `localStorage`), rejouable via « Comment jouer ».
- **Retours** : bonne action = module flashé en vert + bip + DEL de progression + « Étape N/12 franchie · Bien. » ; erreur =
  flash rouge + vibration + « Faux · −8 s » + réplique de l’Entité.
- **Correctif voix** : une réplique « tout de suite » (mensonge, erreur, indice) ne peut plus effacer une consigne : la
  consigne coupée est redite juste après (avant, un mensonge pendant `depart.mp3` pouvait faire disparaître la consigne
  de l’étape 1).

### Son mixé comme le vrai matériel (ESP32 → I2S → 2 × MAX98357A → SPK-L / SPK-R)
- Un seul graphe WebAudio : bus voix, bus musique (boucle `audio/tension.mp3` + basse pulsée), bus effets, chacun dans
  un panoramique stéréo (L/R), puis volume général → limiteur (DynamicsCompressor −10 dB, ratio 12) → sortie.
- La voix passe PAR-DESSUS la musique : la boucle continue, baissée de **−8 dB (×0,398)**, attaque **150 ms**, relâche
  **400 ms** (mp3 : au début de la lecture ; synthèse française : sur `onstart` / `onend`, secours à 700 ms). Les bips
  passent au-dessus. Contexte audio relancé au premier geste (mobile).
- Bouton son conservé ; muet + volume gardés dans `localStorage` (`entite-son`).

### Jauge batterie (CYD 2, coin haut droit)
- Batterie réelle : Mspalocell 12 V 5600 mAh Li-ion 3S (12,6 V pleine, ~9,0 V vide, 67,2 Wh). Icône + % + tension dans
  le coin haut droit du CYD 2 (à partir de la v0.2.5f ; plus sur le CYD 1). Tension tirée d’une courbe OCV Li-ion réaliste ×3 (100 % 12,6 V · 50 % 11,4 V · 15 % 10,7 V · 0 % 9,0 V).
- Simulation accélérée : −0,5 %/min en partie (≈ −4 % sur 8 min), −0,1 %/min hors partie ; −0,3 % par servo / trappe,
  −0,5 % par sabotage, −1 % à l’explosion. Vert ≥ 40 %, ambre, rouge < 15 % : icône qui clignote + un bip discret, une fois,
  aucune pénalité.
- `localStorage` `entite-batterie` : continue de baisser d’une session à l’autre ; ≤ 5 % → rechargée à 100 % à l’ouverture ;
  nouveau jour (ou première visite) → 62-100 % au hasard. `?debug=1&batt=12` force un niveau.

### Paliers et variantes
- Chaque partie tire **moyen** ou **difficile** (~50/50, caché ; `?debug=1` l’affiche ; `?seed=N` reproductible).
- 9 étapes ont plusieurs règles (bassin par palier) : encodeurs (ordre, envers, lettre suivante sur l’anneau, échangées
  par paires) ; trappe (couleur la plus présente, la plus rare, ni l’une ni l’autre, première DEL à gauche) ; séquence
  (ordre, envers, position + 1) ; baie banane étape 4 (brancher couleur → prise, intervertir deux câbles, débrancher deux
  câbles, prise = rang d’une lettre du n° de série) ; code 1 (ordre, envers, + 1) ; clés (légère → lourde ou l’inverse) ;
  mot (ordre, envers, lettre suivante) ; baie étape 10 (double, intervertir, débrancher + rang de lettre) ; code 2
  (envers, en commençant par le 3e, + dernier chiffre de la plaque).
- Deux parties de suite diffèrent sur au moins 3 règles (signature de la partie précédente dans `localStorage`
  `entite-derniere-partie`). Toutes les nouvelles répliques sont dans `voix/manifest.json` (`mp3Ready: false` → synthèse).

### Toujours vrai
Rotatifs E1–E4 = lettres seulement, chiffres au clavier 4×4, baie banane 5×5 (5 couleurs, glisser + toucher), n° de série
et RÉÉCOUTER sur le CYD 2 (labyrinthe aux étapes 5 et 9), brouillage OLED sur le cadre seulement, tout dans la valise ouverte.

### Prochaines étapes
- Faire enregistrer les nouvelles répliques (objectifs, indices, variantes) par le bot Voix (`mp3Ready: true`).
- Test sur le vrai S20 FE (son mixé, vibration, lisibilité du bandeau en plein soleil).
- Porter la file de voix, le ducking et la jauge (lecture ADC du pont diviseur 3S) sur l’ESP32.

## Version 0.2.3 (23 nov. 2026)

- **Vraie baie banane 5×5** : les 5 câbles restent ancrés sur la base (un port par couleur), et n’importe quel câble se
  branche dans n’importe laquelle des 5 prises du couvercle (1 à 5) ; une prise = un câble ; les câbles se croisent
  librement (courbes de Bézier SVG, gaine sombre, fiche moulée de la couleur du câble, pointe dorée). Prise vide = alésage
  laiton ouvert. Câble débranché = fiche posée sur la base à côté de son port.
  - **Glisser-déposer** (doigt ou souris) : fiche → prise libre = branché (clic) ; → prise occupée = échange si le câble venait
    d’une prise, sinon l’occupant retombe sur la base ; lâché ailleurs = débranché. La prise survolée s’allume.
  - **Toucher-choisir** : toucher un port de la base (ou une prise branchée) = câble choisi (halo pulsé, prises en
    surbrillance), puis toucher une prise = branché / déplacé / échangé ; re-toucher sa prise ou son port = débranché.
    Cibles ≥ 44×44 px. Clavier : Entrée/Espace font pareil.
- **5 couleurs Keadic distinctes, une de chaque** : rouge `#e53935`, noir `#1b1d22` (liseré `#7c8594`), jaune `#f5c518`,
  vert `#22c55e`, bleu `#2b7cff`, mélangées selon la graine (fini les deux câbles qui semblaient bleus). Départ : 1→1 … 5→5.
- **Étape 4** : « La baie banane. Branche le câble [couleur] dans la prise [N]. » **Étape 10** : « Deuxième couche. … Débranche
  le câble [B] et laisse-le débranché. Puis branche le câble [C] dans la prise [M]. » Pendant ces étapes, débrancher ou
  déplacer n’est jamais puni ; seule une fiche branchée dans la mauvaise prise coûte −8 s (puis l’Entité remet tout).
  Hors de ces étapes, toucher aux câbles coûte −5 s et l’Entité rebranche. L’Entité ment aussi (« Non ! Branche plutôt… », œil rouge).
- **Rotatifs = lettres, clavier = chiffres** (règle de Pascal) : E1–E4 n’affichent plus jamais de chiffres, seulement l’anneau
  `A-V`. Le n° de série devient `L C L C-L C L C` (ex. `F9R0-T8B2`) : étape 1 = ses **4 lettres** (dans l’ordre en
  moyen-difficile, en partant de la fin en difficile) sur E1–E4 ; les chiffres restent pour les serrures et le clavier 4×4.
- **CYD 2 = moniteur cardiaque (ECG)** hors labyrinthe : tracé P-QRS-T balayé de gauche à droite avec traînée phosphore et
  spot lumineux, cœur qui bat, BPM et état. Veille ~70 BPM (cyan, `VEILLE`) ; en jeu le pouls monte avec le chrono
  (plus vite sous 3 min et sous 60 s), chaque erreur (+20 à 25 BPM d’adrénaline qui retombe lentement), les répliques et
  mensonges de l’Entité, l’hésitation : vert `STABLE` < 95, ambre `STRESS` 95-125, rouge `STRESS ÉLEVÉ` / `CRITIQUE` ≥ 125
  (léger tremblement). Victoire : retour à 72 BPM `STABLE` ; explosion : tracé plat `0 BPM · ARRÊT`. Purement visuel, aucun bip.
  Étapes 5 et 9 : labyrinthe inchangé.
- **OLED** : les traits rouges vus sur « L U L T » étaient le brouillage volontaire d’un mensonge, tiré au hasard sur tout
  l’écran ; il reste mais seulement en cadre rouge et sur les bords, les lettres restent nettes.
- **Chargement bloqué à 14 % corrigé** (mini PC avec un ancien service worker) : chaque module est importé avec `?v=0.2.3`
  (un ancien SW ne peut plus servir un vieux `game.js` au nouvel `app.js`) ; `sw.js` fait `skipWaiting()` à l’installation
  et sert `.js` / `.css` / `.json` réseau d’abord (cache seulement hors ligne) ; le SW est enregistré dès l’écran de chargement
  (`updateViaCache: 'none'`) ; une erreur de module s’affiche aussitôt et « Réessayer » désinscrit le SW de l’app et vide ses
  anciens caches (jamais `entite-mallette-v015-*` / `v016-*`) avant de recharger.

## Version 0.2.2 (23 nov. 2026)

- **KY-040 sans boutons + / −** : on tourne le bouton lui-même (anneau de 20 crans, repère blanc, 18° par cran, tic à chaque cran).
  - Glisser : torsion autour du bouton (départ sur le bord) ou glissé horizontal (départ au centre ; 20 px = 1 cran, droite = +1).
  - Molette : haut = +1, bas = −1. Toucher le tiers gauche = −1, le tiers droit = +1, **le centre = clic** (valider).
  - Clavier : ←/↓ = −1, →/↑ = +1, Entrée/Espace = clic.
- **Cryptex à 20 lettres** : 20 crans = 1 tour = l’anneau `A B C D E F G H I J L M N O P R S T U V` (sans K, Q, W, X, Y, Z).
  Étape 1 : chiffres (0-9). Étape 8 : l’Entité épelle un mot français de 4 lettres (NORD, CODE, LUNE, STOP, MARS, PORT, VENT,
  NUIT, CAGE, BLEU, NOIR, SOIR, TOUR, FILS ; en palier difficile, épelé à l’envers) ; on le compose sur les 4 encodeurs,
  l’OLED affiche les lettres choisies (jamais la réponse), puis clic au centre d’un bouton.
- **5 câbles banane base → couvercle** : chaque câble de couleur part d’un port de la base et monte se brancher par-dessous
  dans sa douille (1 à 5) du couvercle. Débranché, la douille reste vide et la fiche retombe sur la base, à côté de son port.
  Un mauvais câble retombe aussi (pénalité), puis l’Entité le rebranche. En paysage et sur ordinateur, les câbles passent
  sous les douilles, chacun sur sa voie, et rejoignent les ports au bord gauche de la base.

## Version 0.2.1 (23 nov. 2026)

Tout est dans la valise : une seule vue, la mallette ouverte, sans onglet et sans aucune pièce sur la coque extérieure.
Le jeu démarre directement mallette ouverte.

- **Couvercle (vue intérieure, panneau 273×169, 32 mm)**
  - En haut, symétrique : haut-parleur gauche `SPK-L` (3 W 8 Ω) | CYD 1, l’œil de l’Entité, au centre | haut-parleur droit `SPK-R`.
    Les deux grilles pulsent quand l’Entité parle.
  - Barre WS2812B de 32 LED (quatre barrettes de 8 en chaîne), groupées en 8 paquets de 4, chiffres 1 à 8 au-dessus de chaque groupe. Voir [`HARDWARE.md`](HARDWARE.md).
  - Pochette fine (note tactique). Le n° de série et « RÉÉCOUTER » sont sur le CYD 2, plus sur le couvercle.
  - Baie de 5 fiches banane Keadic (rouge, noir, bleu, jaune, vert).
- **Base (83 mm)** : TM1637 + OLED, 4 encodeurs KY-040, CYD 2 + joystick (labyrinthe ; l’Entité peut inverser les axes),
  clavier membrane 4×4 seul, 2 trappes SG90 (A, B), 2 serrures à clé Gebildet (I, II) (v0.4),
  et deux **leviers à capot** : bleu `ARM` (armement) et rouge `TRANSMIT` (fin de partie).
  Il n’y a plus de bouton rond TRANSMIT ni de haut-parleur dans la base.

Levier à capot : toucher le capot pour le lever, puis toucher le levier pour le basculer.
Basculer le levier rouge avant l’étape 12 coûte −8 s et 1 erreur (le levier retombe) ; l’Entité pousse à le faire.

### Mise en page (v0.2.1 ; pour la v0.3, voir plus haut et HARDWARE.md)

La mallette tient entière dans l’écran, sans défiler, sans chevauchement :

- Portrait 412×915 : bandeau compact, couvercle (haut-parleurs + œil, barre LED, Pochette, fiches),
  puis la base : TM1637 + OLED et encodeurs, CYD 2 + joystick | serrures, clavier 4×4 | trappes et leviers à capot.
- Paysage 915×412 et bureau 1280×800 : couvercle à gauche, base à droite en trois colonnes.
- Écrans plus courts : la page défile et une pastille « ↓ COMMANDES » s’affiche tant que le bas n’est pas visible.
- Bandeau : « PROB. ÉCHEC » (probabilité d’échec).

Il n’y a pas de lecteur RFID, pas de badge, pas de manuel, pas de mode à deux joueurs et pas de mode facile.

### Règle de base : rien d’écrit

Aucun code, aucune réponse et aucune consigne n’est écrit à l’écran. Les indices sont dictés
(voix ElevenLabs pour l’intro et le départ, voix française de l’appareil, grave et lente, pour le reste),
et l’œil pulse avec la voix. « Réécouter », sur l’écran du bas (CYD 2), redit le dernier indice.
Une courte légende silencieuse s’affiche seulement si la synthèse vocale est absente ou si le son est coupé.

**Œil rouge = mensonge.** Pendant que tu choisis, l’Entité affirme des choses fausses (« C’était 7…, dépêche-toi »,
« Débranche le bleu avant que ça saute ! », « Bascule le levier rouge maintenant ! »), allume de faux repères,
accélère le tic-tac si tu hésites (15 s sans geste : chrono ×1,6), et pousse vers les mauvais raccourcis
(levier rouge trop tôt, mauvaise fiche, mauvais encodeur, joystick inversé).

### Déroulé (8 minutes, 12 étapes après l’armement)

Armement : lever le capot bleu puis basculer le levier ARM. Le chrono part.

1. Molettes (fragment 1) · 2. Trappe (5 barrettes) · 3. Simon sur les barrettes et les prises (fragment 2) ·
4. Fiches banane (fragment 3) · 5. Labyrinthe (fragment 4) · 6. Code 1 au clavier — une trappe libère les clés ·
7. Serrures à clé (I, II), dans le bon ordre · 8. Cryptex : mot de 5 lettres épelé · 9. Labyrinthe saboté (axes inversés par moments) ·
10. Câbles, couche 2 · 11. Code 2 · 12. Lever le capot rouge et basculer le levier TRANSMIT.

Erreur : −5 s ou −8 s et +3,2 % d’échec. Avertissements à 30 s et 10 s ; à zéro, la mallette saute.
Deux paliers cachés (moyen, difficile) tirés ~50/50 ; les règles changent selon le palier
(ordre inversé, fréquence rare, etc.) et se déduisent de ce qui est dicté et du n° de série.

### Paramètres d’URL

- `?seed=N` : partie reproductible (même palier, même série, mêmes réponses).
- `?debug=1` : expose `window.__entiteDebug` (run, state, face, voiceLog, voiceStats, musicStats,
  ttsAvailable, forceSabotage(on), idle(ms), cables(), simon, simonTouch(n), cydBig()) pour les tests.
  `&simon=rapide` (avec `debug=1`) accélère la lecture du Simon ; `&voix=rapide` raccourcit la synthèse.

## Voix : `voix/manifest.json`

Toutes les répliques (89) sont listées dans `voix/manifest.json`. Chaque entrée :

| champ | sens |
|---|---|
| `id` | identifiant (ex. `clue_code1`, `chiffre_7`, `taunt_debranche`) |
| `file` | `voix/<id>.mp3` |
| `dfplayerTrack` | numéro de piste DFPlayer Mini (`0001`, `0002`, …) pour la vraie mallette |
| `category` | `intro`, `clue`, `digit`, `color` (dont `cable_*`), `socket` (`prise_1` … `prise_5`), `letter` (les 20 lettres de l’anneau), `taunt`, `sabotage`, `outcome` |
| `source` | `elevenlabs`, `placeholder` ou `tts` |
| `mp3Ready` | `true` seulement si le mp3 existe vraiment |
| `text` | texte français exact à enregistrer |

Une phrase du jeu est une réplique seule ou une suite d’ids (ex. `clue_code1` + `chiffre_4` + `chiffre_9` …).
Si toutes les répliques d’une suite ont `mp3Ready: true`, les mp3 sont joués (repli sur la synthèse en cas d’échec) ;
sinon la phrase est dite directement par la synthèse vocale. Aucun mp3 non prêt n’est demandé (0 erreur 404).

En v0.3.0, 178 répliques au manifeste : les mp3 ElevenLabs (pass de clarté v0.2.5g ; `intro` 43669 octets,
`depart` 66656 octets) sauf 25 répliques v0.3 en synthèse (6 nouvelles, 19 réécrites, voir `voix/A-ENREGISTRER-v0.3.md`)
et 8 retirées. Les URL portent `?v=0.3.2`. Pour remplacer une voix : enregistrer `voix/<id>.mp3`
avec le texte exact, garder `mp3Ready` à `true` et `source` à `elevenlabs`, puis monter la version du
service worker. Les fichiers numérotés `dfplayerTrack` se copient tels quels sur la carte SD du DFPlayer
(`0001.mp3`, …).

`voix/voix.json` (ancienne liste) est gardé pour compatibilité. `voix/raw/` et `voix/_test/` restent locaux,
jamais publiés.

## Fichiers

- `index.html`, `css/app.css` : interface et rendu de la mallette.
- `js/app.js` : déroulé, gestes, pression de l’Entité, boucle.
- `js/game.js` : tirage d’une partie (graine mulberry32, paliers, réponses, mensonges, labyrinthes).
- `js/panel-config.js` : cotes Lykus HC-3010 (extérieur 335×260×130, intérieur 300×200×120, base 83, couvercle 32,
  panneau 273×169 en deux moitiés 136,5×169) et implantation des pièces : tout dans le couvercle (`lid`) ou la base (`base`),
  2 haut-parleurs `SPK-L` / `SPK-R` horizontaux dans les coins du haut, 5 barrettes en zigzag + 5 prises, base « version 3 » (voir HARDWARE.md), aucune pièce sur la coque.
- `js/audio.js`, `js/voice-manifest.js`, `js/sfx.js`, `js/eye.js`, `js/preload.js` : voix, sons, œil, préchargement.
- `audio/tension.mp3` (192827 octets) : musique de tension.
- `js/guide.js` : objectifs, modules actifs, indices (v0.2.5 : bandeau étape 10 = consigne dictée). `js/battery.js` : modèle de batterie 3S (v0.2.4).
- `sw.js` : service worker, cache `entite-mallette-v0.3.2` (manifeste des voix inclus). À l’activation, les anciens
  caches `entite-mallette-*` (dont `entite-mallette-v0.2.2`, `entite-mallette-v0.2.1`, `entite-mallette-v0.2.0-r2`, `entite-mallette-v0.2.0` et `entite-mallette-v0.1.5-base`) sont supprimés, sauf ceux des archives (`entite-mallette-v015-*`, `entite-mallette-v016-*`, `entite-mallette-v026a-*`).

## Tests

### Avant chaque push

Voir la liste exacte : [`qa/VERIFY.md`](qa/VERIFY.md).

Lancer `npm run qa` (ou `node tests/fullrun.mjs --qa`). Le test joue des parties complètes, étapes 0 à 12,
avec **au moins 20 graines** en moyen et **20** en difficile (liste fixe + quelques graines aléatoires
journalisées), jusqu’à couvrir **toutes** les variantes et les **deux** paliers. `?debug=1` ne sert qu’à lire
les réponses : la saisie se fait par de vrais taps ou clics. À chaque réussite il vérifie que :

- l’étape suivante démarre tout de suite ;
- la voix passe à la réussite puis à l’objectif suivant en ~1,5 s, sans rejouer une réplique de l’étape d’avant
  (y compris si une consigne longue ou un indice était en cours) ;
- à l’étape 3, « Réécouter » (et un indice) rejoue la séquence lumineuse ;
- aux étapes code (3, 6, 11), un faux code est refusé, puis le bon fait avancer.

Zéro échec exigé. Ne pas pousser si ce test échoue. C’est le contrôle de qualité avant d’assembler la valise.
Le même script tourne dans GitHub Actions à chaque push et à chaque pull request (flux **QA**, coche rouge si échec).

```
npm run qa
# contre le site en ligne :
npm run qa -- --base-url https://passcool17.github.io/entite-mallette/
# jeu couvrant minimal (si un serveur écoute déjà) :
#   node tests/fullrun.mjs http://127.0.0.1:8794/
```

Ensuite, le test léger de la version en cours :

```
node tests/v025.mjs            # ou : node tests/v025.mjs <base>
```

`tests/v025.mjs` (test léger v0.2.5) : bandeau de l’étape 10 = consigne dictée (les 3 variantes), persistant jusqu’à
la réussite ; bouton Indice à l’étape 10 (gratuit, −15 s, −30 s) ; 172 mp3 prêts, fragments de l’étape 10 enchaînés,
repli synthèse si un id est absent ; imports `?v=0.2.6` ; overflow 0 en 412×915 à l’étape 10 (graines 0, 2, 7 et variante la plus longue) ; jauge batterie sur le CYD 2 ; voix ElevenLabs `?v=0.2.6` ; numéros 1–8 au-dessus de la barre LED ; Réécouter rejoue la séquence lumineuse (étape 3) ; 0 erreur 404. Captures dans `/workspace/qa/entite-mallette/v0.2.5-live/`.

`tests/v024.mjs` concerne la v0.2.4 (clarté, son mixé, batterie, paliers).


`tests/v023.mjs` (147 vérifications) : jeu de 5 couleurs exact et distinct ; glisser-déposer vers n’importe quelle prise,
échange et débranchement (doigt en portrait et paysage, souris sur bureau, prise survolée) ; toucher-choisir, échange et
débranchement ; cibles ≥ 44 ; étapes 4 et 10 (voix, pénalités, débrancher neutre) ; rotatifs en lettres seulement aux
étapes 1 et 8 (OLED jamais en chiffres), plaque `L C L C-L C L C` ; partie complète graine 42 (cryptex compris), joystick 16/16,
levier rouge trop tôt ; ECG du CYD 2 (veille, adrénaline après une erreur, ≥ 125 BPM sous 60 s, victoire 72, explosion 0) ;
OLED net pendant un mensonge ; 400 graines au hasard cohérentes ; imports versionnés `?v=0.2.3`, SW (skipWaiting, réseau
d’abord), démarrage 0 % → prêt sans erreur ; `voix/_test/` jamais indexé ; manifeste, mp3, symétrie du couvercle,
0 débordement / chevauchement en 412×915, 915×412, 1280×800 et 320×640 ; 0 erreur. Captures dans
`/workspace/qa/entite-mallette/v0.2.3-dev/` (`01-mallette-412.png`, `02-mallette-412-crossed-patchbay.png`,
`03-mallette-915x412-crossed.png`, `04-mallette-1280x800-crossed.png`, `05-cyd2-ecg-stress.png`).

Versions précédentes :

`tests/v022.mjs` (Playwright) joue une partie complète (graine 42) jusqu’à la victoire et vérifie : 0 bouton + / − sur les
KY-040 ; molette, glissé au doigt, torsion (18° par cran), bords −1/+1, clavier et clic au centre ; anneau de 20 lettres
(20 crans = 1 tour) ; l’étape cryptex (mot épelé à la voix, jamais écrit, composé sur l’OLED) et l’étape chiffres ;
5 câbles base → couvercle branchés, puis fiche retombée côté base une fois débranchée (portrait, paysage, bureau) ;
couvercle symétrique, 0 débordement et 0 chevauchement en 412×915, 915×412, 1280×800 et 320×640 ; joystick 16/16 ;
levier rouge trop tôt ; aucune réponse écrite ; mp3 ElevenLabs intacts ; manifeste ; cache du service worker ; 0 erreur.
Captures dans `/workspace/qa/entite-mallette/v0.2.2-dev/` (`01-mallette-412.png`, `02-mallette-412-cryptex-unplug.png`,
`03-mallette-915x412.png`, `04-mallette-1280x800.png`).
`tests/v021.mjs` concerne la v0.2.1 (boutons + / −), `tests/v020.mjs` la v0.2.0 (trois faces). Les anciens tests (`tests/v011*.mjs` … `v015`, `paliers.mjs`, `run.mjs`) concernent la v0.1.x.

## Historique

- 0.2.6 : n° de série + RÉÉCOUTER sur le CYD 2 (plus de plaque rivetée ni d’ECG) ; barre 32 LED en 8 groupes de 4 (4 barrettes CANADUINO en chaîne) ; CI GitHub Actions (`npm run qa`).
- 0.2.5 : bandeau étape 10 = consigne de câblage dictée ; voix mp3 par id avec repli synthèse ; v0.2.5g voix ElevenLabs plus claires (172 fichiers) ; v0.2.5h numéros 1–8 sur la barre LED ; v0.2.5i Réécouter rejoue la séquence lumineuse ; à la réussite, étape et voix passent tout de suite à la suite ; test de partie complète `tests/fullrun.mjs`.
- 0.2.4 : clarté (objectif, indices, tutoriel), son mixé −8 dB, jauge batterie 3S, paliers moyen / difficile.
- 0.2.3 : baie banane 5×5 (glisser ou toucher), 5 couleurs distinctes, rotatifs = lettres seulement, ECG sur le CYD 2, chargement à 14 % corrigé.
- 0.2.2 : KY-040 sans + / − (on tourne le bouton), cryptex de 20 lettres, câbles banane base → couvercle.
- 0.2.1 : une seule vue, tout dans la valise ; haut-parleurs de part et d’autre de l’œil ; leviers à capot à la place du bouton TRANSMIT.
- 0.2.0 : refonte « Cool Escape Props » en trois faces (Dessus, Flanc, Mallette). Plus de lecteur RFID, plus d’éléments Keep Talking.
- 0.1.5 : 12 étapes en deux couches, 8 minutes (archivée sur entite-mallette-v015).
- 0.1.6 : énigmes de logique visuelle (archivée sur entite-mallette-v016).
- 0.1.4 et avant : déductions depuis le n° de série, mensonges, plein écran, musique, graines.
