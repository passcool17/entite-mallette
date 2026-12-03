# English placeholder voices — Entité v0.8 case

Date: 2026-12-02T20:13:34-0500 (America/Toronto).

These are **basic English placeholder** lines for the v0.8 case, recorded with The Curator (`gJ4a5qWqzRc6NDQT0dIz`), ElevenLabs model `eleven_v4`, on the **Free** plan (account pascal.coulombe@gmail.com). They stand in until the final French texts are recorded.

**ElevenLabs Free: non-commercial, attribution required.**

Filter: the frozen v0.1.5 Entité chain from `/workspace/apps/entite-mallette/voix/RECETTE-VOIX.md` (asetrate 0.94, atempo 1.064, afftfilt, aecho, highpass 80, lowpass 8000, loudnorm I=−16 / TP=−1.5, 100 ms delay + 100 ms pad). Output is mono, 44.1 kHz, 80 kbps MP3. No extra tempo or pitch step, no limiter or compressor. Loudness was not recorrected toward −18 LUFS beyond that recipe; APP’s reference `voix/depart.mp3` measures −18.0 LUFS.

Files live only in `voix/en/<id>.mp3`. The French files in `voix/<id>.mp3` were not modified. `voix/manifest.json` and app code were not edited (APP wires the English paths).

Scope: 15 core English placeholder lines (`game_outcomeWin`, `game_outcomeBoom`, 11 épreuve intros including the new `lastcut_voice` text, plus `gaze_claimL` and `gaze_claimR`). `liar_voice` was skipped (Pascal removed that épreuve). The first `lastcut_voice` take (old wording “My voices will tell you…”) stays in `work/obsolete/` and was not deleted. Hint lines, templated `gaze_digit*` / `lastcut_clue*`, and the two optional lines stay on the app’s built-in English speech for now, per Pascal (2 Dec 2026, option A).

Installed: **15 / 15**.
Chosen-take integrated loudness (installed only): **-17.6 to -16.5 LUFS** (APP target about −18).
Raw takes: both gen1 and gen2 were present for every installed line (`lastcut_voice` used `13-lastcut_voice_v2_gen*.mp3`; older `13-lastcut_voice_gen*` ignored).

## Lines

