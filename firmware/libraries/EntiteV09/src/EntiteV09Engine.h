// EntiteV09Engine.h — C++ port of APP's v0.9.2 engine (passcool17/entite-mallette, branch v09-case, js/v09/engine.js 74b15e2; engine logic unchanged since 675fea7).
// APP's JS engine is the REFERENCE. Same structure: events -> send(), time -> tick(now), effects -> drain(), view(now).
// Same PRNG (mulberry32 + per-game salt), same draw order, same rules / timings / hit boxes / voices / gestures.
// Checked by tools/test_parity_v09.sh against the pushed JS, no forced overrides. Pure C++ (host-testable).
#pragma once
#include <stdint.h>
#include <string.h>
#include <stdio.h>
#include <math.h>

namespace v09e {

static const char *ALPHA = "ABCDEFGHIJLMNOPRSTUV";
enum Colour : uint8_t { K_OFF = 0, K_WHITE, K_VIOLET, K_BLUE, K_GREEN, K_RED, K_YELLOW, K_CYAN, K_TEAL };
static const char *COLOUR_NAME[9] = {"off", "white", "violet", "blue", "green", "red", "yellow", "cyan", "teal"};
static const uint8_t BAR_OF_LINE[5] = {K_VIOLET, K_BLUE, K_GREEN, K_RED, K_YELLOW};   // port B1..B5 (B1 black cable -> violet bar)
static const uint8_t FRAG_COLOUR[4] = {K_VIOLET, K_BLUE, K_GREEN, K_RED};
static const uint32_t COLOUR_RGB[9] = {0, 0xFFFFFF, 0xB44AFF, 0x2B7CFF, 0x22C55E, 0xE53935, 0xF5C518, 0x22D3EE, 0x14C9A8};

// ---- constants (engine.js C)
struct Consts {
  int CLOCK_S = 720;   // 12:00, narration included (Pascal 3:45 PM)
  int TX_TRAP_S = 8, CALL_TRAP_S = 8, CALL_WAIT_MS = 8000, MISS_S = 5, MAP_S = 5, MAP_MS = 1000, MAP_MAX = 2, HINT3_MAP_MS = 2000;
  int HINT_COST[3] = {0, 15, 30};
  int TAUNT_GAP_MS = 20000, FRAG_MS = 4000, VOICE_SAFETY_MS = 20000;
  int J8_REARM_MS = 150;   // ignore key edges this long after a J8 hit or miss (latching keys do not spring back)
  int HINT_RECT[4] = {256, 0, 64, 64};
  int PUPIL1_X = 160, PUPIL1_Y = 120, PUPIL1_R = 50, PUPIL2_X = 160, PUPIL2_Y = 132, PUPIL2_R = 40;
  int LETTER_MS = 2200, LETTER_GAP_MS = 400, J1_FEEDBACK_MS = 2000;
  int PING_GAP_MS = 900, PING_LEAD_MS = 700, PING_LIT_MS = 500, PRESS_LIT_MS = 300, J3_ROUND_GAP_MS = 1200;
  int MAZE_MIN_PATH = 14;
  int BEAT_ON_MS = 400, BEAT_OFF_MS = 350, BEAT_BAR_GAP_MS = 1200, BEAT_CYCLE_GAP_MS = 2200, KEYPAD_LOCK_MS = 3000;
  int J7_PING_GAP_MS = 1000;
  int STROKE_MIN_V = 140, STROKE_MIN_H = 180; double STROKE_SLANT = 0.35;
  int CROSS_PERIODS_MS[3] = {4000, 3200, 2500}; int CROSS_WINDOW_MS = 300, KEYS_SYNC_MS = 1000; double HINT3_SLOW = 1.5;
  int BAR_DIE_MS = 6000, WIN_TEAL_MS = 3000;
  bool J8_MISS_SHAKE = false;  // if true, a J8 miss emits hatch act=wiggle (around OPEN only)
};
static inline void j9Rect(int i, int r[4]) { r[0] = 2 + i * 64; r[1] = 70; r[2] = 60; r[3] = 100; }

// ---- PRNG (js/v08/rng.js)
struct Rng {
  uint32_t a;
  Rng(uint32_t seed, uint32_t salt) : a(seed ^ salt) {}
  double r() { a = a + 0x6d2b79f5u; uint32_t t = (a ^ (a >> 15)) * (1u | a); t = (t + ((t ^ (t >> 7)) * (61u | t))) ^ t; return (double)(t ^ (t >> 14)) / 4294967296.0; }
  int i(int n) { return (int)floor(r() * n); }
  template <class T> void shuffle(T *v, int n) { for (int k = n - 1; k > 0; k--) { int j = i(k + 1); T x = v[k]; v[k] = v[j]; v[j] = x; } }
};

// ---- maze (dirs order: up, right, down, left ; bit = passage open)
static const int DDX[4] = {0, 1, 0, -1}, DDY[4] = {-1, 0, 1, 0}, DBIT[4] = {1, 2, 4, 8}, DOPP[4] = {4, 8, 1, 2};
static const char *DIR_NAME[4] = {"up", "right", "down", "left"};
struct Maze { int w = 7, h = 7; uint8_t cells[49]; int start = 42, exit = -1; };
static inline void mazeDist(const Maze &m, int from, int *d) {
  for (int i = 0; i < 49; i++) d[i] = -1; int q[49], h = 0, t = 0; q[t++] = from; d[from] = 0;
  while (h < t) { int c = q[h++], x = c % m.w, y = c / m.w; for (int k = 0; k < 4; k++) if (m.cells[c] & DBIT[k]) { int n = (y + DDY[k]) * m.w + x + DDX[k]; if (d[n] < 0) { d[n] = d[c] + 1; q[t++] = n; } } }
}
static inline int mazeMove(const Maze &m, int c, int dir) { return (m.cells[c] & DBIT[dir]) ? c + DDY[dir] * m.w + DDX[dir] : -1; }
static inline bool genMaze(Rng &g, Maze &m, int minPath) {
  const int W = 7, H = 7; bool seen[49] = {}; memset(m.cells, 0, 49);
  int start = (H - 1) * W, stack[49], sp = 0; stack[sp++] = start; seen[start] = true;
  while (sp) {
    int c = stack[sp - 1], x = c % W, y = c / W, opts[4], no = 0;
    for (int k = 0; k < 4; k++) { int nx = x + DDX[k], ny = y + DDY[k]; if (nx >= 0 && ny >= 0 && nx < W && ny < H && !seen[ny * W + nx]) opts[no++] = k; }
    if (!no) { sp--; continue; }
    int k = opts[g.i(no)], n = (y + DDY[k]) * W + x + DDX[k];
    m.cells[c] |= DBIT[k]; m.cells[n] |= DOPP[k]; seen[n] = true; stack[sp++] = n;
  }
  m.start = start; int d[49]; mazeDist(m, start, d); int far = 0; for (int c = 0; c < 49; c++) if (d[c] > d[far]) far = c;
  m.exit = far; return d[far] >= minPath;
}

// ---- puzzles (engine.js generate)
struct Puzzles {
  uint32_t seed = 0; int tries = 0;
  int j1order[5]; int j2counts[5]; int j3rounds[2][4]; Maze j4;
  int j5missing, j5bars[5], j5counts[5];
  int j7order[5]; int frags[5];   // frags[4] = the fake (j9.fake)
  int j9barCols[4], j9screen[5], j9dieOrder[4];
  const char *j1word = "OCEAN", *j6word = "ROGUE", *j10word = "EUGOR"; int j6targets[3] = {0, 2, 3};
};
template <class T> static inline bool sameId(const T *a, int n) { for (int i = 0; i < n; i++) if (a[i] != i) return false; return true; }
static inline void j5CodeOf(const Puzzles &P, char out[5]) { int k = 0; for (int c = 0; c < 5; c++) if (c != P.j5missing) out[k++] = '0' + P.j5counts[c]; out[4] = 0; }
static inline void j9CodeOf(const Puzzles &P, char out[5]) { for (int i = 0; i < 4; i++) out[i] = '0' + P.frags[P.j9barCols[i]]; out[4] = 0; }
static inline bool j2Correct(const Puzzles &P, int jack, int port) { return port == P.j2counts[jack] - 1; }

// returns false if a game could not be built in 500 tries (JS throws)
static inline bool generate(uint32_t seed, Puzzles &P, int minPath = 14) {
  P = Puzzles(); P.seed = seed; int tries = 0; bool ok;
#define REROLL(salt, ...) { Rng g(seed, salt); ok = false; for (int k = 0; k < 500 && !ok; k++) { __VA_ARGS__; if (ok && k + 1 > tries) tries = k + 1; } if (!ok) return false; }
  REROLL(0x9101, { int o[5] = {0, 1, 2, 3, 4}; g.shuffle(o, 5); if (!sameId(o, 5)) { memcpy(P.j1order, o, sizeof o); ok = true; } });
  REROLL(0x9102, { int c[5] = {1, 2, 3, 4, 5}; g.shuffle(c, 5); bool idn = true; for (int i = 0; i < 5; i++) idn &= c[i] == i + 1; if (!idn) { memcpy(P.j2counts, c, sizeof c); ok = true; } });
  REROLL(0x9103, { int a[5] = {0, 1, 2, 3, 4}, b[5] = {0, 1, 2, 3, 4}; g.shuffle(a, 5); g.shuffle(b, 5); if (memcmp(a, b, 4 * sizeof(int))) { memcpy(P.j3rounds[0], a, 4 * sizeof(int)); memcpy(P.j3rounds[1], b, 4 * sizeof(int)); ok = true; } });
  REROLL(0x9104, { ok = genMaze(g, P.j4, minPath); });
  REROLL(0x9105, {
    int missing = g.i(5), unused = g.i(5), lines[4], nl = 0; for (int c = 0; c < 5; c++) if (c != missing) lines[nl++] = c; g.shuffle(lines, 4);
    int bars[5], k = 0; for (int b = 0; b < 5; b++) bars[b] = b == unused ? -1 : lines[k++];
    int counts[5]; for (int c = 0; c < 5; c++) counts[c] = c == missing ? 0 : 1 + g.i(9);
    char byBar[5], code[5]; int nb = 0; for (int b = 0; b < 5; b++) if (bars[b] >= 0) byBar[nb++] = '0' + counts[bars[b]]; byBar[4] = 0;
    int kk = 0; for (int c = 0; c < 5; c++) if (c != missing) code[kk++] = '0' + counts[c]; code[4] = 0;
    if (strcmp(byBar, code)) { P.j5missing = missing; memcpy(P.j5bars, bars, sizeof bars); memcpy(P.j5counts, counts, sizeof counts); ok = true; }
  });
  REROLL(0x9109, { int d[10] = {0, 1, 2, 3, 4, 5, 6, 7, 8, 9}; g.shuffle(d, 10); memcpy(P.frags, d, 5 * sizeof(int)); ok = true; });
  REROLL(0x910a, { int bc[4] = {0, 1, 2, 3}, sc[5] = {0, 1, 2, 3, 4}, dord[4] = {0, 1, 2, 3}; g.shuffle(bc, 4); g.shuffle(sc, 5); g.shuffle(dord, 4);
    if (!sameId(bc, 4)) { memcpy(P.j9barCols, bc, sizeof bc); memcpy(P.j9screen, sc, sizeof sc); memcpy(P.j9dieOrder, dord, sizeof dord); ok = true; } });
  REROLL(0x9107, { int o[5] = {0, 1, 2, 3, 4}; g.shuffle(o, 5); if (!sameId(o, 5)) { memcpy(P.j7order, o, sizeof o); ok = true; } });
#undef REROLL
  P.tries = tries; return true;
}

// ---- effects (drain)
enum FxT : uint8_t { FX_SAY, FX_TONE, FX_VIBE, FX_PENALTY, FX_STOPVOICE, FX_NOTE, FX_BLINK, FX_HATCH, FX_PULSE, FX_KEYSBACK };
struct Fx {
  FxT t; char s[16] = "";     // say id / tone kind / hatch act
  int n = 0;                  // vibe ms, penalty s, note n, blink scr
  char h = 0;                 // hatch 'A' / 'B'
  int nv = -1; char vk[2] = {0, 0}; char vv[2][4] = {"", ""};   // say vars: -1 = null ; keys sorted
  // canonical text (same as tools/parity_v09/driver.mjs fmtFx)
  void fmt(char *o, int cap) const {
    switch (t) {
      case FX_SAY: {
        char v[40] = "null"; if (nv >= 0) { int p = snprintf(v, sizeof v, "{"); for (int i = 0; i < nv; i++) p += snprintf(v + p, sizeof v - p, "%s%c:%s", i ? "," : "", vk[i], vv[i]); snprintf(v + p, sizeof v - p, "}"); }
        char path[40]; int q = snprintf(path, sizeof path, "/v/%s", s);
        if (nv > 0) for (int i = 0; i < nv; i++) q += snprintf(path + q, sizeof path - q, "-%s", vv[i]);
        snprintf(path + q, sizeof path - q, ".mp3");
        snprintf(o, cap, "say id=%s vars=%s file=%s", s, v, path); break; }
      case FX_TONE: snprintf(o, cap, "tone k=%s", s); break;
      case FX_VIBE: snprintf(o, cap, "vibe ms=%d", n); break;
      case FX_PENALTY: snprintf(o, cap, "penalty s=%d", n); break;
      case FX_STOPVOICE: snprintf(o, cap, "stopVoice"); break;
      case FX_NOTE: snprintf(o, cap, "note n=%d", n); break;
      case FX_BLINK: snprintf(o, cap, "blink scr=%d", n); break;
      case FX_HATCH: snprintf(o, cap, "hatch act=%s h=%c", s, h); break;
      case FX_PULSE: snprintf(o, cap, "pulse"); break;
      case FX_KEYSBACK: snprintf(o, cap, "keysBack"); break;
    }
  }
};

// ---- view
enum Cyd1Mode : uint8_t { M1_EYE = 0, M1_OFF, M1_LETTER, M1_SONAR, M1_EQ, M1_CROSS };
enum Mood : uint8_t { MOOD_IDLE = 0, MOOD_WATCHING, MOOD_ANGRY, MOOD_DEFUSED, MOOD_BOOM };
static const char *MOOD_NAME[5] = {"idle", "watching", "angry", "defused", "boom"};
static const char *CYD1_NAME[6] = {"eye", "off", "letter", "sonar", "eq", "cross"};
enum Cyd2Mode : uint8_t { M2_BLANK = 0, M2_EYE2, M2_START, M2_END, M2_CAL, M2_FRAG, M2_LETTERS, M2_RINGS, M2_DOTS, M2_MAZE, M2_MAP, M2_BOXES, M2_TRACE, M2_DIGITS };
static const char *CYD2_NAME[14] = {"blank", "eye2", "start", "end", "cal", "frag", "letters", "rings", "dots", "maze", "map", "boxes", "trace", "digits"};
struct Bar { uint8_t n = 0, c = K_OFF; bool blink = false; };
struct Digit { int8_t d; uint8_t c; bool fake, red, gone; uint8_t shatter100; };
struct View {
  Bar bars[5];
  char tm[6]; bool tmBlink, tmColon;
  // cyd1
  uint8_t m1 = M1_EYE, mood = MOOD_IDLE; int lookX100 = 0, lookY100 = 0; char ch = 0; bool twin = false, tremble = false, beat = false; long blinkAt = 0;
  uint16_t sweep = 0; uint8_t nBlips = 0; uint16_t blipA[8]; uint8_t blipAge100[8];
  uint8_t eqLvl[5], eqTarget[5], eqOk; int noise1000 = 0; float crossAngle = 0; bool aligned = false;
  // cyd2
  uint8_t m2 = M2_BLANK; bool hint = false; char letters[6] = "";
  bool calDone = false; int8_t fragDigit = -1; uint8_t fragColour = 0;
  uint8_t fill[5] = {0, 0, 0, 0, 0};          // rings: colour or K_OFF (null)
  uint8_t dotsN = 0, dotsFilled = 0, dotsRound = 0;
  int pos = 0, exitCell = 0;                   // maze / map (cells from the puzzle)
  char entry[5] = ""; bool locked = false; uint8_t entryLen = 0;
  Digit digits[5]; bool digitsCode = false;
  bool pupil = false, holding = false, sealWait = false;
  bool gotV = false, gotH = false;
  char endTime[8] = ""; uint8_t bulbs = 0; bool won = false;
  bool needMove = false;   // J8 trace / J10 hold: APP's sim may stream MOVE; the firmware uses gestures
  // hatches / lights
  bool hatchAOpen = false, hatchBOpen = false, shakeA = false, shakeB = false, wiggleA = false, wiggleB = false; bool lightsOn = false, lightArm = false, lightTx = false;
};

enum Phase : uint8_t { PH_IDLE = 0, PH_PLAY, PH_WON, PH_LOST };
enum GameId : int8_t { G_NONE = -1, G_J1 = 0, G_J2, G_J3, G_J4, G_J5, G_J6, G_J7, G_CALL, G_J8, G_J9, G_J10, G_CAL = 20 };   // = ORDER index
enum Stage : uint8_t { ST_NONE = 0, ST_INTRO, ST_PLAY, ST_AFTER, ST_END };
static const char *GAME_NAME[11] = {"j1", "j2", "j3", "j4", "j5", "j6", "j7", "call", "j8", "j9", "j10"};
static inline const char *gameName(int g) { return g == G_CAL ? "cal" : g < 0 ? "null" : GAME_NAME[g]; }
static const char *PHASE_NAME[4] = {"idle", "play", "won", "lost"};
static const char *STAGE_NAME[5] = {"null", "intro", "play", "after", "end"};

struct GState {   // S.g (one struct for every game; reset at enter)
  bool calDone = false;
  long t0 = 0, fbUntil = 0; bool fb[5] = {}; bool hasFb = false;                     // j1 / j5 t0
  int last = 2; long redUntilJ[5] = {};                                               // j2
  int round = 0, sub = 0, pos = 0, pinged = 0; long demoT0 = 0; bool lights = true; long lit[5] = {};   // j3 (sub 0 demo, 1 input)
  long blipAt[8] = {}; int blipA[8] = {}; int nBlip = 0;
  int maps = 0; long mapUntil = 0;                                                    // j4 (pos shared)
  char entry[5] = ""; int entryN = 0; long lockUntil = 0; long lastBeat = -1;          // j5 / j9
  bool cut[5] = {}; uint8_t replug = 0; long pingT0 = 0; long redUntil = 0; int red = -1;   // j7 (sub: 0 restore, 1 pings, 2 input)
  long until = 0;                                                                     // call
  bool gotV = false, gotH = false; int turn = 0; double slow = 1; bool armed = true; long first = -1; int edgeK = -1; long rearmAt = 0; long phase0 = 0; long period = 0;   // j8 (sub 0 trace, 1 turns)
  int redIdx = -1; long redUntil9 = 0, shatterAt = 0, dieT0 = 0;                      // j9 (sub 0 mask, 1 code)
  int step = 0; bool holding = false, sealWait = false, lifted = false;               // j10
};

class Engine {
 public:
  Consts C; Puzzles P;
  // state
  uint8_t phase = PH_IDLE; int8_t game = G_NONE; uint8_t stage = ST_NONE; int stepIdx = -1; GState g; long stageT = 0;
  long armAt = 0; int penalty = 0, hintsUsed = 0; int hintLv[11] = {}; long endElapsed = 0, endAt = 0;
  int enc[5] = {0, 0, 0, 0, 0}; int jacks[5] = {-1, -1, -1, -1, -1}; bool keys[2] = {false, false}, tx = false, arm = false, crystal = false;
  bool hatchA = false, hatchB = false; long shakeUntilA = 0, shakeUntilB = 0, wiggleUntilA = 0, wiggleUntilB = 0; bool eye2 = false, briefed = false;
  char voiceQ[16][20] = {}; int nVoice = 0; int voicePending = 0; long lastSayAt = 0, tauntAt = -1000000000L; int tauntN = 0; long angryUntil = 0, blink1At = -1000000000L;
  bool armCued = false;
  bool touchOn = false, touchHint = false; int tx0 = 0, ty0 = 0, tpts = 0;
  int fragShow = -1; int8_t startAt = G_NONE;
  bool flagCrystal = false, flagLights = false, flagVibe = false; bool ok = true;
  // effects
  static const int FXQ = 64; Fx fx[FXQ]; int nfx = 0;

