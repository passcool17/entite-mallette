// Native tests for EntiteV09.h (Entité v0.9 cores, gestures, touch map). g++ -std=c++17 -I../libraries/EntiteV09/src test_v09.cpp
#include "EntiteV09.h"
#include <cstdio>
#include <random>
using namespace v09;
static int checks = 0, fails = 0;
#define CHECK(c, ...) do { checks++; if (!(c)) { fails++; if (fails < 30) { printf("  FAIL %s:%d: ", __FILE__, __LINE__); printf(__VA_ARGS__); printf("\n"); } } } while (0)

static void testRun(uint32_t s) {
  Run R = makeRun(s);
  for (int i = 0; i < 5; i++) { CHECK(ringIdx(R.word1[i]) >= 0, "J1 letter"); CHECK(ringIdx(R.word6[i]) >= 0, "J6 letter"); CHECK(ringIdx(R.word10[i]) >= 0, "J10 letter"); }
  for (int i = 0; i < 5; i++) CHECK(R.word10[i] == R.word6[4 - i], "J10 = J6 reversed");
  int seen = 0; for (int i = 0; i < 5; i++) seen |= 1 << R.j1order[i]; CHECK(seen == 31, "J1 order perm");
  seen = 0; for (int i = 0; i < 5; i++) seen |= 1 << R.j2port[i]; CHECK(seen == 31, "J2 perm");
  seen = 0; for (int i = 0; i < 5; i++) seen |= 1 << R.j7seq[i]; CHECK(seen == 31, "J7 perm (5 different notes)");
  for (int k = 0; k < 2; k++) for (int i = 1; i < 4; i++) CHECK(R.j3seq[k][i] != R.j3seq[k][i - 1], "J3 no repeat");
  // maze: perfect (every cell reachable), hatch far enough
  int pl = R.maze.pathLen(); CHECK(pl >= 12, "seed %u J4 path %d", s, pl);
  // J5
  CHECK(R.j5count[R.j5absent] == 0, "J5 absent"); int n = 0; for (int c = 0; c < 5; c++) if (c != R.j5absent) { CHECK(R.j5count[c] >= 1 && R.j5count[c] <= 9, "J5 count"); CHECK(R.code5[n] == '0' + R.j5count[c], "J5 code in port order"); n++; }
  seen = 0; for (int c = 0; c < 5; c++) seen |= 1 << R.j5bar[c]; CHECK(seen == 31, "J5 bars distinct");
  // J9
  for (int i = 0; i < 4; i++) CHECK(R.fake9 != R.frag[i], "J9 fake differs from every fragment");
  for (int i = 0; i < 4; i++) CHECK(R.code9[i] == '0' + R.frag[R.j9barCol[i]], "J9 code = fragments in bar colour order");
  seen = 0; for (int i = 0; i < 5; i++) seen |= 1 << R.j9slot[i]; CHECK(seen == 31, "J9 slots");
}

static void testCradle(const Run &R) {
  CradleCore c; c.begin(1000); bool shown[5] = {}; int barFor = -1;
  for (uint32_t t = 1000; t < 1000 + 5 * CradleCore::PER_MS; t += 50) { int k = c.current(R, t); if (k >= 0) shown[k] = true; (void)barFor; }
  for (int i = 0; i < 5; i++) CHECK(shown[i], "J1 every letter shown once per cycle");
  Knobs kn; for (int i = 0; i < 5; i++) kn.pos[i] = ringIdx(R.word1[i]); CHECK(c.validate(R, kn) == CradleCore::OK, "J1 ok");
  kn.turn(2, 1); CHECK(c.validate(R, kn) == CradleCore::WRONG && c.lastMask == (0x1F & ~4), "J1 wrong mask");
}

static void testLines(const Run &R, std::mt19937 &g) {
  LinesCore L; int8_t plug[5] = {-1, -1, -1, -1, -1}; int order[5] = {0, 1, 2, 3, 4};
  std::shuffle(order, order + 5, g); int solvedAt = -1, k = 0;
  for (int b : order) { plug[R.j2port[b]] = b; auto e = L.update(R, plug); k++; if (e == LinesCore::SOLVED) solvedAt = k; else CHECK(e == LinesCore::PROGRESS, "J2 progress"); }
  CHECK(solvedAt == 5, "J2 solved on the 5th cable");
  LinesCore L2; int8_t p2[5] = {-1, -1, -1, -1, -1}; int b = 0, wrongPort = (R.j2port[b] + 1) % 5; p2[wrongPort] = b;
  CHECK(L2.update(R, p2) == LinesCore::WRONG, "J2 wrong cable flagged");
  CHECK(L2.update(R, p2) == LinesCore::NONE, "J2 wrong only once");
}

