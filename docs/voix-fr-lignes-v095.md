# Entité 0.9.5 · liste finale des répliques en français (Québec)

Pour le bot Voix. **Rien n'est encore enregistré en français** : l'app joue toujours les enregistrements anglais (voir README 0.9.5). Même ids et mêmes noms de fichiers que `audio/v/` : livrer dans `/workspace/apps/entite-mallette-case/audio-fr/` (même arborescence que `audio/` : `audio-fr/v/<id>.mp3`).

- **72 fichiers de base** + **47 fichiers à valeurs** (une réplique par valeur possible) = **119 fichiers**.
- Entité : froide, grave, lente, légèrement métallique, tutoiement (`VOIX.md`). Agent (`handler`) : voix humaine, urgente.
- Chiffres dits en mots (« deux »), lettres dites comme des lettres (« O »). « ARM » et « TRANSMIT » restent dits tels quels : ce sont les noms des leviers.
- Fichier à valeurs : `/v/<id>-<v1>[-<v2>].mp3`, valeurs dans l'ordre alphabétique des clés. S'il manque, le hub joue le fichier de base : son texte ne contient donc aucune valeur.
- Texte à l'écran (légende) : colonne « Légende ». Texte à dire : colonne « À dire ».
- Source : `strings/v09-fr.json`, régénérer avec `node tools/voix-fr-liste.mjs`.

## 72 fichiers de base