  bool begin(uint32_t seed, int8_t start = G_NONE) { ok = generate(seed, P, C.MAZE_MIN_PATH); startAt = start; return ok; }
  int drain(Fx *out, int cap) { int n = nfx < cap ? nfx : cap; memcpy(out, fx, n * sizeof(Fx)); memmove(fx, fx + n, (nfx - n) * sizeof(Fx)); nfx -= n; return n; }
  long timeLeftMs(long now) const { return armAt ? armAt + C.CLOCK_S * 1000L - penalty * 1000L - now : C.CLOCK_S * 1000L; }
  bool inPlay() const { return phase == PH_PLAY && stage == ST_PLAY; }
  static bool isGame(int gm) { return gm >= G_J1 && gm <= G_J10 && gm != G_CALL; }

  // ---------------- events (engine.js send)
  void evVoiceDone(long now = 0, const char *id = nullptr) {
    pre(now);
    if (!id || !id[0]) { clearVoice(); return; }   // hub: no id = the play queue is empty
    int i = -1; for (int k = nVoice - 1; k >= 0; k--) if (!strcmp(voiceQ[k], id)) { i = k; break; }
    if (i >= 0) { for (int k = i; k < nVoice - 1; k++) memcpy(voiceQ[k], voiceQ[k + 1], 20); nVoice--; }
    else if (nVoice) { for (int k = 0; k < nVoice - 1; k++) memcpy(voiceQ[k], voiceQ[k + 1], 20); nVoice--; }
    voicePending = nVoice;
  }
  void evStart(long now) { pre(now); if (phase == PH_IDLE && !briefed) { briefed = true; say("brief", now); } }
  void evCrystal(bool on, long now) { pre(now); crystal = on; if (game == G_J10 && inPlay()) j10crystal(on, now); }
  void evArmOn(long now) {
    pre(now); if (phase != PH_IDLE) return;
    clearVoice(); emit(FX_STOPVOICE);
    beginClock(now); game = G_CAL; stage = ST_PLAY; stepIdx = -1; say("arm", now); say("calib", now); vibe(300);
  }
  void evTxOn(long now) {
    pre(now); if (tx) return; tx = true;
    if (phase != PH_PLAY) return;
    if (game == G_CALL && stage == ST_PLAY) { callTx(now); return; }
    if (game == G_J10 && inPlay() && j10tx(now)) return;
    txTrap(now);
  }
  void evTxOff(long now) { pre(now); tx = false; }
  void evEncTurn(int i, int d, long now) { pre(now); enc[i] = (enc[i] + (d > 0 ? 1 : 19)) % 20; if (inPlay() && game == G_J6) j6turned(now); }
  void evEncSet(int i, int v, long now) { pre(now); enc[i] = ((v % 20) + 20) % 20; if (inPlay() && game == G_J6) j6turned(now); }
  void evEncPress(int i, long now) {
    pre(now);
    if (phase == PH_PLAY && game == G_CAL && i == 4) { for (int k = 0; k < 5; k++) enc[k] = 0; tone("ok"); g = GState(); g.calDone = true; return; }
    if (!inPlay()) return;
    if (game == G_J1) j1press(i, now); else if (game == G_J3) j3press(i, now); else if (game == G_J7) emitN(FX_NOTE, i); else if (game == G_J10) j10press(i, now);
  }
  void evJackIn(int jack, int port, long now) { pre(now); jacks[jack] = port; if (!inPlay()) return; if (game == G_J2) j2jackIn(jack, port, now); else if (game == G_J7) j7jackIn(jack, port, now); }
  void evJackOut(int jack, long now) { pre(now); jacks[jack] = -1; if (!inPlay()) return; if (game == G_J2) g.last = jack; else if (game == G_J7) j7jackOut(jack, now); }
  void evKey(int k, bool on, long now) { pre(now); if (keys[k] == on) return; keys[k] = on; if (inPlay() && game == G_J8) j8key(k, on, now); }
  void evKeypad(char key, long now) { pre(now); if (!inPlay()) return; if (game == G_J5) j5key(key, now); else if (game == G_J9) j9key(key, now); }
  void evJoyDir(int dir, long now) { pre(now); if (inPlay() && game == G_J4) j4dir(dir, now); }
  void evJoyPress(long now) { pre(now); if (!inPlay()) return; if (game == G_J4) j4joy(now); else if (game == G_J7) j7joy(now); }
  void evTouch1Tap(int x, int y, long now) {
    pre(now);
    if (phase != PH_PLAY || hypot(x - C.PUPIL1_X, y - C.PUPIL1_Y) > C.PUPIL1_R) return;
    { View v; view(now, v); if (v.m1 != M1_EYE) return; }
    if (now - tauntAt < C.TAUNT_GAP_MS || voicePending > 0) return;
    tauntAt = now; blink1At = now; emitN(FX_BLINK, 1); static const char *TAUNT[3] = {"eyeTap", "taunt2", "taunt3"}; say(TAUNT[tauntN++ % 3], now);
  }
  void evTouch2Down(int x, int y, long now) {
    pre(now);
    if (phase == PH_IDLE) { if (!briefed) { briefed = true; say("brief", now); } return; }
    touchOn = true; tx0 = x; ty0 = y; tpts = 1; touchHint = inRect(x, y, C.HINT_RECT);
    if (touchHint) return;
    if (inPlay()) down(x, y, now);
  }
  void evTouch2Move(int, int, long now) { pre(now); if (touchOn) tpts++; }
  void evTouch2Up(int x, int y, long now) {
    pre(now); if (!touchOn) return; touchOn = false; tpts++;
    if (touchHint && hypot(x - tx0, y - ty0) < 16 && inRect(x, y, C.HINT_RECT)) { if (inPlay() && isGame(game)) hint(now); return; }
    if (inPlay()) { up(now); if (tpts > 1) stroke(tx0, ty0, x, y, now); }
  }
  // ---------------- gestures (APP 0.9.1: TAP / HINT / HOLD_START / HOLD_END / STROKE). Hit tests stay here.
  void evHint(long now) { pre(now); if (inPlay() && isGame(game)) hint(now); }
  void evStroke(int x0, int y0, int x1, int y1, long now) { pre(now); if (inPlay()) stroke(x0, y0, x1, y1, now); }
  void evHoldStart(int x, int y, long now) { pre(now); if (inPlay()) down(x, y, now); }
  void evHoldEnd(long now) { pre(now); if (inPlay()) up(now); }
  void evTap(int scr, int x, int y, long now) {
    pre(now);
    if (scr == 1) { evTouch1Tap(x, y, now); return; }
    if (phase == PH_IDLE) { if (!briefed) { briefed = true; say("brief", now); } return; }
    if (inRect(x, y, C.HINT_RECT)) { if (inPlay() && isGame(game)) hint(now); return; }
    if (inPlay()) down(x, y, now);
  }
  void gestureTap(int x, int y, long now) { evTap(2, x, y, now); }
  void gestureHold(int x, int y, bool on, long now) { if (on) evHoldStart(x, y, now); else evHoldEnd(now); }
  void gestureStroke(int x0, int y0, int x1, int y1, long now) { evStroke(x0, y0, x1, y1, now); }

