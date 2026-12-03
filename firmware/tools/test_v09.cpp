// Host tests of libraries/EntiteV09 (no board): puzzle invariants of the engine port over 5000 seeds (APP's checkPuzzles),
// CYD gestures with resistive flicker, 3-point touch calibration, mood -> eye look. Rules parity with APP: test_parity_v09.sh.
#include <EntiteV09.h>
#include <random>
#include <set>
using namespace v09;
static int checks = 0, fails = 0;
#define CHECK(c, ...) do { checks++; if (!(c)) { fails++; if (fails < 30) { printf("  FAIL %s:%d: ", __FILE__, __LINE__); printf(__VA_ARGS__); printf("\n"); } } } while (0)

static void testPuzzles(uint32_t s) {
  v09e::Puzzles P; CHECK(v09e::generate(s, P), "seed %u builds", s);
  bool idn = true; for (int i = 0; i < 5; i++) idn &= P.j1order[i] == i; CHECK(!idn, "J1 order shuffled");
  std::set<int> c2(P.j2counts, P.j2counts + 5); CHECK(c2.size() == 5 && *c2.begin() == 1 && *c2.rbegin() == 5, "J2 counts 1..5");
  CHECK(memcmp(P.j3rounds[0], P.j3rounds[1], sizeof P.j3rounds[0]), "J3 rounds differ");
  int d[49]; v09e::mazeDist(P.j4, P.j4.start, d); bool all = true; for (int c = 0; c < 49; c++) all &= d[c] >= 0;
  CHECK(all && d[P.j4.exit] >= 14 && P.j4.start == 42, "J4 perfect maze, path %d", d[P.j4.exit]);
  char c5[5]; v09e::j5CodeOf(P, c5); CHECK(strlen(c5) == 4 && P.j5counts[P.j5missing] == 0, "J5 code");
  std::set<int> fr(P.frags, P.frags + 5); CHECK(fr.size() == 5, "5 different digits (4 fragments + fake)");
  int fakes = 0; for (int i = 0; i < 5; i++) fakes += P.j9screen[i] == 4; CHECK(fakes == 1, "J9 one fake");
  idn = true; for (int i = 0; i < 4; i++) idn &= P.j9barCols[i] == i; CHECK(!idn, "J9 bar colours shuffled");
  idn = true; for (int i = 0; i < 5; i++) idn &= P.j7order[i] == i; CHECK(!idn, "J7 order shuffled");
}
static void testGestures(std::mt19937 &g) {
  std::uniform_int_distribution<int> j(-3, 3), drop(0, 9);
  // strokes with flicker: one STROKE, start and end points kept (the engine classifies with APP's thresholds)
  for (int trial = 0; trial < 200; trial++) {
    Gesture G; uint32_t t = 0; int strokes = 0, other = 0; Gesture::Out last; bool wantV = trial % 2; int n = 40;
    for (int i = 0; i <= n; i++) {
      int x = wantV ? 160 + j(g) : 40 + i * 240 / n + j(g), y = wantV ? 30 + i * 180 / n + j(g) : 120 + j(g);
      if (drop(g) == 0) { int burst = 1 + drop(g) % 8; for (int b = 0; b < burst; b++) { auto o = G.sample(false, 0, 0, t); if (o.k) other++; t += 15; } }
      auto o = G.sample(true, x, y, t); if (o.k) other++; t += 15;
    }
    for (int i = 0; i < 20; i++) { auto o = G.sample(false, 0, 0, t); if (o.k == Gesture::G_STROKE) { strokes++; last = o; } else if (o.k) other++; t += 20; }
    int dx = abs(last.x1 - last.x), dy = abs(last.y1 - last.y);
    CHECK(strokes == 1 && other == 0, "stroke trial %d: strokes %d other %d", trial, strokes, other);
    CHECK(wantV ? (dy >= 140 && dx <= 0.35 * dy) : (dx >= 180 && dy <= 0.35 * dx), "stroke %d passes APP's rule (dx %d dy %d)", trial, dx, dy);
  }
  { Gesture G; uint32_t t = 0; int taps = 0, hints = 0; for (int i = 0; i < 8; i++) { G.sample(true, 100 + j(g), 100 + j(g), t); t += 15; }
    for (int i = 0; i < 20; i++) { auto o = G.sample(false, 0, 0, t); t += 20; taps += o.k == Gesture::G_TAP; }
    for (int i = 0; i < 8; i++) { G.sample(true, 290, 30, t); t += 15; } for (int i = 0; i < 20; i++) { auto o = G.sample(false, 0, 0, t); t += 20; hints += o.k == Gesture::G_HINT; }
    CHECK(taps == 1 && hints == 1, "tap %d hint %d", taps, hints); }
  // hold on the pupil with flicker: starts at once (APP: TOUCH2_DOWN), exactly one start and one end
  for (int trial = 0; trial < 100; trial++) {
    Gesture G; G.hx = PUPIL_X; G.hy = PUPIL_Y; G.hr = PUPIL_R; uint32_t t = 0; int st = 0, en = 0, firstStart = -1;
    for (int i = 0; i < 200; i++) {
      if (i > 0 && drop(g) <= 1) { int burst = 1 + drop(g) % 8; for (int b = 0; b < burst; b++) { auto o = G.sample(false, 0, 0, t); st += o.k == Gesture::G_HOLD_START; en += o.k == Gesture::G_HOLD_END; t += 15; } }
      auto o = G.sample(true, PUPIL_X + j(g) * 3, PUPIL_Y + j(g) * 3, t); if (o.k == Gesture::G_HOLD_START && firstStart < 0) firstStart = i; st += o.k == Gesture::G_HOLD_START; en += o.k == Gesture::G_HOLD_END; t += 15; }
    for (int i = 0; i < 20; i++) { auto o = G.sample(false, 0, 0, t); st += o.k == Gesture::G_HOLD_START; en += o.k == Gesture::G_HOLD_END; t += 20; }
    CHECK(st == 1 && en == 1 && firstStart == 0, "hold trial %d: start %d (at %d) end %d", trial, st, firstStart, en);
  }
  // layouts = APP's hit boxes
  CHECK(digitSlotAt(2 + 64 * 3 + 30, 120) == 3 && digitSlotAt(1, 120) == -1 && digitSlot(4).x == 258 && digitSlot(4).w == 60, "J9 rects");
  CHECK(hintIcon().x == 256 && hintIcon().w == 64 && hintIcon().h == 64 && Gesture::inHint(300, 40) && Gesture::inHint(256, 0) && !Gesture::inHint(255, 10), "hint rect 256,0 64x64");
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

static bool sameLed(RgbLed a, bool r, bool g, bool b) { return a.r == r && a.g == g && a.b == b; }
static bool ledEq(RgbLed a, RgbLed b) { return a.r == b.r && a.g == b.g && a.b == b.b; }
static void testEye() {
  CHECK(eyeStateOfMood(v09e::MOOD_IDLE, false) == E_CALM && eyeStateOfMood(v09e::MOOD_WATCHING, false) == E_WATCH && eyeStateOfMood(v09e::MOOD_WATCHING, true) == E_SECOND, "calm / watch / second");
  CHECK(eyeStateOfMood(v09e::MOOD_ANGRY, true) == E_ANGRY && eyeStateOfMood(v09e::MOOD_DEFUSED, false) == E_DYING && eyeStateOfMood(v09e::MOOD_BOOM, false) == E_ESCAPED, "angry / dying / escaped");
  // C23.jeux (composants-v08-habillage.json): éteint au calme, bleu aux aguets, rouge en colère, sarcelle à la victoire
  CHECK(sameLed(rgbOfEyeState(E_CALM),    0, 0, 0), "C23 calm = off");
  CHECK(sameLed(rgbOfEyeState(E_WATCH),   0, 0, 1), "C23 watching = blue");
  CHECK(sameLed(rgbOfEyeState(E_SECOND),  0, 0, 1), "C23 second eye (aguets) = blue");
  CHECK(sameLed(rgbOfEyeState(E_ANGRY),   1, 0, 0), "C23 angry = red");
  CHECK(sameLed(rgbOfEyeState(E_ESCAPED), 1, 0, 0), "C23 escaped / lost = red");
  CHECK(sameLed(rgbOfEyeState(E_DYING),   0, 1, 1), "C23 win = teal (G+B)");
  // C23.habillage: blue blink if the hub is missing, top priority — overrides any mood, both half-periods
  for (uint8_t st = 0; st < 6; st++) {
    CHECK(sameLed(rgbBoardLed(false, RGB_BLINK_MS, (EyeState)st), 0, 0, 1), "hub missing, blink on, overrides mood %d", st);
    CHECK(sameLed(rgbBoardLed(false, 0, (EyeState)st), 0, 0, 0), "hub missing, blink off, overrides mood %d", st);
    CHECK(ledEq(rgbBoardLed(true, 99999, (EyeState)st), rgbOfEyeState((EyeState)st)), "hub present: mood %d colour", st);
  }
}
int main() {
  std::mt19937 g(1234);
  for (uint32_t s = 0; s < 5000; s++) testPuzzles(s);
  for (uint32_t s : {0xFFFFFFFFu, 0x80000000u, 123456789u}) testPuzzles(s);
  testGestures(g); testTouchMap(); testEye();
  printf("[v09] puzzles 5003 seeds + gestures (200 strokes, 100 holds with flicker) + touch map (5 axis cases) + eye looks + C23 RGB moods / hub-missing blink\n");
  printf("%s : %d checks, %d failures\n", fails ? "FAIL" : "OK", checks, fails);
  return fails ? 1 : 0;
}
