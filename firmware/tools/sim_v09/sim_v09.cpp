// Host flow test of entite_hub/game09.h (the REAL hub glue, compiled against stubs) driving APP's engine port.
// Plays whole runs through the HARDWARE paths only (2nd S3 packets, knobs, joystick, CYD 2 gestures, levers, locks):
// brief, ARM, calibration E5, J1..J10, twist, fake call, win; plus mistakes / hints, J8 shake rule, clock 12:00, lose.
// Every voice line lasts voiceMs here (stub): real line lengths are NOT tested.
#include "Arduino.h"
#include "WiFi.h"
#include "esp_now.h"
uint32_t fakeNow = 1000; SerialStub Serial; WiFiStub WiFi; std::vector<SentPkt> sent;
#include "game09.h"
enl::Link L;
using namespace v09e;
static int checks = 0, fails = 0;
#define CHECK(c, ...) do { checks++; if (!(c)) { fails++; if (fails < 40) { printf("  FAIL %s:%d (seed %u): ", __FILE__, __LINE__, g.seed); printf(__VA_ARGS__); printf("\n"); } } } while (0)

enl::S3bIn in = {}; uint8_t keySeq = 0;
void push() { onS3bIn(in); }
void tick(uint32_t ms) { for (uint32_t t = 0; t < ms; t += 10) { fakeNow += 10; gameTick(); if (fakeNow % 50 == 0) { renderLeds(); renderTm(); sendEye(); } if (fakeNow % 100 == 0) { sendCyd2(); if (sent.size() > 4000) sent.erase(sent.begin(), sent.begin() + 2000); } } }
void key(char k) { for (int i = 0; i < 3; i++) in.keys[i] = in.keys[i + 1]; in.keys[3] = k; in.keySeq = ++keySeq; push(); tick(30); }
void keys(const char *s) { while (*s) key(*s++); }
void press(int k) { btnEnc[k].pressed = true; tick(20); }
void turnTo(const char *w) { for (int i = 0; i < 5; i++) { int want = strchr(ALPHA, w[i]) - ALPHA; int d = (want - E.enc[i] + 20) % 20; encQ[i] = d > 10 ? d - 20 : d; } tick(20); }
void lever(int bit, bool up) { if (up) in.levers |= bit; else in.levers &= ~bit; push(); tick(20); }
void locks(uint8_t m) { in.locks = m; push(); }
uint8_t tseq = 0;
void touch(uint8_t kind, int x, int y, int x1 = -1, int y1 = -1) { enl::Touch9 t = {kind, ++tseq, {0, 0}, (int16_t)x, (int16_t)y, (int16_t)(x1 < 0 ? x : x1), (int16_t)(y1 < 0 ? y : y1)}; for (int i = 0; i < 3; i++) onTouch9(enl::CYD2, t); }
void hint() { touch(enl::T_HINT, 290, 30); }
void plugAll() { for (int j = 0; j < 5; j++) in.plug[E.P.j2counts[j] - 1] = j; push(); }   // plug[port] = jack
bool sentServo(int trap, int act) { for (auto &p : sent) if (p.type == enl::S3B_CMD) { enl::S3bCmd c; memcpy(&c, p.data.data(), sizeof c); if (c.trap == trap && c.act == act) return true; } return false; }
int countServo(int act) { int n = 0; for (auto &p : sent) if (p.type == enl::S3B_CMD) { enl::S3bCmd c; memcpy(&c, p.data.data(), sizeof c); n += c.act == act; } return n; }
bool inPlay(int gm) { return E.game == gm && E.stage == ST_PLAY && E.phase == PH_PLAY; }
bool waitFor(std::function<bool()> f, uint32_t maxMs = 60000) { for (uint32_t t = 0; t < maxMs && !f(); t += 10) tick(10); return f(); }
bool saidHas(const char *id) { return std::find(said.begin(), said.end(), id) != said.end(); }
enl::Cyd2v9 lastCyd2() { enl::Cyd2v9 c = {}; for (int i = (int)sent.size() - 1; i >= 0; i--) if (sent[i].type == enl::CYD2_V9) { memcpy(&c, sent[i].data.data(), sizeof c); break; } return c; }
enl::Eye9 lastEye() { enl::Eye9 e = {}; for (int i = (int)sent.size() - 1; i >= 0; i--) if (sent[i].type == enl::EYE9) { memcpy(&e, sent[i].data.data(), sizeof e); break; } return e; }
std::vector<int> mazePath(const Maze &m) {
  int d[49]; mazeDist(m, m.exit, d); std::vector<int> out; int c = m.start;
  while (c != m.exit) for (int k = 0; k < 4; k++) { int n = mazeMove(m, c, k); if (n >= 0 && d[n] == d[c] - 1) { out.push_back(k); c = n; break; } }
  return out;
}

