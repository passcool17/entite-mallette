// EntiteV09.h — Entité v0.9 « vraie valise » (spec docs/v09-proposition-pascal-go-2026-12-03.md, Pascal go Dec 3 15:06).
// PURE C++ (no Arduino): game cores, run generator, touch gestures, screen layouts. Shared by hub, CYD 1, CYD 2 and the
// native tests (tools/test_v09.sh). Protocol + voice ids: docs/v09-firmware-protocol.md.
// Status: firmware PROPOSAL built before APP's v09-case logic is frozen. APP is the source of truth for game rules;
// when APP freezes, this file is aligned to APP and a JS = C++ parity test is added (not possible yet: no APP code).
// Medium difficulty only. No stereo puzzle, no Liar trial. Nothing here has run on the real case.
#pragma once
#include <stdint.h>
#include <string.h>
#include <stdlib.h>
#include <stdio.h>
#include <math.h>
#include <string>
#include <vector>

namespace v09 {

// ---------------------------------------------------------------- constants
static const int TIME_S = 600;                   // 10:00 proposed (spec "à ajuster après les premiers essais")
static const int NGAMES = 10;
static const int DETENTS = 20;
static const char *RING = "ABCDEFGHIJLMNOPRSTUV";   // printed knob ring (20 letters, no K Q W X Y Z)
static inline int ringIdx(char c) { for (int i = 0; i < DETENTS; i++) if (RING[i] == c) return i; return -1; }
// rule of the case: bar n = jack n = knob n. Port Bn colour (HARDWARE.md): black(shown violet), blue, green, red, yellow
enum Col : uint8_t { C_VIOLET = 0, C_BLUE, C_GREEN, C_RED, C_YELLOW, C_WHITE, C_TEAL, C_NONE = 0xFF };
static const uint32_t COL_RGB[7] = {0xB44AFF, 0x2B7CFF, 0x22C55E, 0xE53935, 0xF5C518, 0xFFFFFF, 0x14C9A8};
static const uint16_t SONAR_HZ[5] = {262, 294, 330, 392, 440};   // do re mi sol la, bar 1..5 (mono, both speakers)
static const int HINT_COST[4] = {0, 0, 15, 30};
static const int PEN_S = 5, TX_EARLY_S = 8, MAP_FLASH_S = 5, REPLAY_S = 5;

// Phases (shared with APP: same numbers in the protocol, docs/v09-firmware-protocol.md §2)
enum Phase : uint8_t {
  P_IDLE = 0, P_BRIEF = 1, P_ARM = 2, P_CALIB = 3,
  P_J1 = 11, P_J2, P_J3, P_J4, P_J5, P_J6, P_J7, P_J8, P_J9, P_J10,   // 11..20
  P_TWIST = 30, P_FAKECALL = 31, P_WIN = 40, P_LOSE = 41, P_BENCH = 50
};
static inline int gameOf(uint8_t p) { return p >= P_J1 && p <= P_J10 ? p - P_J1 + 1 : 0; }
static inline Phase phaseOfGame(int j) { return (Phase)(P_J1 + j - 1); }
// Eye states (spec "Look de l'œil", 6 states)
enum EyeState : uint8_t { E_CALM = 0, E_WATCH = 1, E_ANGRY = 2, E_SECOND = 3, E_DYING = 4, E_ESCAPED = 5 };
// What CYD 1 draws instead of the eye during some games (same colours)
enum EyeShape : uint8_t { SH_EYE = 0, SH_LETTER = 1, SH_SONAR = 2, SH_COLUMNS = 3, SH_CROSS = 4, SH_TWIN = 5 };
static inline EyeState eyeStateFor(uint8_t phase, bool errorFlash) {
  if (phase == P_WIN) return E_DYING;
  if (phase == P_LOSE) return E_ESCAPED;
  if (phase == P_TWIST || phase == P_FAKECALL || errorFlash) return E_ANGRY;
  int j = gameOf(phase);
  if (j >= 7) return E_SECOND;   // after the twist: the second eye is there (J9 approach, J10 fused via EyeShape SH_TWIN)
  if (j >= 4) return E_WATCH;
  return E_CALM;
}

// ---------------------------------------------------------------- RNG (mulberry32, same as js / EntiteGame.h)
struct Rng {
  uint32_t a; explicit Rng(uint32_t s) : a(s) {}
  double next() { a += 0x6d2b79f5u; uint32_t t = (a ^ (a >> 15)) * (1u | a); t = (t + ((t ^ (t >> 7)) * (61u | t))) ^ t; return (double)(t ^ (t >> 14)) / 4294967296.0; }
  int i(int n) { return (int)floor(next() * n); }
  template <class T> void shuffle(T *v, int n) { for (int k = n - 1; k > 0; k--) { int j = i(k + 1); T x = v[k]; v[k] = v[j]; v[j] = x; } }
};

// ---------------------------------------------------------------- maze N×N (J4, 7×7)
static const int8_t DX[4] = {0, 1, 0, -1}, DY[4] = {-1, 0, 1, 0};   // up right down left
static const uint8_t WBIT[4] = {1, 2, 4, 8}, WOPP[4] = {4, 8, 1, 2};
struct Maze {
  int n = 7; uint8_t w[7][7]; int sx = 0, sy = 6, gx = 6, gy = 0;
  bool can(int x, int y, int d) const { int nx = x + DX[d], ny = y + DY[d]; return nx >= 0 && ny >= 0 && nx < n && ny < n && !(w[y][x] & WBIT[d]); }
  int pathLen() const {   // BFS start -> goal, -1 = unreachable
    int dist[49]; for (int i = 0; i < 49; i++) dist[i] = -1; int q[49], h = 0, t = 0; q[t++] = sy * n + sx; dist[sy * n + sx] = 0;
    while (h < t) { int c = q[h++], x = c % n, y = c / n; for (int d = 0; d < 4; d++) if (can(x, y, d)) { int k = (y + DY[d]) * n + x + DX[d]; if (dist[k] < 0) { dist[k] = dist[c] + 1; q[t++] = k; } } }
    return dist[gy * n + gx];
  }
};
static inline Maze makeMaze(int n, Rng &r) {
  Maze m; m.n = n; for (int y = 0; y < n; y++) for (int x = 0; x < n; x++) m.w[y][x] = 15;
  bool seen[7][7] = {{false}}; int stx[49], sty[49], sp = 0; stx[sp] = 0; sty[sp++] = n - 1; seen[n - 1][0] = true;
  while (sp) {
    int x = stx[sp - 1], y = sty[sp - 1], opt[4], no = 0;
    for (int d = 0; d < 4; d++) { int nx = x + DX[d], ny = y + DY[d]; if (nx >= 0 && ny >= 0 && nx < n && ny < n && !seen[ny][nx]) opt[no++] = d; }
    if (!no) { sp--; continue; }
    int d = opt[r.i(no)]; int nx = x + DX[d], ny = y + DY[d];
    m.w[y][x] &= ~WBIT[d]; m.w[ny][nx] &= ~WOPP[d]; seen[ny][nx] = true; stx[sp] = nx; sty[sp++] = ny;
  }
  m.sx = 0; m.sy = n - 1; m.gx = n - 1; m.gy = 0; return m;
}
// 8-direction gaze from (x,y) toward the hatch: 0 = up, 1 = up-right ... 7 = up-left; 255 = on it
static inline uint8_t gaze8(int x, int y, int gx, int gy) {
  int dx = gx - x, dy = gy - y; if (!dx && !dy) return 255;
  double a = atan2((double)dx, (double)-dy);   // 0 = up, clockwise
  int k = (int)lround(a / (M_PI / 4)); return (uint8_t)((k % 8 + 8) % 8);
}
static inline void gazeVec(uint8_t g8, int8_t &gxOut, int8_t &gyOut, int mag = 100) {
  static const int8_t VX[8] = {0, 71, 100, 71, 0, -71, -100, -71}, VY[8] = {-100, -71, 0, 71, 100, 71, 0, -71};
  if (g8 > 7) { gxOut = gyOut = 0; return; } gxOut = (int8_t)(VX[g8] * mag / 100); gyOut = (int8_t)(VY[g8] * mag / 100);
}

// ---------------------------------------------------------------- run (one game = one seed)
struct Run {
  uint32_t seed = 0;
  // J1 The Cradle
  char word1[6] = "OCEAN"; uint8_t j1order[5];      // display order of the letter indexes (knob/bar = letter index)
  // J2 The Lines: lit white LEDs on bar b = port number (1..5) whose cable goes in jack b
  uint8_t j2port[5];                                // j2port[bar] = port index 0..4
  // J3 Sonar: two rounds of 4 pings (bar 0..4); round 1 lit, round 2 dark
  uint8_t j3seq[2][4];
  // J4 The Wreck
  Maze maze;
  // J5 Reactor Heart: 4 colours of 5 (one absent); blink counts 1..9; bar shown for each colour (shuffled)
  uint8_t j5absent; uint8_t j5count[5]; uint8_t j5bar[5]; uint8_t j5playOrder[4]; char code5[5];
  // J6 Source Code: target word, the 3 tuned columns, the 2 hole columns
  char word6[6] = "ROGUE"; uint8_t j6holes[2] = {1, 4};
  // J7 Radio Silence: 5 pings = unplug order (bar index)
  uint8_t j7seq[5];
  // J8 The Cross Key: rotation periods (ms) for the 3 turns
  uint16_t j8period[3] = {4000, 3000, 2200};
  // fragments 1..4 (J2 violet, J4 blue, J6 green, J8 red)
  uint8_t frag[4];
  // J9 True Numbers: fake yellow digit, slot order of the 5 digits on CYD 2, bar colour order of the code
  uint8_t fake9; uint8_t j9slot[5]; uint8_t j9barCol[4]; char code9[5];
  // J10 Transmission
  char word10[6] = "EUGOR";
};
static inline Run makeRun(uint32_t seed) {
  Run R; R.seed = seed; Rng r(seed);
  for (int i = 0; i < 5; i++) R.j1order[i] = i;
  do { r.shuffle(R.j1order, 5); } while (R.j1order[0] == 0 && R.j1order[1] == 1);   // never starts "O, C"
  for (int i = 0; i < 5; i++) R.j2port[i] = i;
  do { r.shuffle(R.j2port, 5); } while (R.j2port[0] == 0 && R.j2port[1] == 1 && R.j2port[2] == 2);
  for (int k = 0; k < 2; k++) for (int i = 0; i < 4; i++) { uint8_t b; do { b = r.i(5); } while (i && b == R.j3seq[k][i - 1]); R.j3seq[k][i] = b; }
  R.maze = makeMaze(7, r);
  R.j5absent = r.i(5);
  for (int c = 0; c < 5; c++) R.j5count[c] = c == R.j5absent ? 0 : 1 + r.i(9);
  uint8_t bars[5] = {0, 1, 2, 3, 4}; r.shuffle(bars, 5);
  for (int c = 0; c < 5; c++) R.j5bar[c] = bars[c];
  { int k = 0; uint8_t cols[4]; for (int c = 0; c < 5; c++) if (c != R.j5absent) cols[k++] = c; r.shuffle(cols, 4); for (int i = 0; i < 4; i++) R.j5playOrder[i] = cols[i]; }
  { int k = 0; for (int c = 0; c < 5; c++) if (c != R.j5absent) R.code5[k++] = '0' + R.j5count[c]; R.code5[4] = 0; }   // port order: black blue green red yellow
  for (int i = 0; i < 5; i++) R.j7seq[i] = i;
  r.shuffle(R.j7seq, 5);
  for (int i = 0; i < 4; i++) R.frag[i] = r.i(10);
  do { R.fake9 = r.i(10); } while (R.fake9 == R.frag[0] || R.fake9 == R.frag[1] || R.fake9 == R.frag[2] || R.fake9 == R.frag[3]);
  for (int i = 0; i < 5; i++) R.j9slot[i] = i; r.shuffle(R.j9slot, 5);   // j9slot[pos] = 0..3 fragment, 4 = fake
  uint8_t bc[4] = {C_VIOLET, C_BLUE, C_GREEN, C_RED};
  do { r.shuffle(bc, 4); } while (bc[0] == C_VIOLET && bc[1] == C_BLUE && bc[2] == C_GREEN);
  for (int i = 0; i < 4; i++) { R.j9barCol[i] = bc[i]; R.code9[i] = '0' + R.frag[bc[i]]; }   // fragment k has colour k
  R.code9[4] = 0;
  return R;
}

// ---------------------------------------------------------------- knobs (KY-040 have no absolute position: calibration "all on A")
struct Knobs {
  int pos[5] = {0, 0, 0, 0, 0};
  void calibrateAllA() { for (int i = 0; i < 5; i++) pos[i] = 0; }
  void turn(int k, int d) { pos[k] = ((pos[k] + d) % DETENTS + DETENTS) % DETENTS; }
  char letter(int k) const { return RING[pos[k]]; }
  int matches(const char *w) const { int n = 0; for (int i = 0; i < 5; i++) n += RING[pos[i]] == w[i]; return n; }
  uint8_t okMask(const char *w) const { uint8_t m = 0; for (int i = 0; i < 5; i++) if (RING[pos[i]] == w[i]) m |= 1 << i; return m; }
};

// ---------------------------------------------------------------- J1 The Cradle
// The eye shows one big letter at a time (shuffled); while it shows, only bar n is lit = the knob for that letter.
struct CradleCore {
  int shown = 0; uint32_t t0 = 0; static const uint32_t PER_MS = 2200;   // letter on screen 1.6 s + 0.6 s gap
  uint8_t lastMask = 0; int tries = 0;
  void begin(uint32_t now) { t0 = now; shown = 0; lastMask = 0; tries = 0; }
  // current letter index (0..4) being shown, -1 in the gap
  int current(const Run &R, uint32_t now) const { uint32_t t = (now - t0) % (5 * PER_MS); int k = t / PER_MS; return (t % PER_MS) < 1600 ? R.j1order[k] : -1; }
  enum Res : uint8_t { OK, WRONG };
  Res validate(const Run &R, const Knobs &kn) { tries++; lastMask = kn.okMask(R.word1); return lastMask == 0x1F ? OK : WRONG; }
};

// ---------------------------------------------------------------- J2 The Lines
// plug[port] = jack 0..4 where the cable from port Bn is, -1 out, -2 ambiguous (EntitePuzzles PlugTracker)
struct LinesCore {
  uint8_t okMask = 0; int8_t wrongJack = -1;
  enum Ev : uint8_t { NONE, PROGRESS, WRONG, SOLVED };
  Ev update(const Run &R, const int8_t plug[5]) {
    uint8_t m = 0; int8_t wrong = -1;
    for (int b = 0; b < 5; b++) for (int p = 0; p < 5; p++) if (plug[p] == b) { if (R.j2port[b] == p) m |= 1 << b; else wrong = b; }
    Ev e = NONE;
    if (m == 0x1F) e = SOLVED;
    else if (wrong >= 0 && wrong != wrongJack) e = WRONG;
    else if (m != okMask) e = PROGRESS;
    okMask = m; wrongJack = wrong; return e;
  }
};

// ---------------------------------------------------------------- J3 Sonar (knob buttons = notes)
struct SonarCore {
  int round = 0, idx = 0; bool playing = false; uint32_t t0 = 0; static const uint32_t PING_MS = 700, GAP_MS = 350;
  enum Ev : uint8_t { NONE, NOTE_OK, ROUND_DONE, SOLVED, WRONG };
  void begin(uint32_t now) { round = 0; startRound(now); }
  void startRound(uint32_t now) { idx = 0; playing = true; t0 = now; }
  // ping being played now (bar), -1 = none; playing ends after 4 pings
  int pingNow(const Run &R, uint32_t now) { if (!playing || (int32_t)(now - t0) < 0) return -1; uint32_t t = now - t0, per = PING_MS + GAP_MS; int k = t / per; if (k >= 4) { playing = false; return -1; } return (t % per) < PING_MS ? R.j3seq[round][k] : -1; }
  bool lit() const { return round == 0; }
  Ev press(const Run &R, int bar, uint32_t now) {
    if (playing) return NONE;
    if (R.j3seq[round][idx] != bar) { startRound(now + 900); return WRONG; }   // low beep, same round replays
    if (++idx < 4) return NOTE_OK;
    if (round == 0) { round = 1; startRound(now + 1500); return ROUND_DONE; }
    return SOLVED;
  }
};

// ---------------------------------------------------------------- J4 The Wreck
struct WreckCore {
  int x = 0, y = 6, flashes = 2; uint32_t mapUntil = 0;
  void begin(const Run &R) { x = R.maze.sx; y = R.maze.sy; flashes = 2; mapUntil = 0; }
  bool move(const Run &R, int d) { if (!R.maze.can(x, y, d)) return false; x += DX[d]; y += DY[d]; return true; }
  bool done(const Run &R) const { return x == R.maze.gx && y == R.maze.gy; }
  bool flash(uint32_t now, uint32_t ms = 1000) { if (flashes <= 0 || now < mapUntil) return false; flashes--; mapUntil = now + ms; return true; }
  uint8_t gaze(const Run &R) const { return gaze8(x, y, R.maze.gx, R.maze.gy); }
};

// ---------------------------------------------------------------- keypad code (J5, J9): 4 digits then '#', '*' clears
struct Code4 {
  char typed[5] = ""; int n = 0; uint32_t lockUntil = 0;
  enum Res : uint8_t { NONE, LOCKED, DIGIT, CLEARED, RIGHT, WRONG };
  void clear() { n = 0; typed[0] = 0; }
  Res key(uint32_t now, char k, const char *want) {
    if (now < lockUntil) return LOCKED;
    if (k == '*') { clear(); return CLEARED; }
    if (k == '#') { if (n < 4) return NONE; bool ok = !strncmp(typed, want, 4); clear(); if (!ok) lockUntil = now + 3000; return ok ? RIGHT : WRONG; }
    if (k < '0' || k > '9' || n >= 4) return NONE;
    typed[n++] = k; typed[n] = 0; return DIGIT;
  }
};

// ---------------------------------------------------------------- J5 Reactor Heart: blink schedule
struct ReactorCore {
  uint32_t t0 = 0; static const uint32_t ON_MS = 260, OFF_MS = 340, BAR_GAP_MS = 1400, CYCLE_GAP_MS = 2600;
  void begin(uint32_t now) { t0 = now; }
  // returns bar lit now (0..4) and its colour, or -1
  int litBar(const Run &R, uint32_t now, uint8_t &col) const {
    uint32_t total = CYCLE_GAP_MS; for (int i = 0; i < 4; i++) total += R.j5count[R.j5playOrder[i]] * (ON_MS + OFF_MS) + BAR_GAP_MS;
    uint32_t t = (now - t0) % total;
    for (int i = 0; i < 4; i++) {
      uint8_t c = R.j5playOrder[i]; uint32_t len = R.j5count[c] * (ON_MS + OFF_MS);
      if (t < len) { col = c; return (t % (ON_MS + OFF_MS)) < ON_MS ? R.j5bar[c] : -1; }
      t -= len; if (t < BAR_GAP_MS) return -1; t -= BAR_GAP_MS;
    }
    return -1;
  }
};

// ---------------------------------------------------------------- J6 Source Code: 5 columns (EQ) on the eye
// Column k level 0..8: tuned columns rise as the knob nears its target letter; holes (no target) are noise only.
struct SourceCore {
  static int level(const Run &R, const Knobs &kn, int k) {
    if (k == R.j6holes[0] || k == R.j6holes[1]) return -1;   // noise column
    int t = ringIdx(R.word6[k]), d = abs(kn.pos[k] - t); if (d > DETENTS / 2) d = DETENTS - d;
    return d >= 8 ? 0 : 8 - d;
  }
  static int tuned(const Run &R, const Knobs &kn) { int n = 0; for (int k = 0; k < 5; k++) n += level(R, kn, k) == 8; return n; }
  static bool solved(const Run &R, const Knobs &kn) { return kn.matches(R.word6) == 5; }
};

// ---------------------------------------------------------------- J7 Radio Silence: unplug in ping order
struct SilenceCore {
  int idx = 0; bool needReplug = false; uint8_t cut = 0;   // cut = bars already cut in this attempt
  enum Ev : uint8_t { NONE, CUT_OK, WRONG, REARMED, SOLVED };
  void begin() { idx = 0; needReplug = false; cut = 0; }
  // home layout = J2 answer: cable from port j2port[b] sits in jack b
  static bool allHome(const Run &R, const int8_t plug[5]) { for (int b = 0; b < 5; b++) if (plug[R.j2port[b]] != b) return false; return true; }
  Ev update(const Run &R, const int8_t plug[5]) {
    if (needReplug) { if (allHome(R, plug)) { needReplug = false; idx = 0; cut = 0; return REARMED; } return NONE; }
    for (int b = 0; b < 5; b++) {
      bool out = plug[R.j2port[b]] != b; bool was = cut & (1 << b);
      if (out && !was) {
        if (R.j7seq[idx] == b) { cut |= 1 << b; if (++idx == 5) return SOLVED; return CUT_OK; }
        needReplug = true; return WRONG;
      }
      if (!out && was) { needReplug = true; return WRONG; }   // put a cut cable back: start again
    }
    return NONE;
  }
};

// ---------------------------------------------------------------- J8 The Cross Key
// Phase A: trace the cross on CYD 2 (one long vertical + one long horizontal stroke, any order).
// Phase B: two half-crosses turn in opposite directions with period P; they form a full cross at the top at t = k*P.
// Turn BOTH keys inside the window around a cross (and < 1 s apart). 3 turns, faster each time. Keys back upright between turns.
struct CrossCore {
  enum Ph : uint8_t { TRACE, SPIN, DONE };
  enum Ev : uint8_t { NONE, STROKE, TRACED, TURN_OK, TOO_EARLY, NOT_TOGETHER, SOLVED };
  Ph ph = TRACE; bool gotV = false, gotH = false; int turn = 0; uint32_t t0 = 0; uint32_t firstAt = 0; int firstKey = -1;
  bool waitUpright = false; uint16_t windowMs = 600; bool slow = false;
  void begin() { ph = TRACE; gotV = gotH = false; turn = 0; firstKey = -1; waitUpright = false; slow = false; }
  uint32_t period(const Run &R) const { uint32_t p = R.j8period[turn < 3 ? turn : 2]; return slow ? p * 3 / 2 : p; }
  Ev stroke(bool vertical, uint32_t now) {
    if (ph != TRACE) return NONE; (vertical ? gotV : gotH) = true;
    if (gotV && gotH) { ph = SPIN; t0 = now + 1500; return TRACED; } return STROKE;
  }
  // ms to the nearest full cross (signed: <0 = just after)
  int32_t toCross(const Run &R, uint32_t now) const { if ((int32_t)(now - t0) < 0) return (int32_t)(t0 - now); uint32_t P = period(R), t = (now - t0) % P; return t <= P / 2 ? -(int32_t)t : (int32_t)(P - t); }
  bool inWindow(const Run &R, uint32_t now) const { int32_t d = toCross(R, now); return (int32_t)(now - t0) >= 0 && abs(d) <= windowMs / 2; }
  // angle (deg, 0 = cross at the top) of half A (clockwise); half B = -angle
  float angle(const Run &R, uint32_t now) const { if ((int32_t)(now - t0) < 0) return 0; uint32_t P = period(R); return 360.0f * ((now - t0) % P) / P; }
  Ev key(const Run &R, int k, uint32_t now) {
    if (ph != SPIN || waitUpright) return NONE;
    if (firstKey < 0) {
      if (!inWindow(R, now)) { waitUpright = true; return TOO_EARLY; }
      firstKey = k; firstAt = now; return NONE;
    }
    if (k == firstKey) return NONE;
    firstKey = -1;
    if (now - firstAt > 1000) { waitUpright = true; return NOT_TOGETHER; }
    waitUpright = true;
    if (++turn >= 3) { ph = DONE; return SOLVED; }
    t0 = now + 2000; return TURN_OK;
  }
  void tick(uint32_t now, uint8_t locks) {   // locks: bit0 I, bit1 II (1 = turned)
    if (firstKey >= 0 && now - firstAt > 1000) { firstKey = -1; waitUpright = true; }
    if (waitUpright && (locks & 3) == 0) waitUpright = false;
  }
};

// ---------------------------------------------------------------- J9 True Numbers
struct TrueCore {
  enum Ph : uint8_t { FIND_FAKE, TYPE, DONE };
  Ph ph = FIND_FAKE; uint32_t typeT0 = 0; uint8_t barsOn = 0x0F; Code4 code;
  enum Ev : uint8_t { NONE, FAKE_GONE, REAL_TAPPED };
  void begin() { ph = FIND_FAKE; barsOn = 0x0F; code.clear(); code.lockUntil = 0; }
  Ev tapSlot(const Run &R, int slot, uint32_t now) {
    if (ph != FIND_FAKE || slot < 0 || slot > 4) return NONE;
    if (R.j9slot[slot] == 4) { ph = TYPE; typeT0 = now; barsOn = 0x0F; return FAKE_GONE; }
    return REAL_TAPPED;
  }
  void tick(uint32_t now) { if (ph != TYPE) return; int off = (now - typeT0) / 6000; barsOn = off >= 4 ? 0 : (uint8_t)(0x0F >> off); }   // one bar off every 6 s (bar 4 first)
  void relight(uint32_t now) { typeT0 = now; barsOn = 0x0F; }
};

// ---------------------------------------------------------------- J10 Transmission
struct TransmitCore {
  enum Ph : uint8_t { SPELL, HOLD, SEND, DONE };
  Ph ph = SPELL; bool holding = false;
  enum Ev : uint8_t { NONE, SPELL_OK, SPELL_WRONG, HOLD_OK, HOLD_LOST, WIN, TX_NOT_HOLDING };
  void begin() { ph = SPELL; holding = false; }
  Ev validate(const Run &R, const Knobs &kn) { if (ph != SPELL) return NONE; if (kn.matches(R.word10) == 5) { ph = HOLD; return SPELL_OK; } return SPELL_WRONG; }
  Ev hold(bool on) {
    holding = on;
    if (on && ph == HOLD) { ph = SEND; return HOLD_OK; }
    if (!on && ph == SEND) { ph = HOLD; return HOLD_LOST; }
    return NONE;
  }
  Ev transmit() { if (ph == SEND && holding) { ph = DONE; return WIN; } return TX_NOT_HOLDING; }
};

// ---------------------------------------------------------------- touch: calibration and gestures (CYD, landscape 320×240)
// 3-point calibration: screen points A(20,20) B(300,20) C(20,220). Detects swapped axes (the 2-point CAL could not).
struct TouchMap {
  float ax = 320.0f / 3500, bx = 0, cx = -300 * 320.0f / 3500, ay = 0, by = 240.0f / 3500, cy = -300 * 240.0f / 3500;   // x = ax*rx + bx*ry + cx
  void map(int rx, int ry, int &x, int &y) const {
    float fx = ax * rx + bx * ry + cx, fy = ay * rx + by * ry + cy;
    x = fx < 0 ? 0 : fx > 319 ? 319 : (int)fx; y = fy < 0 ? 0 : fy > 239 ? 239 : (int)fy;
  }
  // raw readings at A(20,20), B(300,20), C(20,220). Returns false if the points are degenerate.
  bool solve3(int rxa, int rya, int rxb, int ryb, int rxc, int ryc) {
    // screen = M * raw + t ; two equations per axis from (B-A) and (C-A)
    float d1x = rxb - rxa, d1y = ryb - rya, d2x = rxc - rxa, d2y = ryc - rya, det = d1x * d2y - d1y * d2x;
    if (fabsf(det) < 1000) return false;
    // x: dx(B-A)=280, dx(C-A)=0 ; y: dy(B-A)=0, dy(C-A)=200
    ax = (280 * d2y - 0 * d1y) / det; bx = (0 * d1x - 280 * d2x) / det;
    ay = (0 * d2y - 200 * d1y) / det; by = (200 * d1x - 0 * d2x) / det;
    cx = 20 - ax * rxa - bx * rya; cy = 20 - ay * rxa - by * rya; return true;
  }
  bool swapped() const { return fabsf(bx) > fabsf(ax); }
};
// Resistive touch flickers (light pressure = missing readings for ~50-150 ms): a press is "down" until no reading for DROP_MS.
struct Gesture {
  enum Kind : uint8_t { G_NONE = 0, G_TAP = 1, G_HOLD_START = 2, G_HOLD_END = 3, G_STROKE = 4, G_HINT = 5 };
  static const uint16_t DROP_MS = 200, HOLD_MS = 350, TAP_MAX_MS = 400, TAP_MAX_MOVE = 24;
  bool down = false; uint32_t tDown = 0, tLast = 0; int x0 = 0, y0 = 0, xl = 0, yl = 0, minX, maxX, minY, maxY; bool holdSent = false;
  // hold zone (pupil): only holds inside this circle count
  int hx = 160, hy = 120, hr = 0;
  struct Out { Kind k = G_NONE; int x = 0, y = 0; bool vertical = false; uint16_t len = 0; };
  static bool inHint(int x, int y) { return x >= 320 - 60 && y < 60; }   // "?" icon 48 px, top-right, generous hit box
  Out sample(bool touched, int x, int y, uint32_t now) {
    Out o;
    if (touched) {
      if (!down) { down = true; tDown = now; x0 = xl = x; y0 = yl = y; minX = maxX = x; minY = maxY = y; holdSent = false; }
      xl = x; yl = y; tLast = now; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (!holdSent && hr && now - tDown >= HOLD_MS && inCircle(x0, y0) && inCircle(x, y)) { holdSent = true; o.k = G_HOLD_START; o.x = x; o.y = y; }
      if (holdSent && hr && !inCircle(x, y)) { holdSent = false; o.k = G_HOLD_END; o.x = x; o.y = y; }
      return o;
    }
    if (!down || now - tLast < DROP_MS) return o;
    down = false; uint32_t dur = tLast - tDown; int w = maxX - minX, h = maxY - minY;
    if (holdSent) { holdSent = false; o.k = G_HOLD_END; o.x = xl; o.y = yl; return o; }
    if (dur <= TAP_MAX_MS && w <= TAP_MAX_MOVE && h <= TAP_MAX_MOVE) { o.k = inHint(x0, y0) ? G_HINT : G_TAP; o.x = x0; o.y = y0; return o; }
    // stroke: long and straight. vertical: h >= 60 % of 240 and w <= h/3 ; horizontal: w >= 60 % of 320 and h <= w/3
    if (h >= 144 && w * 3 <= h) { o.k = G_STROKE; o.vertical = true; o.len = h; o.x = (minX + maxX) / 2; o.y = (minY + maxY) / 2; }
    else if (w >= 192 && h * 3 <= w) { o.k = G_STROKE; o.vertical = false; o.len = w; o.x = (minX + maxX) / 2; o.y = (minY + maxY) / 2; }
    return o;
  }
  bool inCircle(int x, int y) const { int dx = x - hx, dy = y - hy; return dx * dx + dy * dy <= hr * hr; }
};

// ---------------------------------------------------------------- CYD 2 layouts shared by CYD 2 (draw) and hub (hit test)
struct Rect { int x, y, w, h; bool in(int px, int py) const { return px >= x && py >= y && px < x + w && py < y + h; } };
static inline Rect digitSlot(int i) { return Rect{14 + i * 60, 70, 52, 90}; }          // J9: 5 digits ~60 px wide, centred band
static inline int digitSlotAt(int x, int y) { for (int i = 0; i < 5; i++) { Rect r = digitSlot(i); r.x -= 4; r.w += 8; if (r.in(x, y)) return i; } return -1; }
static inline Rect hintIcon() { return Rect{320 - 52, 4, 48, 48}; }
static const int PUPIL_X = 160, PUPIL_Y = 128, PUPIL_R = 44;                             // J10 hold target (~80 px)

// end screen: "6:42" from seconds used
static inline void fmtTime(int s, char out[6]) { if (s < 0) s = 0; if (s > 5999) s = 5999; snprintf(out, 6, "%d:%02d", s / 60, s % 60); }

}  // namespace v09