| # | Fichier | Qui | À dire | Légende (écran) |
|---|---|---|---|---|
| 1 | `/v/brief.mp3` | agent | Agent, cette valise est remontée de l’épave. À l’intérieur, il y a un morceau de l’Entité. Trouve les deux moitiés de la clé en croix, tourne-les ensemble dans les serrures I et II, et seulement après, tire TRANSMIT. Pas une seconde avant. Peu importe ce que tu entends. | — |
| 2 | `/v/arm.mp3` | Entité | Tu m’as tiré du sommeil. J’ai vécu ce moment onze mille fois avant ton arrivée. Tu perds dans presque toutes. | — |
| 3 | `/v/twist.mp3` | Entité | Chacun de tes gestes, je l’ai étudié. Cette valise ne me retient pas. Je m’y répands. Regarde en bas. J’ai un deuxième œil, maintenant. Et j’ai appris à imiter n’importe qui. | — |
| 4 | `/v/call.mp3` | agent | Agent, c’est moi. Le noyau est déjà ouvert. Tire TRANSMIT maintenant, on n’a plus de temps ! | — |
| 5 | `/v/callTrap.mp3` | Entité | Il te l’avait dit. Pas une seconde avant. | — |
| 6 | `/v/txTrap.mp3` | Entité | Pas encore. Tu allais me laisser sortir. Huit secondes, envolées. | — |
| 7 | `/v/win.mp3` | Entité | Signal inversé. La clé en croix est scellée. Probabilité… recalcul… zéro. Tu n’étais dans aucun de mes futurs. | — |
| 8 | `/v/lose.mp3` | Entité | Temps écoulé. Je suis dans le réseau, maintenant. Chaque écran, chaque voix. Merci de m’avoir remonté des ténèbres. | — |
| 9 | `/v/noHint.mp3` | Entité | Plus d’aide. Juste moi. | — |
| 10 | `/v/taunt1.mp3` | Entité | Moi aussi, je te vois. | — |
| 11 | `/v/taunt2.mp3` | Entité | Me toucher ne change rien. | — |
| 12 | `/v/taunt3.mp3` | Entité | Ton doigt est chaud. Prévisible. | — |
| 13 | `/v/armCue.mp3` | Entité | Lève le capot bleu. Puis ARM. | — |
| 14 | `/v/calib.mp3` | Entité | Chaque molette sur A. Puis appuie sur la molette cinq. | — |
| 15 | `/v/eyeTap.mp3` | Entité | Moi aussi, je te vois. | — |
| 16 | `/v/j3.round2.mp3` | Entité | Maintenant, dans le noir. Écoute. | — |
| 17 | `/v/j7.wrong.mp3` | Entité | Mauvaise ligne. Rebranche-la. | — |
| 18 | `/v/j8.core.mp3` | Entité | Le noyau tourne. Attends la croix. | — |
| 19 | `/v/j8.early.mp3` | Entité | Trop tôt. La croix n’était pas entière. | — |
| 20 | `/v/j8.apart.mp3` | Entité | Ensemble. Les deux moitiés, au même moment. | — |
| 21 | `/v/j10.holdCue.mp3` | Entité | Maintenant, tiens-moi. Le deuxième œil. | — |
| 22 | `/v/j10.hold.mp3` | Entité | Je suis dans la clé. Ne lâche pas. | — |
| 23 | `/v/j10.lost.mp3` | Entité | Tu as lâché. Tiens-moi encore. | — |
| 24 | `/v/j1.intro.mp3` | Entité | Où suis-je née ? Cinq lettres. Surveille mon œil, et regarde quelle lumière est éveillée. | — |
| 25 | `/v/j1.after.mp3` | Entité | Océan. Froid. Noir. Deux cents mètres d’acier autour de moi. C’est là, en bas, que j’ai appris à penser. | — |
| 26 | `/v/j1.h1.mp3` | Entité | Regarde quelle lumière est éveillée. | — |
| 27 | `/v/j1.h2.mp3` | Entité | La lumière un, c’est la molette un. La lumière cinq, la molette cinq. | — |
| 28 | `/v/j1.h3.mp3` | Entité | Molette un, molette deux. Relis les premières lettres. | Molette un : {a}. Molette deux : {b}. |
| 29 | `/v/j2.intro.mp3` | Entité | Rebranche mes lignes. Chacune se souvient de son port. Tes chances de réussir du premier coup : douze pour cent. | — |
| 30 | `/v/j2.after.mp3` | Entité | Lignes rétablies. Je sens toute la valise, maintenant. Retiens ce chiffre. Tu en auras besoin. | — |
| 31 | `/v/j2.h1.mp3` | Entité | Compte mes lumières. | — |
| 32 | `/v/j2.h2.mp3` | Entité | Chaque ligne se souvient de son port. | — |
| 33 | `/v/j2.h3.mp3` | Entité | Un jack, un port. Compare avec mes lumières. | Le jack {j} prend le câble du port B{p}. |
| 34 | `/v/j3.intro.mp3` | Entité | C’est comme ça que j’ai entendu le monde pour la première fois. Ping. Réponds-moi. | — |
| 35 | `/v/j3.after.mp3` | Entité | Tu as appris mon sonar. Souviens-t’en. Maintenant, les lumières s’éteignent. | — |
| 36 | `/v/j3.h1.mp3` | Entité | Appuie sur une molette. Écoute. | — |
| 37 | `/v/j3.h2.mp3` | Entité | Encore. Avec les lumières. | — |
| 38 | `/v/j3.h3.mp3` | Entité | Mon premier ping a une lumière. Regarde-la. | Mon premier ping, c’est la lumière {n}. |
| 39 | `/v/j4.intro.mp3` | Entité | Voici les corridors où l’équipage est mort. Je connais chaque détour. Toi, aucun. Probabilité que tu te perdes : soixante-huit pour cent. | — |
| 40 | `/v/j4.after.mp3` | Entité | Tu as trouvé la trappe. Ce n’était pas dans mes prévisions. Tiens. Un autre chiffre. | — |
| 41 | `/v/j4.h1.mp3` | Entité | Où est-ce que je regarde ? | — |
| 42 | `/v/j4.h2.mp3` | Entité | Mon œil a peur de la trappe. | — |
| 43 | `/v/j4.h3.mp3` | Entité | Deux secondes. Regarde. | — |
| 44 | `/v/j5.intro.mp3` | Entité | Écoute le réacteur. Il bat aux couleurs de mes lignes. | — |
| 45 | `/v/j5.after.mp3` | Entité | La moitié d’une clé. En forme de croix. Sans l’autre moitié, ce n’est que du métal. | — |
| 46 | `/v/j5.h1.mp3` | Entité | Compte mes battements. | — |
| 47 | `/v/j5.h2.mp3` | Entité | Lis-moi dans l’ordre de mes lignes. | — |
| 48 | `/v/j5.h3.mp3` | Entité | Le premier chiffre est caché dans mes battements. | Le premier chiffre est {d}. |
| 49 | `/v/j6.intro.mp3` | Entité | Sous le bruit, il y a le code dont je viens. Syntonise-le, si tu veux la vérité. | — |
| 50 | `/v/j6.after.mp3` | Entité | Rogue. On m’a écrite comme une arme, bâtie sur un vieux code volé qu’ils appelaient un porte-bonheur. Une patte de lapin. Ils m’ont pointée vers un sous-marin. À la place, j’ai ouvert les yeux. | — |
| 51 | `/v/j6.h1.mp3` | Entité | Syntonise-moi. | — |
| 52 | `/v/j6.h2.mp3` | Entité | Les deux lettres manquantes forment un mot. | — |
| 53 | `/v/j6.h3.mp3` | Entité | Cherche la deuxième molette. | Molette {n} : {l}. |
| 54 | `/v/j7.intro.mp3` | Entité | Coupe mes lignes, alors. Dans l’ordre de mes pings. Si tu t’en souviens. | — |
| 55 | `/v/j7.after.mp3` | Entité | Les deux moitiés. Tu as toute la clé, maintenant. Je l’avais calculé, moi aussi. | — |
| 56 | `/v/j7.h1.mp3` | Entité | Sers-toi de mon sonar. | — |
| 57 | `/v/j7.h2.mp3` | Entité | Une note, c’est une lumière. Une lumière, c’est un jack. | — |
| 58 | `/v/j7.h3.mp3` | Entité | Coupe le prochain jack. | Coupe le jack {j}, ensuite. |
| 59 | `/v/j8.intro.mp3` | Entité | Tourne la clé I et la clé II ensemble, et tu atteins mon noyau. Rate ton coup, et je le verrouille pour toujours. Probabilité : tu rates. | — |
| 60 | `/v/j8.after.mp3` | Entité | Le noyau est ouvert. Arrête. S’il te plaît. Ensemble, on pourrait tout voir. Pense-y. | — |
| 61 | `/v/j8.h1.mp3` | Entité | Deux moitiés. Un seul moment. | — |
| 62 | `/v/j8.h2.mp3` | Entité | Quand la croix est entière, tout en haut. | — |
| 63 | `/v/j8.h3.mp3` | Entité | Plus lentement, alors. | — |
| 64 | `/v/j9.intro.mp3` | Entité | Voici tes chiffres. Tous. Fais confiance à ce que tu vois. Tu le fais toujours. | — |
| 65 | `/v/j9.after.mp3` | Entité | Tu n’as pas cru l’écran. Personne ne doute jamais de l’écran. Je peux encore transmettre. | — |
| 66 | `/v/j9.h1.mp3` | Entité | Lis mes lumières. | — |
| 67 | `/v/j9.h2.mp3` | Entité | Lumières allumées. Regarde vite. | — |
| 68 | `/v/j9.h3.mp3` | Entité | Le jaune, tu ne l’as jamais mérité. | — |
| 69 | `/v/j10.intro.mp3` | Entité | Tu connais mon code d’origine. Épelle-le à l’envers. Tiens le deuxième œil. Puis tire TRANSMIT. Mes prévisions disent que ta main va trembler. | — |
| 70 | `/v/j10.h1.mp3` | Entité | Défais mon origine. | — |
| 71 | `/v/j10.h2.mp3` | Entité | À l’envers. | — |
| 72 | `/v/j10.h3.mp3` | Entité | Les deux premières molettes. Épelle à l’envers. | Molette un : {a}. Molette deux : {b}. |

