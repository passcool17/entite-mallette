# Entité v0.8 — English lines for Voix

Placeholder English voices for the v0.8 case game. **Do not overwrite** the 252 French files in `voix/<id>.mp3`.

**Path the loader will use:** `voix/en/<id>.mp3`

**Format:** mp3, mono, 44 100 Hz, about 80 kbps, loudness about **−18 LUFS** (same as `voix/depart.mp3`). English.

This list is the lines the case game actually speaks today (`say()` in `js/v08/core.js`): trial intros, hints, and the end-screen lines. Liar stereo statements are omitted. Gaze and Last Cut still *play* some lines left/right; those panned lines are flagged, not requested.

## A. Record these (fixed text)

| id | text | file |
| --- | --- | --- |
| `game_outcomeWin` | Impossible. You disarmed me. | `voix/en/game_outcomeWin.mp3` |
| `game_outcomeBoom` | Too slow. | `voix/en/game_outcomeBoom.mp3` |
| `codebreaker_voice` | Someone tried to open my lock three times. Read their attempts. Then type the code. Once. | `voix/en/codebreaker_voice.mp3` |
| `liar_voice` | Two of me speak now. One of us always lies. Choose your door. | `voix/en/liar_voice.mp3` |
| `nextinline_voice` | My bars follow a rule. Bar five is missing. Build it. | `voix/en/nextinline_voice.mp3` |
| `jacklogic_voice` | Five cables. Five jacks. My rules. Obey all of them. | `voix/en/jacklogic_voice.mp3` |
| `wordlock_voice` | One of my ten words opens me. Three tries. Guess wisely: a word that cannot be right may tell you more. | `voix/en/wordlock_voice.mp3` |
| `barflip_voice` | My bars are the wrong colours. Make them all green. Read my wiring first. | `voix/en/barflip_voice.mp3` |
| `safecracker_voice` | Three dials. Listen to my lock. It tells you which way. | `voix/en/safecracker_voice.mp3` |
| `simon_voice` | Watch my lights. Then watch my eye. | `voix/en/simon_voice.mp3` |
| `gaze_voice` | Two of us will read you numbers. Trust the one I look at. | `voix/en/gaze_voice.mp3` |
| `clocklock_voice` | My lock opens on one second only. Count my green lights. | `voix/en/clocklock_voice.mp3` |
| `lastcut_voice` | One cable keeps me alive. My voices will tell you which ones it is not. | `voix/en/lastcut_voice.mp3` |
| `handshake_voice` | Five moves to shut me down. In my order. | `voix/en/handshake_voice.mp3` |
| `hint_codebreaker_1` | Look at CYD 2: the earlier tries and their dots. | `voix/en/hint_codebreaker_1.mp3` |
| `hint_codebreaker_2` | Start with a try that has no dots: none of its digits are in the code. Then use the ● lines to fix places. | `voix/en/hint_codebreaker_2.mp3` |
| `hint_liar_1` | Listen to both voices; bar 1 glows for the left voice, bar 5 for the right voice. Their words are in the banner. | `voix/en/hint_liar_1.mp3` |
| `hint_liar_2` | Suppose the left voice lies and check if the right one still makes sense. If it breaks, the other one lies. | `voix/en/hint_liar_2.mp3` |
| `hint_nextinline_1` | Look at bars 1 to 4: how many lights each one has, and their colours. | `voix/en/hint_nextinline_1.mp3` |
| `hint_nextinline_2` | The number of lights and the colour each follow their own rule. Find each rule separately, then apply it once more for bar 5. | `voix/en/hint_nextinline_2.mp3` |
| `hint_jacklogic_1` | Read the rules in the banner: each one ties a cable colour to a jack. | `voix/en/hint_jacklogic_1.mp3` |
| `hint_jacklogic_2` | Place the cables the rules fix for sure first, then the ones with only one jack left. | `voix/en/hint_jacklogic_2.mp3` |
| `hint_wordlock_1` | Look at the 10 words in the banner and the bars after each try. | `voix/en/hint_wordlock_1.mp3` |
| `hint_wordlock_2` | After a try, cross out every word that would not give the same colours. Pick a next try that splits what is left. | `voix/en/hint_wordlock_2.mp3` |
| `hint_barflip_1` | Look at the wiring map on CYD 2: which bars each jack moves. | `voix/en/hint_barflip_1.mp3` |
| `hint_barflip_2` | Order does not matter. Each jack is touched 0, 1 or 2 times (3 is a full loop). Work out the count per jack. | `voix/en/hint_barflip_2.mp3` |
| `hint_safecracker_1` | Listen to which speaker clicks after you press a dial. | `voix/en/hint_safecracker_1.mp3` |
| `hint_safecracker_2` | Halve the range each time: jump to the middle of what is left, listen, and go left or right. | `voix/en/hint_safecracker_2.mp3` |
| `hint_simon_1` | Watch the eye colour before each sequence. | `voix/en/hint_simon_1.mp3` |
| `hint_simon_2` | Green eye: same order. Red eye: start from the last bar that flashed. | `voix/en/hint_simon_2.mp3` |
| `hint_gaze_1` | Watch the eye before the voices start. | `voix/en/hint_gaze_1.mp3` |
| `hint_gaze_2` | Only the voice on the side the eye looks at counts. Ignore the other one; press the joystick to hear them again. | `voix/en/hint_gaze_2.mp3` |
| `hint_clocklock_1` | Count the green lights on the bars, then watch the timer's last digit. | `voix/en/hint_clocklock_1.mp3` |
| `hint_clocklock_2` | Count lights, not bars. When the last digit of the timer equals your count, turn both keys within 1 second. | `voix/en/hint_clocklock_2.mp3` |
| `hint_lastcut_1` | Read the clues in the banner; each one rules cables out. | `voix/en/hint_lastcut_1.mp3` |
| `hint_lastcut_2` | Cross out every cable a clue names. Then wait for the last 2 lights of the bars before pulling. | `voix/en/hint_lastcut_2.mp3` |
| `hint_handshake_1` | Read the clues in the banner: they order the 5 moves. | `voix/en/hint_handshake_1.mp3` |
| `hint_handshake_2` | Write the 5 moves in a row and move them until every clue holds. Only one order works. | `voix/en/hint_handshake_2.mp3` |