  // ---------------- time (engine.js tick)
  void tick(long now) {
    pre(now);
    if (voicePending > 0 && now - lastSayAt > C.VOICE_SAFETY_MS) clearVoice();
    if (phase == PH_IDLE && briefed && !armCued && voicePending == 0) { armCued = true; say("armCue", now); }
    if (phase != PH_PLAY) return;
    if (timeLeftMs(now) <= 0) { finish(false, now); return; }
    if (game == G_CAL) { if (g.calDone && voicePending == 0) enter(0, now); return; }
    if (stage == ST_INTRO && voicePending == 0) startPlay(now);
    if (stage == ST_PLAY) gameTick(now);
    if (stage == ST_AFTER && voicePending == 0 && (fragShow < 0 || now - stageT >= C.FRAG_MS)) next(now);
  }

  // ---------------- J5 beats, J8 cross (public for view / tests)
  struct Beat { int bar, c; long id; bool on; };
  bool beatAt(long now, Beat &b) const {
    long t = 0; int id = 0; struct E { int bar, c; long t0, t1; int id; } plan[64]; int np = 0;
    for (int bar = 0; bar < 5; bar++) { int c = P.j5bars[bar]; if (c < 0) continue; for (int k = 0; k < P.j5counts[c]; k++) { plan[np++] = {bar, c, t, t + C.BEAT_ON_MS, id++}; t += C.BEAT_ON_MS + C.BEAT_OFF_MS; } t += C.BEAT_BAR_GAP_MS - C.BEAT_OFF_MS; }
    long len = t + C.BEAT_CYCLE_GAP_MS, dt = now - g.t0, tt = dt % len, cyc = dt / len;   // dt >= 0 in play
    for (int i = 0; i < np; i++) if (tt >= plan[i].t0 && tt < plan[i].t1) { b = {plan[i].bar, plan[i].c, cyc * 1000 + plan[i].id, true}; return true; }
    return false;
  }
  bool crossAligned(long now) const {
    if (game != G_J8 || g.sub != 1) return false;
    long dt = now - g.phase0; if (dt < g.period - C.CROSS_WINDOW_MS) return false;
    long m = dt % g.period; return m <= C.CROSS_WINDOW_MS || g.period - m <= C.CROSS_WINDOW_MS;
  }
  double crossAngle(long now) const { return (game == G_J8 && g.sub == 1) ? fmod((double)(now - g.phase0) / g.period * 360.0, 360.0) : 0; }