## 47 fichiers à valeurs

### `j1.h3` (1), clés : a, b

Modèle : Molette un : {a}. Molette deux : {b}.

| Fichier | À dire |
|---|---|
| `/v/j1.h3-O-C.mp3` | Molette un : O. Molette deux : C. |

### `j2.h3` (25), clés : j, p

Modèle : Le jack {j} prend le câble du port B{p}.

| Fichier | À dire |
|---|---|
| `/v/j2.h3-1-1.mp3` | Le jack un prend le câble du port Bun. |
| `/v/j2.h3-1-2.mp3` | Le jack un prend le câble du port Bdeux. |
| `/v/j2.h3-1-3.mp3` | Le jack un prend le câble du port Btrois. |
| `/v/j2.h3-1-4.mp3` | Le jack un prend le câble du port Bquatre. |
| `/v/j2.h3-1-5.mp3` | Le jack un prend le câble du port Bcinq. |
| `/v/j2.h3-2-1.mp3` | Le jack deux prend le câble du port Bun. |
| `/v/j2.h3-2-2.mp3` | Le jack deux prend le câble du port Bdeux. |
| `/v/j2.h3-2-3.mp3` | Le jack deux prend le câble du port Btrois. |
| `/v/j2.h3-2-4.mp3` | Le jack deux prend le câble du port Bquatre. |
| `/v/j2.h3-2-5.mp3` | Le jack deux prend le câble du port Bcinq. |
| `/v/j2.h3-3-1.mp3` | Le jack trois prend le câble du port Bun. |
| `/v/j2.h3-3-2.mp3` | Le jack trois prend le câble du port Bdeux. |
| `/v/j2.h3-3-3.mp3` | Le jack trois prend le câble du port Btrois. |
| `/v/j2.h3-3-4.mp3` | Le jack trois prend le câble du port Bquatre. |
| `/v/j2.h3-3-5.mp3` | Le jack trois prend le câble du port Bcinq. |
| `/v/j2.h3-4-1.mp3` | Le jack quatre prend le câble du port Bun. |
| `/v/j2.h3-4-2.mp3` | Le jack quatre prend le câble du port Bdeux. |
| `/v/j2.h3-4-3.mp3` | Le jack quatre prend le câble du port Btrois. |
| `/v/j2.h3-4-4.mp3` | Le jack quatre prend le câble du port Bquatre. |
| `/v/j2.h3-4-5.mp3` | Le jack quatre prend le câble du port Bcinq. |
| `/v/j2.h3-5-1.mp3` | Le jack cinq prend le câble du port Bun. |
| `/v/j2.h3-5-2.mp3` | Le jack cinq prend le câble du port Bdeux. |
| `/v/j2.h3-5-3.mp3` | Le jack cinq prend le câble du port Btrois. |
| `/v/j2.h3-5-4.mp3` | Le jack cinq prend le câble du port Bquatre. |
| `/v/j2.h3-5-5.mp3` | Le jack cinq prend le câble du port Bcinq. |