static void testSonar(const Run &R) {
  SonarCore S; uint32_t t = 0; S.begin(t);
  CHECK(S.press(R, 0, t + 10) == SonarCore::NONE, "J3 press during playback ignored");
  for (int round = 0; round < 2; round++) {
    int heard[4], nh = 0, last = -1;
    for (int k = 0; k < 400 && S.playing; k++) { t += 20; int p = S.pingNow(R, t); if (p >= 0 && p != last) { if (nh < 4) heard[nh++] = p; } last = p; }
    CHECK(nh == 4, "J3 4 pings heard (round %d got %d)", round, nh);
    for (int i = 0; i < nh; i++) CHECK(heard[i] == R.j3seq[round][i], "J3 ping order");
    if (round == 0) { // a mistake replays the same round
      int wrong = (R.j3seq[0][0] + 1) % 5; CHECK(S.press(R, wrong, t) == SonarCore::WRONG && S.round == 0 && S.playing, "J3 wrong replays");
      for (int k = 0; k < 400 && S.playing; k++) { t += 20; S.pingNow(R, t); }
    }
    for (int i = 0; i < 4; i++) { auto e = S.press(R, R.j3seq[round][i], t); CHECK(e == (i < 3 ? SonarCore::NOTE_OK : round == 0 ? SonarCore::ROUND_DONE : SonarCore::SOLVED), "J3 press %d", i); }
    CHECK(S.lit() == (round == 0 ? false : false) || round == 0, "J3 round 2 dark");
  }
}

static void testWreck(const Run &R) {
  WreckCore W; W.begin(R); int steps = 0;
  // walk the BFS path, check the gaze always points toward the hatch (dot product > 0)
  while (!W.done(R) && steps < 60) {
    int8_t gx, gy; gazeVec(W.gaze(R), gx, gy); int dx = R.maze.gx - W.x, dy = R.maze.gy - W.y; CHECK(gx * dx + gy * dy > 0, "J4 gaze toward hatch");
    // greedy BFS step
    int best = -1, bestLen = 999; for (int d = 0; d < 4; d++) if (R.maze.can(W.x, W.y, d)) { Maze m = R.maze; m.sx = W.x + DX[d]; m.sy = W.y + DY[d]; int l = m.pathLen(); if (l >= 0 && l < bestLen) { bestLen = l; best = d; } }
    CHECK(best >= 0, "J4 move"); if (best < 0) break; W.move(R, best); steps++;
  }
  CHECK(W.done(R), "J4 hatch reached");
  CHECK(W.flash(0) && W.flash(5000) && !W.flash(10000), "J4 two map flashes max");
}

static void testReactor(const Run &R) {
  ReactorCore Rc; Rc.begin(0); int cnt[5] = {0}; int last = -1; uint8_t col = 0; int barOf[5]; for (int c = 0; c < 5; c++) barOf[c] = -1;
  uint32_t total = ReactorCore::CYCLE_GAP_MS; for (int i = 0; i < 4; i++) total += R.j5count[R.j5playOrder[i]] * (ReactorCore::ON_MS + ReactorCore::OFF_MS) + ReactorCore::BAR_GAP_MS;
  for (uint32_t t = 0; t < total; t += 10) { int b = Rc.litBar(R, t, col); if (b >= 0 && last < 0) { cnt[col]++; barOf[col] = b; } last = b; }
  for (int c = 0; c < 5; c++) { CHECK(cnt[c] == R.j5count[c], "J5 blinks colour %d: %d vs %d", c, cnt[c], R.j5count[c]); if (c != R.j5absent) CHECK(barOf[c] == R.j5bar[c], "J5 bar"); }
  Code4 k; uint32_t now = 0; for (int i = 0; i < 4; i++) k.key(now, R.code5[i], R.code5); CHECK(k.key(now, '#', R.code5) == Code4::RIGHT, "J5 code");
  for (int i = 0; i < 4; i++) k.key(now, '0', R.code5); bool wrong = strcmp(R.code5, "0000") != 0; if (wrong) { CHECK(k.key(now, '#', R.code5) == Code4::WRONG, "J5 wrong"); CHECK(k.key(now + 100, '1', R.code5) == Code4::LOCKED, "J5 lock 3 s"); CHECK(k.key(now + 3100, '1', R.code5) == Code4::DIGIT, "J5 unlock"); }
}