**Count A:** 38

## B. Record these (templated hint 3)

Spoken when the player takes hint 3. The `{…}` slot is filled at run time (a digit, a colour, a jack number, etc.). Record the English sentence and leave a short gap for the slot, or leave these as TTS until we decide how to stitch them.

| id | text | file |
| --- | --- | --- |
| `hint_codebreaker_3` | The code starts with {d}. | `voix/en/hint_codebreaker_3.mp3` |
| `hint_liar_3` | The liar is the {s}. | `voix/en/hint_liar_3.mp3` |
| `hint_nextinline_3` | Bar 5 is {c}. | `voix/en/hint_nextinline_3.mp3` |
| `hint_jacklogic_3` | Jack 1 takes the {c} cable. | `voix/en/hint_jacklogic_3.mp3` |
| `hint_wordlock_3` | The word starts with {l}. | `voix/en/hint_wordlock_3.mp3` |
| `hint_barflip_3` | Touch jack {j} exactly {n} time(s). | `voix/en/hint_barflip_3.mp3` |
| `hint_safecracker_3` | Dial 1 opens at {n}. | `voix/en/hint_safecracker_3.mp3` |
| `hint_simon_3` | Round 1 starts with jack {j}. | `voix/en/hint_simon_3.mp3` |
| `hint_gaze_3` | The code starts with {d}. | `voix/en/hint_gaze_3.mp3` |
| `hint_clocklock_3` | There are {n} green lights. | `voix/en/hint_clocklock_3.mp3` |
| `hint_lastcut_3` | Pull the cable on jack {j}, during the last 2 lights. | `voix/en/hint_lastcut_3.mp3` |
| `hint_handshake_3` | The first move is: {a}. | `voix/en/hint_handshake_3.mp3` |

**Count B:** 12

## C. Optional (not spoken yet)

These strings exist, but `case.js` does not call `say()` on them today (ARM just starts the clock). Record only if you want them ready for later wiring.

| id | text | file |
| --- | --- | --- |
| `game_armVoice` | Arm the case when you are ready. | `voix/en/game_armVoice.mp3` |
| `game_depart` | Go. | `voix/en/game_depart.mp3` |

**Count C:** 2

## D. Skipped — Liar stereo lines (do not record)

Pascal dropped stereo-sound games (2 Dec 19:39). These are the L/R door statements (`views.js` `liar.intro`, `side: L/R`).

| source key | text |
| --- | --- |
| `liar.stmt.safe` | Door {d} is safe. |
| `liar.stmt.trap` | Door {d} is a trap. |
| `liar.stmt.otherLiesOrSafe` | Either the other voice is lying, or door {d} is safe. |
| `liar.stmt.otherLiesAndSafe` | The other voice is lying, and door {d} is safe. |
| `liar.stmt.otherLiesOrTrap` | Either the other voice is lying, or door {d} is a trap. |
| `liar.stmt.otherLiesAndTrap` | The other voice is lying, and door {d} is a trap. |

## E. Flag — other puzzles still in the order that use L/R voices

**Do not change the order** (Pascal: no other change). Flag only, for Chef / Pascal:

- **Two Voices, One Liar** is still trial 2. Its L/R statements are stereo. Should it be removed from the 12?
- **Trust the Gaze** (trial 9) still pans `gaze.claimL` / `gaze.claimR` and reads 4 digits per side. Not in this recording batch.
- **Last-Second Cut** (trial 11) still pans the clues (`lastcut.clue.*`) left/right. Not in this recording batch.

Safecracker’s left/right *clicks* are tones, not voice lines.

## Later, when the mp3s land (do not do this now)

1. Put files only under `voix/en/<id>.mp3`. Leave every `voix/<id>.mp3` French file untouched.
2. Add `voix/en/manifest.json` with each cue: `id`, `file` (`voix/en/<id>.mp3`), `text`, `mp3Ready: true`. Do not overwrite `voix/manifest.json`.
3. New helper `js/v08/voice-en.js`: `VOICE_VER` (bump when files change), `fileOf(id)` → `voix/en/<id>.mp3?v=VOICE_VER`, `mp3Ready`.
4. `say()` in `js/v08/core.js`: if the English cue is `mp3Ready`, play that file (center / both speakers); else keep `speechSynthesis` in `en-US`.
5. Map string keys to ids (`codebreaker.voice` → `codebreaker_voice`). Templated hint 3 may stay TTS until slots are stitched.
6. On publish (only with Pascal’s go): bump the game SW cache, precache `voix/en/manifest.json` and the new mp3s, test playback on 412×915 (ARM → one intro + one hint + end line).

**Totals for Voix:** A 38 fixed + B 12 templated = 50 requested. C 2 optional.