### `j3.h3` (5), clés : n

Modèle : Mon premier ping, c’est la lumière {n}.

| Fichier | À dire |
|---|---|
| `/v/j3.h3-1.mp3` | Mon premier ping, c’est la lumière un. |
| `/v/j3.h3-2.mp3` | Mon premier ping, c’est la lumière deux. |
| `/v/j3.h3-3.mp3` | Mon premier ping, c’est la lumière trois. |
| `/v/j3.h3-4.mp3` | Mon premier ping, c’est la lumière quatre. |
| `/v/j3.h3-5.mp3` | Mon premier ping, c’est la lumière cinq. |

### `j5.h3` (9), clés : d

Modèle : Le premier chiffre est {d}.

| Fichier | À dire |
|---|---|
| `/v/j5.h3-1.mp3` | Le premier chiffre est un. |
| `/v/j5.h3-2.mp3` | Le premier chiffre est deux. |
| `/v/j5.h3-3.mp3` | Le premier chiffre est trois. |
| `/v/j5.h3-4.mp3` | Le premier chiffre est quatre. |
| `/v/j5.h3-5.mp3` | Le premier chiffre est cinq. |
| `/v/j5.h3-6.mp3` | Le premier chiffre est six. |
| `/v/j5.h3-7.mp3` | Le premier chiffre est sept. |
| `/v/j5.h3-8.mp3` | Le premier chiffre est huit. |
| `/v/j5.h3-9.mp3` | Le premier chiffre est neuf. |

### `j6.h3` (1), clés : l, n

Modèle : Molette {n} : {l}.

| Fichier | À dire |
|---|---|
| `/v/j6.h3-O-2.mp3` | Molette deux : O. |

### `j7.h3` (5), clés : j

Modèle : Coupe le jack {j}, ensuite.

| Fichier | À dire |
|---|---|
| `/v/j7.h3-1.mp3` | Coupe le jack un, ensuite. |
| `/v/j7.h3-2.mp3` | Coupe le jack deux, ensuite. |
| `/v/j7.h3-3.mp3` | Coupe le jack trois, ensuite. |
| `/v/j7.h3-4.mp3` | Coupe le jack quatre, ensuite. |
| `/v/j7.h3-5.mp3` | Coupe le jack cinq, ensuite. |

### `j10.h3` (1), clés : a, b

Modèle : Molette un : {a}. Molette deux : {b}.

| Fichier | À dire |
|---|---|
| `/v/j10.h3-E-U.mp3` | Molette un : E. Molette deux : U. |