static void testSource(const Run &R) {
  Knobs kn; for (int k = 0; k < 5; k++) kn.pos[k] = ringIdx(R.word6[k]);
  for (int k = 0; k < 5; k++) CHECK(SourceCore::level(R, kn, k) == (k == R.j6holes[0] || k == R.j6holes[1] ? -1 : 8), "J6 level at target");
  CHECK(SourceCore::tuned(R, kn) == 3 && SourceCore::solved(R, kn), "J6 3 tuned + word");
  Knobs k2 = kn; k2.turn(0, 3); CHECK(SourceCore::level(R, k2, 0) == 5, "J6 level falls with distance");
  // the 3 tuned letters show R _ G U _
  CHECK(R.word6[0] == 'R' && R.word6[2] == 'G' && R.word6[3] == 'U', "J6 R_GU_");
}

static void testSilence(const Run &R) {
  SilenceCore S; S.begin(); int8_t plug[5]; for (int b = 0; b < 5; b++) plug[R.j2port[b]] = b;
  CHECK(SilenceCore::allHome(R, plug), "J7 starts from the J2 layout");
  // wrong first cut
  int wrongBar = R.j7seq[1]; plug[R.j2port[wrongBar]] = -1; CHECK(S.update(R, plug) == SilenceCore::WRONG, "J7 wrong cut");
  CHECK(S.update(R, plug) == SilenceCore::NONE, "J7 waits for replug"); plug[R.j2port[wrongBar]] = wrongBar; CHECK(S.update(R, plug) == SilenceCore::REARMED, "J7 rearmed");
  for (int i = 0; i < 5; i++) { int b = R.j7seq[i]; plug[R.j2port[b]] = -1; auto e = S.update(R, plug); CHECK(e == (i < 4 ? SilenceCore::CUT_OK : SilenceCore::SOLVED), "J7 cut %d", i); }
}

static void testCross(const Run &R) {
  CrossCore C; C.begin(); uint32_t t = 1000;
  CHECK(C.stroke(true, t) == CrossCore::STROKE, "J8 first stroke"); CHECK(C.stroke(true, t) == CrossCore::STROKE, "J8 same stroke again"); CHECK(C.stroke(false, t) == CrossCore::TRACED, "J8 traced");
  // too early: turn a key halfway between crosses
  uint32_t tc = C.t0 + C.period(R) / 2; CHECK(C.key(R, 0, tc) == CrossCore::TOO_EARLY, "J8 too early");
  C.tick(tc + 10, 1); CHECK(C.waitUpright, "J8 keys upright required"); C.tick(tc + 20, 0); CHECK(!C.waitUpright, "J8 upright ok");
  for (int turn = 0; turn < 3; turn++) {
    uint32_t P = C.period(R), base = C.t0; uint32_t cross = base + P * 2;
    CHECK(C.inWindow(R, cross) && C.inWindow(R, cross + 250) && !C.inWindow(R, cross + 400), "J8 window ±300 ms");
    CHECK(C.key(R, 0, cross - 200) == CrossCore::NONE, "J8 first key in window");
    auto e = C.key(R, 1, cross + 500); CHECK(e == (turn < 2 ? CrossCore::TURN_OK : CrossCore::SOLVED), "J8 turn %d", turn);
    C.tick(cross + 600, 3); C.tick(cross + 700, 0); CHECK(!C.waitUpright, "J8 reset");
    if (turn < 2) CHECK(C.period(R) < P, "J8 faster each turn");
  }
  CrossCore D; D.begin(); D.stroke(true, 0); D.stroke(false, 0); uint32_t cr = D.t0 + D.period(R);
  D.key(R, 0, cr); CHECK(D.key(R, 1, cr + 1200) == CrossCore::NOT_TOGETHER, "J8 > 1 s apart");
}

