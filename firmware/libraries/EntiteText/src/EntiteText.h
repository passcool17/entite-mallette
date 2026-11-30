// EntiteText.h — EVERY player-facing screen text of the Entité case (CYD 2 bottom screen), English first, then
// Québec French. Voice lines are NOT here: they are MP3 files (ids), their texts live in firmware/textes/voix-*.tsv.
// Language: French by default; build with -DENTITE_LANG_EN for English. Strings are UTF-8; the CYD font is cp437
// (Adafruit GFX classic font, cp437(true)), see toCp437(). Pure C++: checked on the PC by tools/test_puzzles.cpp
// (every text must convert without '?' and fit its box).
#pragma once
#include <stdint.h>
#include <string.h>

namespace etx {

enum Id : uint8_t {
  BTN_REPLAY, BTN_HINT, WAIT_HUB, TITLE_IDLE, ARM_TITLE, H_ARM, H_ARM_DOWN,
  H_MOT, H_TRAP, SIMON_WATCH, SIMON_GO, SIMON_ROUND, H_SIMON,
  PATCH_REST_TITLE, H_PATCH_REST, PATCH_TITLE, PATCH2_TITLE, H_PATCH, H_PATCH2,
  MAZE_TITLE, DARK_TITLE, FLASHES, SABOTAGE, H_MAZE, H_DARK,
  CODE_LOCKED, H_CODE, KEYS_TITLE, H_KEYS_TOGETHER, H_KEYS_ORDER, H_KEYS_RESET,
  H_CRYPTEX, RING_LINE, TX_TITLE, H_TX, WIN1, WIN2, BOOM, BENCH, CAL_TL, CAL_BR, TOUCH_CORNERS,
  N_IDS
};

// size = text size used on the CYD (classic font: 6*size px per char), w = box width px, lines = max lines after wrap
struct Box { uint8_t size; uint16_t w; uint8_t lines; };
static const Box BOX[N_IDS] = {
  {2, 150, 1}, {2, 150, 1}, {1, 312, 1}, {3, 312, 1}, {4, 312, 1}, {1, 312, 3}, {1, 312, 3},
  {1, 312, 3}, {1, 312, 3}, {2, 312, 1}, {2, 312, 1}, {2, 312, 1}, {1, 312, 3},
  {3, 312, 1}, {1, 312, 3}, {3, 312, 1}, {3, 312, 1}, {1, 312, 3}, {1, 312, 3},
  {2, 126, 1}, {2, 126, 1}, {1, 126, 1}, {1, 126, 1}, {1, 126, 9}, {1, 126, 9},
  {5, 312, 1}, {1, 312, 3}, {3, 312, 1}, {1, 312, 3}, {1, 312, 3}, {1, 312, 3},
  {1, 312, 3}, {1, 312, 1}, {3, 312, 1}, {1, 312, 3}, {4, 312, 1}, {4, 312, 1}, {5, 312, 1}, {4, 312, 1}, {1, 312, 1}, {1, 312, 1}, {2, 312, 1}};

// ---------------- English (source)
static const char *const EN[N_IDS] = {
  "REPLAY", "HINT", "waiting for the hub", "THE ENTITY", "ARM",
  "Lift the blue cover, then flip the ARM lever up.",
  "Put the ARM lever back down first.",
  "Spell a real word with the mixed letters (in blue). Knob E1 = first letter. Turn right = next letter. Then press any knob.",
  "Joystick left = trap A, right = trap B. Press the stick to open it.",
  "WATCH", "YOUR TURN", "ROUND %d/%d",
  "Push a plug into the jack under each bar that lit up, in the same order. Jack already full? Pull its plug out, push it back in.",
  "CABLES HOME", "Put every cable back in its own jack: black 1, blue 2, green 3, red 4, yellow 5. Then listen.",
  "PATCH BAY", "PATCH BAY 2",
  "Do what the voice said: which cable, which jack. Jacks are 1 to 5 from the left. REPLAY = hear it again.",
  "Do what the voice said. Bar 1 is a clock: when it runs out you lose 8 s. REPLAY = hear it again.",
  "LOCK", "DARK", "flashes: %d", "SABOTAGE",
  "Joystick: take the white square to the green circle. Lines are walls. Red walls = controls reversed.",
  "You only see around you. Press the stick: a 1 s flash shows all (-5 s). Red walls = controls reversed.",
  "LOCKED", "Type the 4-digit code on the keypad. * erases. A wrong code locks the keypad for 3 s.",
  "KEYS I + II",
  "Keys in both locks. When ALL the bars turn GREEN, turn both keys together (less than 1 s apart). Ignore my voice.",
  "Keys in both locks. When ALL the bars turn GREEN, turn the keys one after the other, in the right order.",
  "Turn both keys back upright.",
  "Set the word I spelled on knobs E1 to E5, then press any knob. REPLAY = hear it again.",
  "ring: ABCDEFGHIJ LMNOP RSTUV (no K, Q, W-Z)",
  "TRANSMIT", "Lift the red cover, then flip the TX lever up.",
  "SIGNAL", "SENT", "FAILED", "BENCH",
  "TOUCH THE CROSS, TOP LEFT", "TOUCH THE CROSS, BOTTOM RIGHT", "TOUCH THE 4 CORNERS"};

// ---------------- Français (Québec) — traduit de l'anglais ci-dessus. Jeu Simon (étape 3) : textes SANS accent
// (Pascal 30 nov. 17:52 ; test PC : SIMON_WATCH, SIMON_GO, SIMON_ROUND, H_SIMON en ASCII pur). Les autres écrans gardent les accents.
static const char *const FR[N_IDS] = {
  "RÉÉCOUTER", "INDICE", "en attente du hub", "L'ENTITÉ", "ARMER",
  "Lève le capot bleu, puis bascule le levier ARM vers le haut.",
  "Remets d'abord le levier ARM en bas.",
  "Forme un vrai mot avec les lettres mêlées (en bleu). Molette E1 = 1re lettre. Vers la droite = lettre suivante. Puis appuie sur une molette.",
  "Joystick à gauche = trappe A, à droite = trappe B. Appuie sur le joystick pour l'ouvrir.",
  "REGARDE", "TON TOUR", "TOUR %d/%d",   // Simon : AUCUN accent (Pascal 30 nov. 17:52)
  "Enfonce une fiche dans la prise sous chaque barrette qui s'allume, dans cet ordre. Prise pleine? Retire la fiche et rebranche-la.",
  "CÂBLES AU REPOS", "Remets chaque câble dans sa prise : noir 1, bleu 2, vert 3, rouge 4, jaune 5. Puis écoute.",
  "BAIE BANANE", "BAIE BANANE 2",
  "Fais ce que la voix a dit : quel câble, quelle prise. Prises 1 à 5 depuis la gauche. RÉÉCOUTER = l'entendre encore.",
  "Fais ce que la voix a dit. La barrette 1 est un chrono : à zéro, tu perds 8 s. RÉÉCOUTER = l'entendre encore.",
  "VERROU", "NOIR", "éclairs : %d", "SABOTAGE",
  "Joystick : amène le carré blanc au cercle vert. Les traits sont des murs. Murs rouges = commandes inversées.",
  "Tu vois seulement autour de toi. Appuie sur le joystick : un éclair de 1 s montre tout (-5 s). Murs rouges = commandes inversées.",
  "BLOQUÉ", "Tape le code à 4 chiffres au clavier. * efface. Un mauvais code bloque le clavier 3 s.",
  "CLÉS I + II",
  "Une clé dans chaque serrure. Quand TOUTES les barrettes passent au VERT, tourne les deux clés ensemble (moins d'une seconde). Ignore ma voix.",
  "Une clé dans chaque serrure. Quand TOUTES les barrettes passent au VERT, tourne les clés une après l'autre, dans le bon ordre.",
  "Remets les deux clés droites.",
  "Mets le mot épelé sur les molettes E1 à E5, puis appuie sur une molette. RÉÉCOUTER = l'entendre encore.",
  "anneau : ABCDEFGHIJ LMNOP RSTUV (sans K, Q, W-Z)",
  "TRANSMETTRE", "Lève le capot rouge, puis bascule le levier TX vers le haut.",
  "SIGNAL", "TRANSMIS", "ÉCHEC", "BANC",
  "TOUCHE LA CROIX EN HAUT À GAUCHE", "TOUCHE LA CROIX EN BAS À DROITE", "TOUCHE LES 4 COINS"};

#ifdef ENTITE_LANG_EN
static const char *const *const LANG = EN;
#else
static const char *const *const LANG = FR;
#endif
static inline const char *tx(Id id) { return LANG[id]; }

// UTF-8 -> cp437 (classic GFX font). Capitals with accents missing in cp437 (À Â È Ê Î Ô Ù Û) fall back to the plain
// letter, as is usual on Québec signs. Unknown characters become '?' (the PC test fails on any '?').
static inline size_t toCp437(const char *in, char *out, size_t cap) {
  size_t n = 0; const unsigned char *p = (const unsigned char *)in;
  while (*p && n + 1 < cap) {
    uint32_t cp; int len;
    if (*p < 0x80) { cp = *p; len = 1; } else if ((*p & 0xE0) == 0xC0) { cp = ((p[0] & 0x1F) << 6) | (p[1] & 0x3F); len = 2; }
    else if ((*p & 0xF0) == 0xE0) { cp = ((p[0] & 0x0F) << 12) | ((p[1] & 0x3F) << 6) | (p[2] & 0x3F); len = 3; } else { cp = '?'; len = 1; }
    char c;
    switch (cp) {
      case 0xE9: c = (char)0x82; break; case 0xE8: c = (char)0x8A; break; case 0xEA: c = (char)0x88; break; case 0xEB: c = (char)0x89; break;
      case 0xE0: c = (char)0x85; break; case 0xE2: c = (char)0x83; break; case 0xE7: c = (char)0x87; break; case 0xEE: c = (char)0x8C; break;
      case 0xEF: c = (char)0x8B; break; case 0xF4: c = (char)0x93; break; case 0xF9: c = (char)0x97; break; case 0xFB: c = (char)0x96; break;
      case 0xFC: c = (char)0x81; break; case 0xC9: c = (char)0x90; break; case 0xC7: c = (char)0x80; break; case 0xB0: c = (char)0xF8; break;
      case 0xAB: c = (char)0xAE; break; case 0xBB: c = (char)0xAF; break; case 0x2019: c = '\''; break; case 0xA0: c = ' '; break;
      case 0xC0: case 0xC2: c = 'A'; break; case 0xC8: case 0xCA: case 0xCB: c = 'E'; break; case 0xCE: case 0xCF: c = 'I'; break;
      case 0xD4: c = 'O'; break; case 0xD9: case 0xDB: c = 'U'; break;
      default: c = cp < 0x80 ? (char)cp : '?';
    }
    out[n++] = c; for (int k = 0; k < len && *p; k++) p++;
  }
  out[n] = 0; return n;
}
// word wrap (cp437 text, 1 byte per glyph) into lines of at most maxChars; returns line count; starts[i]/lens[i]
static inline int wrapLines(const char *s, int maxChars, int starts[], int lens[], int maxOut) {
  int n = 0, i = 0, L = (int)strlen(s);
  while (i < L && n < maxOut) {
    while (i < L && s[i] == ' ') i++;
    if (i >= L) break;
    int end = i + maxChars; if (end >= L) { starts[n] = i; lens[n] = L - i; n++; i = L; break; }
    int cut = end; while (cut > i && s[cut] != ' ') cut--;
    if (cut == i) cut = end;   // a single word longer than the line: hard cut
    starts[n] = i; lens[n] = cut - i; n++; i = cut;
  }
  if (i < L && n == maxOut) { int rest = 0; for (int k = i; k < L; k++) rest |= s[k] != ' '; if (rest) return maxOut + 1; }   // overflow
  return n;
}

}  // namespace etx