void boot(uint32_t seed) {
  in = {}; for (int b = 0; b < 5; b++) in.plug[b] = -1; in.bootId = seed; keySeq = 0; s3b = S3bView(); sent.clear(); said.clear(); voiceBusyUntil = 0;
  push(); startRun(seed); tick(150);
}

// one full winning run; mistakes = one error and hints per game
void playRun(uint32_t seed, bool mistakes, bool shake) {
  boot(seed); E.C.J8_MISS_SHAKE = shake;
  CHECK(E.phase == PH_IDLE && tmShown == 720, "idle shows 12:00 (%d)", tmShown);
  CHECK(lastCyd2().view == enl::V_ARM, "start screen");
  touch(enl::T_TAP, 160, 120); CHECK(saidHas("brief"), "CYD 2 tap = START, brief");
  tick(2000); CHECK(tmShown == 720, "clock stopped before ARM");
  if (voiceMs && voiceMs <= 400) CHECK(saidHas("armCue"), "armCue after the brief ends, clock still stopped");
  if (mistakes) { lever(2, true); lever(2, false); CHECK(E.penalty == 0, "TRANSMIT before ARM: no penalty"); }
  lever(1, true); CHECK(E.phase == PH_PLAY && E.game == G_CAL && saidHas("arm") && saidHas("calib"), "ARM -> calibration (arm + calib lines)");
  long t0 = E.timeLeftMs(nowMs()); tick(200); CHECK(E.timeLeftMs(nowMs()) < t0 && !audioIdle(), "clock runs while the arm line plays (narration included)");
  encQ[0] = 7; encQ[3] = -4; tick(20); press(2); CHECK(E.game == G_CAL, "calibration: only E5 confirms");
  press(4); for (int i = 0; i < 5; i++) CHECK(E.enc[i] == 0, "calibration = all A");
  CHECK(waitFor([] { return inPlay(G_J1); }), "J1");
  if (mistakes) { press(4); tick(150); CHECK(lastCyd2().marks[0] == 2 && lastCyd2().marks[4] == 2, "J1 wrong word: red letters on CYD 2"); hint(); hint(); CHECK(E.hintsUsed == 2 && E.penalty == 15, "hints 0 + 15 s (%d)", E.penalty); }
  turnTo("OCEAN"); press(4); CHECK(E.stage == ST_AFTER, "J1 solved");
  CHECK(waitFor([] { return inPlay(G_J2); }), "J2");
  if (mistakes) { hint(); hint(); hint(); char want[16]; int j = 0; snprintf(want, sizeof want, "j2.h3-%d-%d", j + 1, E.P.j2counts[0]); CHECK(saidHas(want), "voice file with vars %s", want);
    in.plug[E.P.j2counts[0] % 5] = 0; push(); tick(100); in.plug[E.P.j2counts[0] % 5] = -1; push(); }
  plugAll(); tick(150); CHECK(lastCyd2().view == enl::V_FRAG, "fragment on CYD 2 (%d)", lastCyd2().view);
  CHECK(waitFor([] { return inPlay(G_J3); }), "J3");
  for (int r = 0; r < 2; r++) {
    CHECK(waitFor([r] { return E.g.sub == 1 && E.g.round == r; }), "J3 round %d input", r);
    if (mistakes && r == 0) { press((E.P.j3rounds[0][0] + 1) % 5); CHECK(waitFor([] { return E.g.sub == 1; }), "J3 replay"); }
    for (int i = 0; i < 4; i++) { press(E.P.j3rounds[r][i]); tick(100); }
  }
  CHECK(saidHas("j3.round2"), "J3 second round line");
  CHECK(waitFor([] { return inPlay(G_J4); }), "J4");
  if (mistakes) { btnJoy.pressed = true; tick(150); CHECK(lastCyd2().fog == 0 && E.penalty >= 5, "map flash -5 s"); }
  for (int d : mazePath(E.P.j4)) { joyQ = d; tick(30); }
  CHECK(waitFor([] { return inPlay(G_J5); }), "J5");
  char c5[5]; j5CodeOf(E.P, c5);
  if (mistakes) { keys(c5[0] == '1' ? "2222#" : "1111#"); CHECK(sentServo(0, enl::SV_SHAKE), "J5 wrong code: trap A (closed) shakes"); tick(3100); }
  keys(c5); key('#'); CHECK(sentServo(0, enl::SV_OPEN), "J5 opens trap A");
  CHECK(waitFor([] { return inPlay(G_J6); }), "J6");
  turnTo("ROGUE"); CHECK(E.stage == ST_AFTER && saidHas("twist") && E.eye2, "J6 solves on the ROGUE read, twist");
  CHECK(waitFor([] { return inPlay(G_J7); }), "J7");
  CHECK(waitFor([] { return E.g.sub == 2; }), "J7 pings then input");
  if (mistakes) { int wrong = E.P.j7order[1]; in.plug[E.P.j2counts[wrong] - 1] = -1; push(); CHECK(E.g.replug, "J7 wrong cut -> replug"); in.plug[E.P.j2counts[wrong] - 1] = wrong; push(); CHECK(!E.g.replug, "replugged"); }
  for (int i = 0; i < 5; i++) { int j = E.P.j7order[i]; in.plug[E.P.j2counts[j] - 1] = -1; push(); tick(50); }
  CHECK(sentServo(1, enl::SV_OPEN), "J7 opens trap B");
  CHECK(waitFor([] { return inPlay(G_CALL); }), "fake call");
  if (mistakes) { lever(2, true); lever(2, false); CHECK(saidHas("callTrap"), "pulled during the call"); }
  CHECK(waitFor([] { return inPlay(G_J8); }), "J8");
  touch(enl::T_STROKE, 160, 20, 200, 120); CHECK(!E.g.gotV && !E.g.gotH, "short / slanted stroke refused");
  touch(enl::T_STROKE, 160, 20, 160, 225); touch(enl::T_STROKE, 20, 120, 300, 120); CHECK(E.g.sub == 1 && saidHas("j8.core"), "cross traced");
  int closeBefore = countServo(enl::SV_CLOSE), shakeBefore = countServo(enl::SV_SHAKE);
  if (mistakes) {
    waitFor([] { return !E.crossAligned(nowMs()) && E.g.armed && nowMs() - E.g.phase0 > 500; });
    int pen = E.penalty; locks(3); tick(20); CHECK(E.penalty == pen + 5 && saidHas("j8.early"), "J8 early keys -5 s");
    CHECK(sentServo(0, enl::SV_WIGGLE_OPEN) == shake && sentServo(1, enl::SV_WIGGLE_OPEN) == shake, "J8 miss: wiggle around OPEN only if J8_MISS_SHAKE");
    locks(0); tick(50);
    CHECK(countServo(enl::SV_SHAKE) == shakeBefore && countServo(enl::SV_CLOSE) == closeBefore, "J8 miss never drives an open trap toward closed");
  }
  { bool on = false;
    for (int k = 0; k < 3 && E.game == G_J8; k++) {
      CHECK(waitFor([] { return E.g.sub == 1 && E.g.armed && nowMs() >= E.g.rearmAt && E.crossAligned(nowMs()); }, 20000), "J8 window %d", k);
      on = !on;
      if (on) { locks(1); tick(120); locks(3); tick(300); }
      else    { locks(2); tick(120); locks(0); tick(300); }
    }
  }
  CHECK(countServo(enl::SV_CLOSE) == closeBefore, "no trap driven toward closed at J8");
  CHECK(waitFor([] { return inPlay(G_J9); }), "J9");
  { int f = 0; for (int i = 0; i < 5; i++) if (E.P.j9screen[i] == 4) f = i; int r[4]; j9Rect(f, r);
    if (mistakes) { int t = (f + 1) % 5, rt[4]; j9Rect(t, rt); touch(enl::T_TAP, rt[0] + 30, rt[1] + 50); tick(150); CHECK(lastCyd2().marks[t] == 2, "true digit tapped: red"); }
    touch(enl::T_TAP, r[0] + 30, r[1] + 50); CHECK(E.g.sub == 1, "fake digit tapped"); tick(150); CHECK(lastCyd2().digit[f] == 0xFF, "fake gone on CYD 2"); }
  char c9[5]; j9CodeOf(E.P, c9); keys(c9); key('#');
  CHECK(waitFor([] { return inPlay(G_J10); }), "J10");
  turnTo("EUGOR"); press(4); CHECK(E.g.step == 1 && saidHas("j10.holdCue"), "J10 EUGOR");
  if (mistakes) { lever(2, true); lever(2, false); CHECK(saidHas("txTrap"), "TRANSMIT without the finger = trap"); }
  tick(150); CHECK(lastCyd2().flags & enl::DF_PUPIL, "pupil target on CYD 2");
  touch(enl::T_HOLD_START, 160, 132); CHECK(E.g.holding && saidHas("j10.hold"), "hold");
  if (mistakes) { touch(enl::T_HOLD_END, 160, 132); CHECK(E.g.step == 1 && saidHas("j10.lost"), "lift = back"); touch(enl::T_HOLD_START, 170, 140); }
  lever(2, true);
  CHECK(E.phase == PH_WON, "WIN (phase %d, game %s/%s)", E.phase, gameName(E.game), STAGE_NAME[E.stage]);
  tick(200); CHECK(lastCyd2().view == enl::V_END, "end screen");
  lever(2, false); lever(1, false);
  tick(4000); btnJoy.pressed = true; tick(50); CHECK(E.phase == PH_IDLE, "joystick after the end -> new run");
}
void loseRun(uint32_t seed) {
  boot(seed); touch(enl::T_TAP, 160, 120); tick(500); lever(1, true); press(4);
  tick(719 * 1000); CHECK(E.phase == PH_PLAY, "still playing at 11:59 (12:00 clock)");
  tick(2000); CHECK(E.phase == PH_LOST && saidHas("lose"), "lost on time");
  tick(200); CHECK(lastCyd2().view == enl::V_LOSE, "lose screen");
}
int main() {
  int n = 0;
  for (uint32_t s = 1; s <= 150; s++) { voiceMs = 400; playRun(s, false, false); n++; }
  for (uint32_t s = 1001; s <= 1150; s++) { voiceMs = s % 2 ? 2500 : 300; playRun(s, true, s % 3 == 0); n++; }
  loseRun(77);
  printf("[game09 sim] %d full runs (150 clean, 150 with mistakes / hints, 50 with the J8 shake on) + 1 loss on time\n", n);
  printf("%s : %d checks, %d failures\n", fails ? "FAIL" : "OK", checks, fails);
  return fails ? 1 : 0;
}