static void testTrue(const Run &R) {
  TrueCore T; T.begin(); int fakeSlot = -1; for (int i = 0; i < 5; i++) if (R.j9slot[i] == 4) fakeSlot = i;
  CHECK(T.tapSlot(R, (fakeSlot + 1) % 5, 0) == TrueCore::REAL_TAPPED, "J9 real tapped");
  CHECK(T.tapSlot(R, fakeSlot, 100) == TrueCore::FAKE_GONE && T.ph == TrueCore::TYPE, "J9 fake gone");
  T.tick(100 + 6100); CHECK(T.barsOn == 0x07, "J9 one bar off after 6 s"); T.tick(100 + 30000); CHECK(T.barsOn == 0, "J9 all off");
  T.relight(40000); CHECK(T.barsOn == 0x0F, "J9 hint 2 relights");
  for (int i = 0; i < 4; i++) T.code.key(50000, R.code9[i], R.code9); CHECK(T.code.key(50000, '#', R.code9) == Code4::RIGHT, "J9 code");
  // touch layout: every slot centre hits its own slot, slots don't overlap
  for (int i = 0; i < 5; i++) { Rect r = digitSlot(i); CHECK(digitSlotAt(r.x + r.w / 2, r.y + r.h / 2) == i, "J9 hit"); CHECK(r.w >= 40 && r.h >= 40, "J9 target >= 40 px"); CHECK(r.x >= 0 && r.x + r.w <= 320, "J9 on screen"); }
}

static void testTransmit(const Run &R) {
  TransmitCore T; T.begin(); Knobs kn;
  CHECK(T.validate(R, kn) == TransmitCore::SPELL_WRONG, "J10 wrong word");
  for (int k = 0; k < 5; k++) kn.pos[k] = ringIdx(R.word10[k]); CHECK(T.validate(R, kn) == TransmitCore::SPELL_OK, "J10 EUGOR");
  CHECK(T.transmit() == TransmitCore::TX_NOT_HOLDING, "J10 TX before hold");
  CHECK(T.hold(true) == TransmitCore::HOLD_OK, "J10 hold"); CHECK(T.hold(false) == TransmitCore::HOLD_LOST && T.ph == TransmitCore::HOLD, "J10 release -> gesture 2");
  T.hold(true); CHECK(T.transmit() == TransmitCore::WIN, "J10 win");
}

// gestures with resistive-touch noise: jitter ±3 px (±9 px on holds), dropout bursts of 15-120 ms
static void testGestures(std::mt19937 &g) {
  std::uniform_int_distribution<int> j(-3, 3), drop(0, 9);
  for (int trial = 0; trial < 200; trial++) {
    Gesture G; uint32_t t = 0; int strokes = 0; bool vert = false; int other = 0;
    bool wantV = trial % 2; int n = 40;
    for (int i = 0; i <= n; i++) {
      int x = wantV ? 160 + j(g) : 40 + i * 240 / n + j(g), y = wantV ? 30 + i * 180 / n + j(g) : 120 + j(g);
      if (drop(g) == 0) { int burst = 1 + drop(g) % 8; for (int b = 0; b < burst; b++) { auto o = G.sample(false, 0, 0, t); if (o.k) other++; t += 15; } }   // dropout burst 15..120 ms
      auto o = G.sample(true, x, y, t); if (o.k == Gesture::G_STROKE) { strokes++; vert = o.vertical; } else if (o.k) other++;
      t += 15;
    }
    for (int i = 0; i < 20; i++) { auto o = G.sample(false, 0, 0, t); if (o.k == Gesture::G_STROKE) { strokes++; vert = o.vertical; } else if (o.k) other++; t += 20; }
    CHECK(strokes == 1 && other == 0 && vert == wantV, "stroke trial %d: strokes %d other %d", trial, strokes, other);
  }
  // tap and hint
  { Gesture G; uint32_t t = 0; int taps = 0, hints = 0; for (int i = 0; i < 8; i++) { auto o = G.sample(true, 100 + j(g), 100 + j(g), t); t += 15; (void)o; }
    for (int i = 0; i < 20; i++) { auto o = G.sample(false, 0, 0, t); t += 20; taps += o.k == Gesture::G_TAP; }
    for (int i = 0; i < 8; i++) { G.sample(true, 300, 20, t); t += 15; } for (int i = 0; i < 20; i++) { auto o = G.sample(false, 0, 0, t); t += 20; hints += o.k == Gesture::G_HINT; }
    CHECK(taps == 1 && hints == 1, "tap %d hint %d", taps, hints); }
  // hold on the pupil with flicker: exactly one start and one end
  for (int trial = 0; trial < 100; trial++) {
    Gesture G; G.hx = PUPIL_X; G.hy = PUPIL_Y; G.hr = PUPIL_R; uint32_t t = 0; int st = 0, en = 0;
    for (int i = 0; i < 200; i++) {
      if (drop(g) <= 1) { int burst = 1 + drop(g) % 8; for (int b = 0; b < burst; b++) { auto o = G.sample(false, 0, 0, t); st += o.k == Gesture::G_HOLD_START; en += o.k == Gesture::G_HOLD_END; t += 15; } }
      auto o = G.sample(true, PUPIL_X + j(g) * 3, PUPIL_Y + j(g) * 3, t); st += o.k == Gesture::G_HOLD_START; en += o.k == Gesture::G_HOLD_END; t += 15; }
    for (int i = 0; i < 20; i++) { auto o = G.sample(false, 0, 0, t); st += o.k == Gesture::G_HOLD_START; en += o.k == Gesture::G_HOLD_END; t += 20; }
    CHECK(st == 1 && en == 1, "hold trial %d: start %d end %d", trial, st, en);
  }
}