  // ---------------- view (engine.js view)
  void view(long now, View &V) const {
    V = View(); long left;
    if (phase == PH_PLAY) left = armAt + C.CLOCK_S * 1000L - penalty * 1000L - now; else if (phase == PH_IDLE) left = C.CLOCK_S * 1000L; else left = armAt + C.CLOCK_S * 1000L - penalty * 1000L - endAt;
    if (left < 0) left = 0; long secs = (left + 999) / 1000;
    snprintf(V.tm, sizeof V.tm, "%02ld:%02ld", secs / 60, secs % 60); V.tmBlink = phase == PH_PLAY && secs <= 30; V.tmColon = phase != PH_PLAY || (now / 500) % 2 == 0;
    uint8_t mood = (game == G_NONE || game == G_CAL || game == G_J1 || game == G_J2 || game == G_J3) ? MOOD_IDLE : MOOD_WATCHING;
    if (now < angryUntil) mood = MOOD_ANGRY;
    V.m1 = (phase == PH_IDLE && !briefed && flagCrystal && !crystal) ? M1_OFF : M1_EYE; V.mood = mood; V.blinkAt = blink1At;
    bool hintOn = phase == PH_PLAY && stage == ST_PLAY && isGame(game);
    V.m2 = eye2 ? M2_EYE2 : M2_BLANK; V.hint = hintOn;
    V.lightsOn = flagLights; V.lightArm = flagLights && phase == PH_IDLE;
    if (phase == PH_IDLE) { V.m2 = M2_START; V.hint = false; }
    else if (phase == PH_WON || phase == PH_LOST) {
      long dt = now - endAt;
      if (phase == PH_WON) { double k = 1 - (double)dt / C.WIN_TEAL_MS; if (k < 0) k = 0; for (int b = 0; b < 5; b++) V.bars[b] = bar((int)lround(8 * k), K_TEAL); V.m1 = dt > 9000 ? M1_OFF : M1_EYE; V.mood = MOOD_DEFUSED; V.lookX100 = V.lookY100 = 0; }
      else { for (int b = 0; b < 5; b++) V.bars[b] = bar(8, K_WHITE); V.m1 = M1_EYE; V.mood = MOOD_BOOM; }
      V.blinkAt = 0; long el = (endElapsed + 999) / 1000;
      V.m2 = M2_END; snprintf(V.endTime, sizeof V.endTime, "%ld:%02ld", el / 60, el % 60); V.bulbs = hintsUsed; V.won = phase == PH_WON; V.hint = false;
    } else if (game == G_CAL) { V.m2 = M2_CAL; strcpy(V.letters, "AAAAA"); V.calDone = g.calDone; V.hint = false; }
    else if (stage == ST_AFTER && fragShow >= 0 && now - stageT < C.FRAG_MS) { V.m2 = M2_FRAG; V.fragDigit = P.frags[fragShow]; V.fragColour = FRAG_COLOUR[fragShow]; V.hint = false; }
    else if (stage == ST_PLAY || (stage == ST_AFTER && game != G_CALL)) gameView(now, V, mood, hintOn);
    if (game == G_CALL && phase == PH_PLAY) { V.mood = MOOD_ANGRY; V.m2 = M2_EYE2; V.hint = false; }
    V.lightTx = flagLights && phase == PH_PLAY && (game == G_CALL || game == G_J10 || (game == G_J9 && stage == ST_AFTER));
    V.hatchAOpen = hatchA; V.hatchBOpen = hatchB; V.shakeA = now < shakeUntilA; V.shakeB = now < shakeUntilB; V.wiggleA = now < wiggleUntilA; V.wiggleB = now < wiggleUntilB;
    V.needMove = phase == PH_PLAY && stage == ST_PLAY && ((game == G_J8 && g.sub == 0) || (game == G_J10 && (g.step == 1 || g.holding)));
  }