| id | text | chosen take | LUFS | TP | w/s (raw) | whisper | md5 | verdict |
|---|---|---|---|---|---|---|---|---|
| `game_outcomeWin` | Impossible. You disarmed me. | gen1 | -17.3 | -2.0 | 1.739 | 1.000 on filtered (medium): “Impossible! You disarmed me!” | `49ef71cd71bc67170c5a60762e1e1e73` | FAIL |
| `game_outcomeBoom` | Too slow. | gen2 | -17.0 | -1.7 | 2.198 | 1.000 on filtered (small): “Too slow.” | `917919981668476c2d837dc370f75b3a` | WARN |
| `codebreaker_voice` | Someone tried to open my lock three times. Read their attempts. Then type the code. Once. | gen2 | -17.3 | -1.7 | 2.148 | 1.000 on filtered (medium): “Someone tried to open my lock three times. Read their attempts, then type the code. Once.” | `0eaa3d12a742fe407e57d10e3ec24aba` | WARN |
| `nextinline_voice` | My bars follow a rule. Bar five is missing. Build it. | gen2 | -16.6 | -1.9 | 2.340 | 1.000 on filtered (medium): “My bars follow a rule. Bar 5 is missing. Build it.” | `619bb0a845385dbdf5caa2c5740115d7` | PASS |
| `jacklogic_voice` | Five cables. Five jacks. My rules. Obey all of them. | gen2 | -17.6 | -1.8 | 1.808 | 1.000 on filtered (small): “Five cables. Five jacks. My rules. Obey all of them.” | `369cc82654c8c3e38cd7bbe54dbe281e` | WARN |
| `wordlock_voice` | One of my ten words opens me. Three tries. Guess wisely: a word that cannot be right may tell you more. | gen2 | -17.5 | -1.9 | 2.384 | 1.000 on filtered (small): “One of my ten words opens me, three tries. Guess wisely, a word that cannot be right may tell you more.” | `5a4e4856b459899311d67655d6b5ca76` | WARN |
| `barflip_voice` | My bars are the wrong colours. Make them all green. Read my wiring first. | gen2 | -16.7 | -1.9 | 2.745 | 1.000 on filtered (small): “My bars are the wrong colors. Make them all green. Read my wiring first.” | `8b5ba85b7f7ed2bbdc15e8b24be9375e` | WARN |
| `safecracker_voice` | Three dials. Listen to my lock. It tells you which way. | gen1 | -17.2 | -1.8 | 2.600 | 1.000 on filtered (small): “Three dials listen to my lock. It tells you which way” | `a9f0bdc4073462e545bd40aac62e8b70` | WARN |
| `simon_voice` | Watch my lights. Then watch my eye. | gen2 | -16.8 | -1.9 | 2.160 | 1.000 on filtered (small): “Watch my lights, then watch my eye.” | `ebc1818c9ccf18e013b172edec30dbc5` | WARN |
| `gaze_voice` | Two of us will read you numbers. Trust the one I look at. | gen2 | -17.2 | -1.9 | 3.325 | 1.000 on filtered (small): “Two of us will read you numbers, trust the one I look at.” | `f524dbbc745bdaf891de6351f1c4a73f` | FAIL |
| `clocklock_voice` | My lock opens on one second only. Count my green lights. | gen1 | -16.7 | -1.8 | 2.663 | 1.000 on filtered (small): “My lock opens on one second only. Count my green lights.” | `7584de595ac0c3238a70446777ae0953` | WARN |
| `lastcut_voice` | One cable keeps me alive. These clues will tell you which ones it is not. | gen1 | -17.3 | -1.8 | 2.674 | 1.000 on filtered (small): “One cable keeps me alive, these clues will tell you which ones it is not.” | `b62cb0cf439e37b8b029e17c63483b05` | WARN |
| `handshake_voice` | Five moves to shut me down. In my order. | gen1 | -16.6 | -1.8 | 2.571 | 1.000 on filtered (small): “Five moves to shut me down in my order.” | `ebea41aaec61bd7f3f9ba11e5f5a98a6` | WARN |
| `gaze_claimL` | The left voice says: Trust me. | gen2 | -16.5 | -2.0 | 2.410 | 1.000 on filtered (medium): “The left voice says, Trust me.” | `588acb1b235c96ebe7923ac7549d82f1` | PASS |
| `gaze_claimR` | The right voice says: No. Trust me. | gen1 | -17.4 | -1.9 | 2.077 | 1.000 on filtered (small): “The right voice says, No. Trust me.” | `b7b8f27641c7cd02198350d455bdfb7b` | WARN |

## Weak / FAIL

- **FAIL** `game_outcomeWin` (gen1): raw rate 1.739 w/s far from intro 2.454
- **WARN** `game_outcomeBoom` (gen2): raw rate 2.198 w/s vs intro 2.454 (band 2.24-2.58)
- **WARN** `codebreaker_voice` (gen2): raw rate 2.148 w/s vs intro 2.454 (band 2.24-2.58); interior silence 0.62s > 0.6s
- **WARN** `jacklogic_voice` (gen2): raw rate 1.808 w/s vs intro 2.454 (band 2.24-2.58)
- **WARN** `wordlock_voice` (gen2): interior silence 0.73s > 0.6s
- **WARN** `barflip_voice` (gen2): raw rate 2.745 w/s vs intro 2.454 (band 2.24-2.58)
- **WARN** `safecracker_voice` (gen1): raw rate 2.600 w/s vs intro 2.454 (band 2.24-2.58)
- **WARN** `simon_voice` (gen2): raw rate 2.160 w/s vs intro 2.454 (band 2.24-2.58)
- **FAIL** `gaze_voice` (gen2): raw rate 3.325 w/s far from intro 2.454
- **WARN** `clocklock_voice` (gen1): raw rate 2.663 w/s vs intro 2.454 (band 2.24-2.58)
- **WARN** `lastcut_voice` (gen1): raw rate 2.674 w/s vs intro 2.454 (band 2.24-2.58); interior silence 0.77s > 0.6s
- **WARN** `handshake_voice` (gen1): interior silence 0.63s > 0.6s
- **WARN** `gaze_claimR` (gen1): raw rate 2.077 w/s vs intro 2.454 (band 2.24-2.58)

Work files, contract script and full measurements: `/workspace/apps/entite-mallette/voix/2026-12-02-v08-en/` (`process.py`, `MANIFEST.md`, `verification.json`). Re-run `process.py` if a take is replaced; existing `voix/en/<id>.mp3` is backed up to `.bak` before overwrite.