// 3-point touch calibration, incl. swapped and inverted axes (CYD touch rotation unknown until the bench)
static void testTouchMap() {
  struct Case { bool swap, invX, invY; } cases[] = {{false, false, false}, {true, false, false}, {false, true, false}, {true, true, true}, {false, false, true}};
  for (auto &c : cases) {
    auto raw = [&](int x, int y, int &rx, int &ry) { int ux = 300 + x * 3400 / 320, uy = 300 + y * 3400 / 240; if (c.invX) ux = 4000 - ux; if (c.invY) uy = 4000 - uy; rx = c.swap ? uy : ux; ry = c.swap ? ux : uy; };
    int a[2], b[2], d[2]; raw(20, 20, a[0], a[1]); raw(300, 20, b[0], b[1]); raw(20, 220, d[0], d[1]);
    TouchMap M; CHECK(M.solve3(a[0], a[1], b[0], b[1], d[0], d[1]), "touchmap solve"); CHECK(M.swapped() == c.swap, "touchmap swap detect");
    for (int x = 10; x < 320; x += 50) for (int y = 10; y < 240; y += 40) { int rx, ry, mx, my; raw(x, y, rx, ry); M.map(rx, ry, mx, my); CHECK(abs(mx - x) <= 2 && abs(my - y) <= 2, "touchmap (%d,%d)->(%d,%d)", x, y, mx, my); }
  }
}

void testEyeStates() {   // 6 states all reachable, one per stage of the story
  CHECK(eyeStateFor(P_BRIEF, false) == E_CALM && eyeStateFor(P_J3, false) == E_CALM, "calm");
  CHECK(eyeStateFor(P_J4, false) == E_WATCH && eyeStateFor(P_J6, false) == E_WATCH, "watch");
  CHECK(eyeStateFor(P_J2, true) == E_ANGRY && eyeStateFor(P_TWIST, false) == E_ANGRY && eyeStateFor(P_FAKECALL, false) == E_ANGRY, "angry");
  CHECK(eyeStateFor(P_J7, false) == E_SECOND && eyeStateFor(P_J10, false) == E_SECOND, "second eye");
  CHECK(eyeStateFor(P_WIN, false) == E_DYING && eyeStateFor(P_LOSE, false) == E_ESCAPED, "end states");
  for (int j = 1; j <= 10; j++) CHECK(gameOf(phaseOfGame(j)) == j, "phase <-> game");
}
int main() {
  std::mt19937 g(1234);
  int seeds = 0;
  for (uint32_t s = 1; s <= 500; s++) { testRun(s); Run R = makeRun(s); testCradle(R); testLines(R, g); testSonar(R); testWreck(R); testReactor(R); testSource(R); testSilence(R); testCross(R); testTrue(R); testTransmit(R); seeds++; }
  testGestures(g); testTouchMap(); testEyeStates();
  printf("[v09] %d seeds x 10 games + gestures (200 strokes, 100 holds with flicker) + touch map (5 axis cases)\n", seeds);
  printf("%s : %d checks, %d failures\n", fails ? "FAIL" : "OK", checks, fails);
  return fails ? 1 : 0;
}