 private:
  static bool inRect(int x, int y, const int r[4]) { return x >= r[0] && x < r[0] + r[2] && y >= r[1] && y < r[1] + r[3]; }
  static Bar bar(int n, uint8_t c, bool blink = false) { Bar b; b.n = n; b.c = c; b.blink = blink; return b; }
  Fx &push(FxT t) { if (nfx >= FXQ) { memmove(fx, fx + 1, (FXQ - 1) * sizeof(Fx)); nfx = FXQ - 1; } fx[nfx] = Fx(); fx[nfx].t = t; return fx[nfx++]; }
  void emit(FxT t) { push(t); }
  void emitN(FxT t, int n) { push(t).n = n; }
  void tone(const char *k) { Fx &f = push(FX_TONE); strncpy(f.s, k, sizeof f.s - 1); }
  void vibe(int ms) { if (flagVibe) emitN(FX_VIBE, ms); }
  void penal(int s) { if (s > 0) { penalty += s; emitN(FX_PENALTY, s); } }
  void hatchFx(char h, const char *act) { Fx &f = push(FX_HATCH); f.h = h; strncpy(f.s, act, sizeof f.s - 1); }
  void angry(long now, long ms = 2000) { if (now + ms > angryUntil) angryUntil = now + ms; }
  void clearVoice() { nVoice = 0; voicePending = 0; }
  Fx &say(const char *id, long now) {
    if (nVoice < 16) { strncpy(voiceQ[nVoice], id, 19); nVoice++; }
    voicePending = nVoice; lastSayAt = now; Fx &f = push(FX_SAY); strncpy(f.s, id, sizeof f.s - 1); return f;
  }
  // vars: keys must be passed sorted (canonical order)
  void sayV(const char *id, long now, char k1, const char *v1, char k2 = 0, const char *v2 = nullptr) {
    Fx &f = say(id, now); f.nv = k2 ? 2 : 1; f.vk[0] = k1; strncpy(f.vv[0], v1, 3); if (k2) { f.vk[1] = k2; strncpy(f.vv[1], v2, 3); }
  }
  void pre(long now) { if (startAt != G_NONE && !armAt) debugStart(now); }
  void beginClock(long now) { armAt = now; phase = PH_PLAY; arm = true; }
  void enter(int idx, long now) {
    stepIdx = idx; game = idx; stage = ST_INTRO; stageT = now; g = GState(); fragShow = -1;
    if (game == G_CALL) say("call", now); else { char id[12]; snprintf(id, sizeof id, "%s.intro", gameName(game)); say(id, now); }
    if (game == G_CALL) { angry(now, 1000000000L); vibe(400); }
  }
  void startPlay(long now) {
    stage = ST_PLAY; stageT = now;
    switch (game) {
      case G_J1: g = GState(); g.t0 = now; break;
      case G_J2: g = GState(); g.last = 2; break;
      case G_J3: g = GState(); g.round = 0; g.sub = 0; g.pos = 0; g.demoT0 = now + C.PING_LEAD_MS; g.pinged = 0; g.lights = true; break;
      case G_J4: g = GState(); g.pos = P.j4.start; break;
      case G_J5: g = GState(); g.t0 = now; g.lastBeat = -1; break;
      case G_J6: g = GState(); break;
      case G_J7: g = GState(); g.sub = 0; j7check(now); break;
      case G_CALL: g = GState(); g.until = now + C.CALL_WAIT_MS; break;
      case G_J8: g = GState(); g.sub = 0; g.armed = true; g.first = -1; g.slow = 1; break;
      case G_J9: g = GState(); g.sub = 0; break;
      case G_J10: g = GState(); break;
      default: break;
    }
  }
  void win(long now) {
    int id = game; stage = ST_AFTER; stageT = now;
    if (id == G_CALL) return;
    tone("win"); vibe(250);
    if (id == G_J2) fragShow = 0; else if (id == G_J4) fragShow = 1; else if (id == G_J6) fragShow = 2; else if (id == G_J8) fragShow = 3;
    else if (id == G_J5) { hatchA = true; hatchFx('A', "open"); } else if (id == G_J7) { hatchB = true; hatchFx('B', "open"); }
    if (id == G_J10) { finish(true, now); return; }
    char s[12]; snprintf(s, sizeof s, "%s.after", gameName(id)); say(s, now);
    if (id == G_J6) { say("twist", now); eye2 = true; angry(now, 9000); vibe(800); }
  }
  void next(long now) { if (stepIdx + 1 < 11) enter(stepIdx + 1, now); }
  void finish(bool won, long now) {
    phase = won ? PH_WON : PH_LOST; stage = ST_END; endAt = now; long e = now - armAt + penalty * 1000L; endElapsed = e < C.CLOCK_S * 1000L ? e : C.CLOCK_S * 1000L;
    clearVoice(); emit(FX_STOPVOICE); say(won ? "win" : "lose", now); vibe(won ? 600 : 1500);
  }
  void hint(long now) {
    int id = game; int lv = hintLv[id] + 1;
    if (lv > 3) { say("noHint", now); return; }
    hintLv[id] = lv; hintsUsed++; penal(C.HINT_COST[lv - 1]);
    char s[12]; snprintf(s, sizeof s, "%s.h%d", gameName(id), lv); char a[4] = "", b[4] = "";
    switch (id) {
      case G_J1: if (lv == 3) { a[0] = P.j1word[0]; b[0] = P.j1word[1]; sayV(s, now, 'a', a, 'b', b); return; } break;
      case G_J2: if (lv == 3) { int j = 0; for (int jj = 0; jj < 5; jj++) if (!(jacks[jj] >= 0 && j2Correct(P, jj, jacks[jj]))) { j = jj; break; } snprintf(a, 4, "%d", j + 1); snprintf(b, 4, "%d", P.j2counts[j]); sayV(s, now, 'j', a, 'p', b); return; } break;
      case G_J3: if (lv == 2) j3demo(now + 2000, true); if (lv == 3) { int n = P.j3rounds[g.round][0]; g.lit[n] = now + 2500; snprintf(a, 4, "%d", n + 1); sayV(s, now, 'n', a); return; } break;
      case G_J4: if (lv == 3) g.mapUntil = now + C.HINT3_MAP_MS; break;
      case G_J5: if (lv == 3) { char code[5]; j5CodeOf(P, code); a[0] = code[0]; sayV(s, now, 'd', a); return; } break;
      case G_J6: if (lv == 3) { b[0] = P.j6word[1]; sayV(s, now, 'l', b, 'n', "2"); return; } break;
      case G_J7: if (lv == 3) { snprintf(a, 4, "%d", P.j7order[g.pos] + 1); sayV(s, now, 'j', a); return; } break;
      case G_J8: if (lv == 3) { g.slow = C.HINT3_SLOW; if (g.sub == 1) j8rephase(now); } break;
      case G_J9: if (lv == 2 && g.sub == 1) g.dieT0 = now; break;
      case G_J10: if (lv == 3) { a[0] = P.j10word[0]; b[0] = P.j10word[1]; sayV(s, now, 'a', a, 'b', b); return; } break;
    }
    say(s, now);
  }
  void txTrap(long now) { penal(C.TX_TRAP_S); say("txTrap", now); angry(now, 3000); tone("ko"); vibe(500); }
  void debugStart(long now) {
    int idx = startAt; startAt = G_NONE; if (idx < 0 || idx > 10) return;
    briefed = true; beginClock(now);
    if (idx > G_J2) for (int j = 0; j < 5; j++) jacks[j] = P.j2counts[j] - 1;
    if (idx > G_J5) hatchA = true;
    if (idx > G_J6) { eye2 = true; for (int i = 0; i < 5; i++) enc[i] = strchr(ALPHA, P.j6word[i]) - ALPHA; }
    if (idx > G_J7) { hatchB = true; for (int j = 0; j < 5; j++) jacks[j] = -1; }
    enter(idx, now);
  }
  void gameTick(long now) {
    switch (game) {
      case G_J3: j3tick(now); break;
      case G_J5: { Beat b; if (beatAt(now, b) && b.id != g.lastBeat) { g.lastBeat = b.id; emit(FX_PULSE); vibe(80); } break; }
      case G_J7: j7tick(now); break;
      case G_CALL: if (now >= g.until) { angryUntil = now; win(now); } break;
      case G_J8: if (g.sub == 1 && g.armed && now >= g.rearmAt && g.first >= 0 && now - g.first > C.KEYS_SYNC_MS) j8miss(now, true); break;
      default: break;
    }
  }
  void down(long x, long y, long now) { if (game == G_J9) j9down(x, y, now); else if (game == G_J10) j10down(x, y, now); }
  void up(long now) { if (game == G_J10 && g.step == 2 && !g.sealWait) { g.step = 1; g.holding = false; say("j10.lost", now); } }
  void stroke(int x0, int y0, int x1, int y1, long now) { if (game == G_J8) j8stroke(x0, y0, x1, y1, now); }
  // J1
  void j1press(int i, long now) {
    if (i != 4) return; bool all = true;
    for (int k = 0; k < 5; k++) { g.fb[k] = ALPHA[enc[k]] == P.j1word[k]; all &= g.fb[k]; }
    g.hasFb = true; g.fbUntil = now + C.J1_FEEDBACK_MS;
    if (all) win(now); else { tone("ko"); vibe(150); }
  }
  // J2
  void j2jackIn(int j, int p, long now) {
    g.last = j;
    if (j2Correct(P, j, p)) { tone("ok"); bool all = true; for (int jj = 0; jj < 5; jj++) all &= jacks[jj] >= 0 && j2Correct(P, jj, jacks[jj]); if (all) win(now); }
    else { tone("ko"); vibe(150); g.redUntilJ[j] = now + 1200; }
  }
  // J3
  void j3demo(long now, bool lights) { if (!lights) say("j3.round2", now); g.sub = 0; g.pos = 0; g.demoT0 = now + C.PING_LEAD_MS; g.pinged = 0; g.lights = lights; }
  void j3tick(long now) {
    if (g.sub != 0) return; const int *seq = P.j3rounds[g.round];
    while (g.pinged < 4 && now >= g.demoT0 + (long)g.pinged * C.PING_GAP_MS) {
      int n = seq[g.pinged]; emitN(FX_NOTE, n);
      int k = g.nBlip % 8; g.blipAt[k] = now; g.blipA[k] = (g.round * 97 + g.pinged * 151 + n * 37) % 360; g.nBlip++;
      if (g.lights) g.lit[n] = now + C.PING_LIT_MS; g.pinged++;
    }
    if (g.pinged == 4 && now >= g.demoT0 + 3L * C.PING_GAP_MS + 600) g.sub = 1;
  }
  void j3press(int i, long now) {
    emitN(FX_NOTE, i); g.lit[i] = now + C.PRESS_LIT_MS;
    if (g.sub != 1) return; const int *seq = P.j3rounds[g.round];
    if (seq[g.pos] == i) { g.pos++; if (g.pos == 4) { g.round++; if (g.round == 2) { win(now); return; } tone("ok"); j3demo(now + C.J3_ROUND_GAP_MS, false); } }
    else { tone("ko"); vibe(150); j3demo(now + 800, g.round == 0 || g.lights); }
  }
  // J4
  void j4dir(int d, long now) { int n = mazeMove(P.j4, g.pos, d); if (n < 0) { tone("bump"); return; } g.pos = n; tone("step"); if (n == P.j4.exit) win(now); }
  void j4joy(long now) { if (g.maps >= C.MAP_MAX) { tone("ko"); return; } g.maps++; g.mapUntil = now + C.MAP_MS; penal(C.MAP_S); }
  // J5 / J9 keypad
  void j5key(char k, long now) {
    if (now < g.lockUntil) return;
    if (k >= '0' && k <= '9') { if (g.entryN < 4) { g.entry[g.entryN++] = k; g.entry[g.entryN] = 0; tone("key"); } }
    else if (k == '*') { g.entryN = 0; g.entry[0] = 0; tone("key"); }
    else if (k == '#') {
      char code[5]; j5CodeOf(P, code); if (!strcmp(g.entry, code)) { win(now); return; }
      g.entryN = 0; g.entry[0] = 0; g.lockUntil = now + C.KEYPAD_LOCK_MS; tone("ko"); vibe(300); angry(now);
      shakeUntilA = now + 1200; hatchFx('A', "shake");
    }
  }
  void j9key(char k, long now) {
    if (g.sub != 1) return;
    if (k >= '0' && k <= '9') { if (g.entryN < 4) { g.entry[g.entryN++] = k; g.entry[g.entryN] = 0; tone("key"); } }
    else if (k == '*') { g.entryN = 0; g.entry[0] = 0; tone("key"); }
    else if (k == '#') { char code[5]; j9CodeOf(P, code); if (!strcmp(g.entry, code)) { win(now); return; } g.entryN = 0; g.entry[0] = 0; tone("ko"); vibe(150); angry(now); }
  }
  // J6
  void j6turned(long now) { for (int i = 0; i < 5; i++) if (ALPHA[enc[i]] != P.j6word[i]) return; win(now); }
  // J7 (sub 0 restore, 1 pings, 2 input)
  void j7check(long now) { if (g.sub != 0) return; for (int j = 0; j < 5; j++) if (!(jacks[j] >= 0 && j2Correct(P, j, jacks[j]))) return; j7pings(now); }
  void j7pings(long now) { g.sub = 1; g.pingT0 = now + C.PING_LEAD_MS; g.pinged = 0; }
  void j7tick(long now) {
    if (g.sub != 1) return; int nrest = 5 - g.pos;
    while (g.pinged < nrest && now >= g.pingT0 + (long)g.pinged * C.J7_PING_GAP_MS) { emitN(FX_NOTE, P.j7order[g.pos + g.pinged]); g.pinged++; }
    if (g.pinged == nrest && now >= g.pingT0 + (long)(nrest - 1) * C.J7_PING_GAP_MS + 500) g.sub = 2;
  }
  void j7jackOut(int j, long now) {
    if (g.sub == 0) return; if (g.cut[j]) return;
    if (g.replug || g.sub != 2 || P.j7order[g.pos] != j) { g.replug |= 1 << j; g.redUntil = now + 1200; g.red = j; tone("ko"); vibe(200); angry(now); say("j7.wrong", now); return; }
    g.cut[j] = true; g.pos++; emitN(FX_BLINK, 1); blink1At = now; tone("cut");
    if (g.pos == 5) win(now);
  }
  void j7jackIn(int j, int p, long now) { if (g.sub == 0) { j7check(now); return; } if ((g.replug & (1 << j)) && j2Correct(P, j, p)) g.replug &= ~(1 << j); }
  void j7joy(long now) { if (g.sub == 2 || g.sub == 1) { penal(C.MAP_S); j7pings(now); } }
  void callTx(long now) { penal(C.CALL_TRAP_S); say("callTrap", now); angryUntil = now + 3000; stage = ST_AFTER; stageT = now; tone("ko"); vibe(500); }
  // J8 (sub 0 trace, 1 turns)
  void j8stroke(int x0, int y0, int x1, int y1, long now) {
    if (g.sub != 0) return; int dx = abs(x1 - x0), dy = abs(y1 - y0);
    if (dy >= C.STROKE_MIN_V && dx <= C.STROKE_SLANT * dy) g.gotV = true;
    else if (dx >= C.STROKE_MIN_H && dy <= C.STROKE_SLANT * dx) g.gotH = true;
    else { tone("bump"); return; }
    tone("ok");
    if (g.gotV && g.gotH) { g.sub = 1; j8rephase(now); g.armed = true; g.rearmAt = now; g.first = -1; g.edgeK = -1; say("j8.core", now); }
  }
  void j8rephase(long now) { g.period = lround(C.CROSS_PERIODS_MS[g.turn < 2 ? g.turn : 2] * g.slow); g.phase0 = now; }
  // Real key switches latch: any edge (on or off) counts. Do not wait for a spring-back.
  void j8key(int k, bool, long now) {
    if (g.sub != 1) return;
    if (!g.armed || now < g.rearmAt) return;
    if (g.first < 0) { g.first = now; g.edgeK = k; return; }
    if (k == g.edgeK) { g.first = now; return; }
    bool okk = now - g.first <= C.KEYS_SYNC_MS && crossAligned(now);
    g.armed = false; g.first = -1; g.edgeK = -1;
    if (okk) { g.turn++; tone("cross"); vibe(200); if (g.turn == 3) { win(now); return; } j8rephase(now); g.armed = true; g.rearmAt = now + C.J8_REARM_MS; }
    else j8miss(now, false);
  }
  void j8miss(long now, bool apart = false) {
    penal(C.MISS_S); tone("ko"); vibe(300); angry(now); say(apart ? "j8.apart" : "j8.early", now);
    // Hatches already OPEN at J8. A full shake would close the servos. J8_MISS_SHAKE = wiggle around open only.
    if (C.J8_MISS_SHAKE) { wiggleUntilA = wiggleUntilB = now + 600; hatchFx('A', "wiggle"); hatchFx('B', "wiggle"); }
    g.armed = true; g.first = -1; g.edgeK = -1; g.rearmAt = now + C.J8_REARM_MS;
  }
  // J9 (sub 0 mask, 1 code)
  void j9down(long x, long y, long now) {
    if (g.sub != 0) return; int i = -1; for (int k = 0; k < 5; k++) { int r[4]; j9Rect(k, r); if (x >= r[0] && x < r[0] + r[2] && y >= r[1] && y < r[1] + r[3]) { i = k; break; } }
    if (i < 0) return;
    if (P.j9screen[i] == 4) { g.sub = 1; g.shatterAt = now; g.dieT0 = now; tone("shatter"); vibe(150); }
    else { g.redIdx = i; g.redUntil9 = now + 800; penal(C.MISS_S); tone("ko"); vibe(150); angry(now); }
  }
  // J10
  void j10press(int i, long now) {
    if (i != 4 || g.step != 0) return; bool w = true; for (int k = 0; k < 5; k++) w &= ALPHA[enc[k]] == P.j10word[k];
    if (w) { g.step = 1; tone("ok"); say("j10.holdCue", now); } else { tone("ko"); vibe(150); }
  }
  void j10down(long x, long y, long now) { if (g.step == 1 && hypot((double)x - C.PUPIL2_X, (double)y - C.PUPIL2_Y) <= C.PUPIL2_R) { g.step = 2; g.holding = true; tone("hold"); vibe(100); say("j10.hold", now); } }
  bool j10tx(long now) { if (g.step == 2 && g.holding) { g.step = 3; if (flagCrystal) { g.sealWait = true; tone("ok"); } else win(now); return true; } return false; }
  void j10crystal(bool on, long now) { if (g.sealWait) { if (!on) g.lifted = true; else if (g.lifted) win(now); } }

  void gameView(long now, View &V, uint8_t mood, bool hintOn) const {
    auto letters = [&]() { V.m2 = M2_LETTERS; for (int i = 0; i < 5; i++) V.letters[i] = ALPHA[enc[i]]; V.letters[5] = 0; V.hint = hintOn; };
    switch (game) {
      case G_J1: {
        long cyc = C.LETTER_MS + C.LETTER_GAP_MS, t = now - (g.t0 ? g.t0 : now); if (t < 0) t = 0; int k = (t / cyc) % 5; bool on = t % cyc < C.LETTER_MS;
        int knob = P.j1order[k]; V.m1 = M1_LETTER; V.ch = on ? P.j1word[knob] : 0; V.mood = mood; V.blinkAt = 0;
        if (now < g.fbUntil) { for (int b = 0; b < 5; b++) V.bars[b] = g.fb[b] ? bar(8, K_GREEN) : Bar(); }
        else if (on && stage == ST_PLAY) V.bars[knob] = bar(8, K_WHITE);
        letters(); break;
      }
      case G_J2: {
        for (int j = 0; j < 5; j++) {
          int p = jacks[j];
          if (p >= 0 && j2Correct(P, j, p)) V.bars[j] = bar(8, BAR_OF_LINE[p]);
          else if (p >= 0 || now < g.redUntilJ[j]) V.bars[j] = (now / 250) % 2 ? bar(8, K_RED, true) : bar(P.j2counts[j], K_WHITE, true);
          else V.bars[j] = bar(P.j2counts[j], K_WHITE);
        }
        V.lookX100 = (g.last - 2) * 50; V.lookY100 = 60;
        V.m2 = M2_RINGS; for (int j = 0; j < 5; j++) V.fill[j] = (jacks[j] >= 0 && j2Correct(P, j, jacks[j])) ? BAR_OF_LINE[jacks[j]] : K_OFF; V.hint = hintOn; break;
      }
      case G_J3: {
        for (int b = 0; b < 5; b++) if (now < g.lit[b]) V.bars[b] = bar(8, K_CYAN);
        V.m1 = M1_SONAR; V.mood = mood; V.blinkAt = 0; V.sweep = (uint16_t)((now / 8) % 360);
        int nb = g.nBlip < 8 ? g.nBlip : 8; for (int i = 0; i < nb; i++) { long age = now - g.blipAt[i]; if (age < 1800 && V.nBlips < 8) { V.blipA[V.nBlips] = g.blipA[i]; V.blipAge100[V.nBlips++] = age * 100 / 1800; } }
        V.m2 = M2_DOTS; V.dotsN = 4; V.dotsFilled = g.pos; V.dotsRound = g.round; V.hint = hintOn; break;
      }
      case G_J4: {
        const Maze &m = P.j4; int pos = g.pos, px = pos % m.w, py = pos / m.w, ex = m.exit % m.w, ey = m.exit / m.w;
        if (pos != m.exit) { double a = round(atan2((double)(ey - py), (double)(ex - px)) / (M_PI / 4)) * (M_PI / 4); V.lookX100 = (int)lround(cos(a) * 100); V.lookY100 = (int)lround(sin(a) * 100); }
        V.m2 = now < g.mapUntil ? M2_MAP : M2_MAZE; V.pos = pos; V.exitCell = m.exit; V.hint = hintOn; break;
      }
      case G_J5: {
        Beat b; bool has = stage == ST_PLAY && beatAt(now, b);
        if (has) V.bars[b.bar] = bar(8, BAR_OF_LINE[b.c]);
        V.beat = has; V.m2 = M2_BOXES; strcpy(V.entry, g.entry); V.entryLen = g.entryN; V.locked = now < g.lockUntil; V.hint = hintOn; break;
      }
      case G_J6: {
        int T[5]; for (int i = 0; i < 5; i++) T[i] = strchr(ALPHA, P.j6word[i]) - ALPHA;
        int dist = 0; for (int q = 0; q < 3; q++) { int k = P.j6targets[q], d = abs(enc[k] - T[k]); dist += d < 19 ? d : 19; }
        V.m1 = M1_EQ; V.mood = mood; V.blinkAt = 0; V.eqOk = 0;
        for (int k = 0; k < 5; k++) { bool tgt = k == 0 || k == 2 || k == 3; V.eqLvl[k] = enc[k]; V.eqTarget[k] = tgt ? T[k] : 0xFF; if (tgt && enc[k] == T[k]) V.eqOk |= 1 << k; }
        V.noise1000 = dist >= 30 ? 1000 : (int)lround(dist * 1000.0 / 30); letters(); break;
      }
      case G_J7: {
        if (g.sub == 0) for (int j = 0; j < 5; j++) { int p = jacks[j]; V.bars[j] = (p >= 0 && j2Correct(P, j, p)) ? Bar() : bar(P.j2counts[j], K_WHITE); }
        if (now < g.redUntil) V.bars[g.red] = bar(8, K_RED);
        for (int j = 0; j < 5; j++) if (g.replug & (1 << j)) V.bars[j] = (now / 300) % 2 ? bar(8, K_RED, true) : Bar();
        V.m2 = M2_EYE2; V.hint = hintOn; break;
      }
      case G_J8: {
        if (g.sub == 0) { V.m2 = M2_TRACE; V.gotV = g.gotV; V.gotH = g.gotH; V.hint = hintOn; }
        else { V.m1 = M1_CROSS; V.crossAngle = (float)crossAngle(now); V.aligned = crossAligned(now); V.mood = mood; V.blinkAt = 0; V.m2 = M2_DOTS; V.dotsN = 3; V.dotsFilled = g.turn; V.dotsRound = 0; V.hint = hintOn; }
        if (stage == ST_AFTER) { V.m2 = M2_DOTS; V.dotsN = 3; V.dotsFilled = 3; V.dotsRound = 0; V.hint = false; }
        break;
      }
      case G_J9: {
        V.mood = now < angryUntil ? MOOD_ANGRY : MOOD_WATCHING; V.twin = true;
        for (int i = 0; i < 5; i++) { int x = P.j9screen[i]; Digit &d = V.digits[i]; d.fake = x == 4; d.d = x == 4 ? P.frags[4] : P.frags[x]; d.c = x == 4 ? K_YELLOW : FRAG_COLOUR[x]; d.red = i == g.redIdx && now < g.redUntil9; d.gone = false; d.shatter100 = 0; }
        V.m2 = M2_DIGITS; V.hint = hintOn;
        if (g.sub == 1) {
          long dead = (now - g.dieT0) / C.BAR_DIE_MS;
          for (int b = 0; b < 4; b++) { int rank = 0; for (int r = 0; r < 4; r++) if (P.j9dieOrder[r] == b) rank = r; V.bars[b] = rank < dead ? Bar() : bar(8, FRAG_COLOUR[P.j9barCols[b]]); }
          for (int i = 0; i < 5; i++) if (V.digits[i].fake) { V.digits[i].gone = true; long s = (now - g.shatterAt) * 100 / 600; V.digits[i].shatter100 = s > 100 ? 100 : s; }
          V.digitsCode = true; V.entryLen = g.entryN;
        }
        break;
      }
      case G_J10: {
        if (g.step >= 1) V.bars[0] = bar(8, K_TEAL); if (g.step >= 2) V.bars[1] = bar(8, K_TEAL); if (g.step >= 3) V.bars[2] = bar(8, K_TEAL);
        V.mood = g.step >= 2 ? MOOD_ANGRY : MOOD_WATCHING; V.twin = g.step < 1; V.tremble = g.step >= 2;
        if (g.step == 0) letters(); else { V.m2 = M2_EYE2; V.pupil = true; V.holding = g.holding; V.sealWait = g.sealWait; V.hint = hintOn; }
        break;
      }
      default: break;
    }
  }
};

// canonical one-line digest of the view (same as tools/parity_v09/driver.mjs viewDigest)
static inline int viewDigest(const View &V, char *o, int cap) {
  int p = snprintf(o, cap, "v tm=%s%s%s bars=", V.tm, V.tmBlink ? "!" : "", V.tmColon ? ":" : "");
  for (int b = 0; b < 5; b++) p += snprintf(o + p, cap - p, "%d%s%s%s", V.bars[b].n, COLOUR_NAME[V.bars[b].c], V.bars[b].blink ? "*" : "", b < 4 ? "," : "");
  p += snprintf(o + p, cap - p, " c1=%s/%s look=%d,%d", CYD1_NAME[V.m1], MOOD_NAME[V.mood], V.lookX100, V.lookY100);
  if (V.m1 == M1_LETTER) p += snprintf(o + p, cap - p, " ch=%c", V.ch ? V.ch : '-');
  if (V.m1 == M1_EQ) { p += snprintf(o + p, cap - p, " eq="); for (int k = 0; k < 5; k++) p += snprintf(o + p, cap - p, "%d/%d%s", V.eqLvl[k], V.eqTarget[k] == 0xFF ? -1 : V.eqTarget[k], (V.eqOk >> k) & 1 ? "+" : ""); p += snprintf(o + p, cap - p, " noise=%d", V.noise1000); }
  if (V.m1 == M1_CROSS) p += snprintf(o + p, cap - p, " al=%d", V.aligned);
  if (V.twin) p += snprintf(o + p, cap - p, " twin"); if (V.tremble) p += snprintf(o + p, cap - p, " tremble"); if (V.beat) p += snprintf(o + p, cap - p, " beat");
  p += snprintf(o + p, cap - p, " c2=%s%s", CYD2_NAME[V.m2], V.hint ? "?" : "");
  switch (V.m2) {
    case M2_LETTERS: case M2_CAL: p += snprintf(o + p, cap - p, " %s%s", V.letters, V.calDone ? " done" : ""); break;
    case M2_FRAG: p += snprintf(o + p, cap - p, " %d%s", V.fragDigit, COLOUR_NAME[V.fragColour]); break;
    case M2_RINGS: for (int j = 0; j < 5; j++) p += snprintf(o + p, cap - p, "%s%s", j ? "," : " ", COLOUR_NAME[V.fill[j]]); break;
    case M2_DOTS: p += snprintf(o + p, cap - p, " %d/%d r%d", V.dotsFilled, V.dotsN, V.dotsRound); break;
    case M2_MAZE: case M2_MAP: p += snprintf(o + p, cap - p, " pos=%d exit=%d", V.pos, V.exitCell); break;
    case M2_BOXES: p += snprintf(o + p, cap - p, " [%s]%s", V.entry, V.locked ? " locked" : ""); break;
    case M2_DIGITS: for (int i = 0; i < 5; i++) p += snprintf(o + p, cap - p, "%s%d%s%s%s%s", i ? "," : " ", V.digits[i].d, COLOUR_NAME[V.digits[i].c], V.digits[i].red ? "R" : "", V.digits[i].gone ? "G" : "", V.digits[i].fake ? "F" : "");
      if (V.digitsCode) p += snprintf(o + p, cap - p, " e%d", V.entryLen); break;
    case M2_EYE2: if (V.pupil) p += snprintf(o + p, cap - p, " pupil%s%s", V.holding ? " hold" : "", V.sealWait ? " seal" : ""); break;
    case M2_TRACE: p += snprintf(o + p, cap - p, " v%d h%d", V.gotV, V.gotH); break;
    case M2_END: p += snprintf(o + p, cap - p, " %s b%d %s", V.endTime, V.bulbs, V.won ? "won" : "lost"); break;
    default: break;
  }
  p += snprintf(o + p, cap - p, " hatch=%c%c%s%s%s%s%s", V.hatchAOpen ? 'A' : '-', V.hatchBOpen ? 'B' : '-', V.shakeA ? " sA" : "", V.shakeB ? " sB" : "", V.wiggleA ? " wA" : "", V.wiggleB ? " wB" : "", V.needMove ? " needMove" : "");
  return p;
}

}  // namespace v09e
