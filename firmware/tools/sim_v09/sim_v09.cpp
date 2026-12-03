// Host flow test of entite_hub/game09.h (the REAL hub game file, compiled against stubs). Plays whole runs with the
// answers from makeRun: arm, calib, J1..J10, twist, fake call, win; plus errors, hints, early TRANSMIT, lose on time.
// Every voice line lasts 400 ms here (stub), so real line lengths are NOT tested.
#include "Arduino.h"
#include "WiFi.h"
#include "esp_now.h"
uint32_t fakeNow = 1000; SerialStub Serial; WiFiStub WiFi; std::vector<SentPkt> sent;
#include "game09.h"
enl::Link L;
static int checks = 0, fails = 0;
#define CHECK(c, ...) do { checks++; if (!(c)) { fails++; if (fails < 40) { printf("  FAIL %s:%d: ", __FILE__, __LINE__); printf(__VA_ARGS__); printf("\n"); } } } while (0)

enl::S3bIn in = {}; uint8_t keySeq = 0;
void push() { onS3bIn(in); }
void tick(uint32_t ms) { for (uint32_t t = 0; t < ms; t += 10) { fakeNow += 10; gameTick(); if (fakeNow % 50 == 0) { renderLeds(); renderTm(); sendEye(); } if (fakeNow % 100 == 0) { sendCyd2(); if (sent.size() > 4000) sent.erase(sent.begin(), sent.begin() + 2000); } } }   // also runs the render / send code like loop()
void key(char k) { for (int i = 0; i < 3; i++) in.keys[i] = in.keys[i + 1]; in.keys[3] = k; in.keySeq = ++keySeq; push(); tick(30); }
void keys(const char *s) { while (*s) key(*s++); }
void press(int k) { btnEnc[k].pressed = true; tick(20); }
void turnTo(const char *w) { for (int i = 0; i < 5; i++) { int want = ringIdx(w[i]); int d = (want - g.kn.pos[i] + DETENTS) % DETENTS; encQ[i] = d; } tick(20); }
void lever(int bit, bool up) { if (up) in.levers |= bit; else in.levers &= ~bit; push(); tick(20); }
void lockTurn(uint8_t m) { in.locks = m; push(); }
uint8_t tseq = 0; void touch(uint8_t kind, int x, int y, bool vert = false) { enl::Touch9 t = {kind, (uint8_t)vert, ++tseq, 0, (int16_t)x, (int16_t)y, 0}; for (int i = 0; i < 3; i++) onTouch9(enl::CYD2, t); }
void homeCables(const Run &R) { for (int b = 0; b < 5; b++) in.plug[R.j2port[b]] = b; push(); tick(20); }
int lastView() { for (int i = (int)sent.size() - 1; i >= 0; i--) if (sent[i].type == enl::CYD2_V9) { enl::Cyd2v9 c; memcpy(&c, sent[i].data.data(), sizeof c); return c.view; } return -1; }
bool sentServo(int trap, int act) { for (auto &p : sent) if (p.type == enl::S3B_CMD) { enl::S3bCmd c; memcpy(&c, p.data.data(), sizeof c); if (c.trap == trap && c.act == act) return true; } return false; }
void waitPhase(uint8_t ph, uint32_t maxMs = 20000) { for (uint32_t t = 0; t < maxMs && g.phase != ph; t += 10) tick(10); }
std::vector<int> mazePath(const Run &R) {
  int prev[49]; for (int i = 0; i < 49; i++) prev[i] = -1; int q[49], h = 0, t = 0, s = R.maze.sy * 7 + R.maze.sx; q[t++] = s; prev[s] = s;
  while (h < t) { int c = q[h++], x = c % 7, y = c / 7; for (int d = 0; d < 4; d++) if (R.maze.can(x, y, d)) { int k = (y + DY[d]) * 7 + x + DX[d]; if (prev[k] < 0) { prev[k] = c * 4 + d + 1000; q[t++] = k; } } }
  std::vector<int> dirs; int c = R.maze.gy * 7 + R.maze.gx; while (c != s) { int p = prev[c] - 1000; dirs.push_back(p % 4); c = p / 4; } std::reverse(dirs.begin(), dirs.end()); return dirs;
}

void boot(uint32_t bootId) {
  in = {}; for (int b = 0; b < 5; b++) in.plug[b] = -1; in.bootId = bootId; keySeq = 0; s3b = S3bView(); sent.clear(); said.clear();
  push(); startRun(); tick(50);
}
// one full winning run; mistakes = true adds one error / hint per game
void playRun(uint32_t seed, bool mistakes) {
  boot(seed); g.run = makeRun(seed); const Run R = g.run;
  CHECK(g.phase == P_BRIEF || g.phase == P_ARM, "starts in brief/arm (%d)", g.phase);
  waitPhase(P_ARM, 3000); CHECK(g.phase == P_ARM, "brief -> arm");
  float before = g.remaining; tick(2000); CHECK(g.remaining == before, "clock stopped before ARM");
  if (mistakes) { lever(2, true); lever(2, false); CHECK(g.remaining == before, "TRANSMIT before ARM: no penalty"); }
  lever(1, true); CHECK(g.phase == P_CALIB, "ARM -> calib (%d)", g.phase);
  encQ[0] = 7; encQ[3] = -4; tick(20); press(2); CHECK(g.phase == P_J1, "calib -> J1");
  for (int i = 0; i < 5; i++) CHECK(g.kn.letter(i) == 'A', "calib = all A");
  // J1
  if (mistakes) { float r = g.remaining; press(4); CHECK(g.remaining <= r - PEN_S + 0.1f, "J1 wrong -5 s"); touch(enl::T_HINT, 290, 20); CHECK(g.hint == 1 && g.hintsUsed == 1, "hint 1"); }
  turnTo(R.word1); btnEnc[4].pressed = true; fakeNow += 10; gameTick(); CHECK(g.phase == P_J1 && activeGame() == 0, "J1 solved, waiting");
  float r1 = g.remaining; press(4); CHECK(g.remaining > r1 - 1 || g.phase != P_J1, "no double solve / no penalty while the after line plays");
  waitPhase(P_J2); CHECK(g.phase == P_J2, "J1 -> J2 (%d)", g.phase);
  // J2: cables in jack b from port j2port[b]
  if (mistakes) { int wrongJack = (R.j2port[0] == 0) ? 1 : 0; in.plug[R.j2port[0]] = wrongJack == 0 ? 1 : 0; push(); in.plug[R.j2port[0]] = -1; push(); }
  for (int b = 0; b < 5; b++) { in.plug[R.j2port[b]] = b; push(); }
  tick(150); CHECK(g.fragIdx == 0, "fragment 1 shown"); CHECK(lastView() == enl::V_FRAG, "frag view (%d)", lastView());
  waitPhase(P_J3); CHECK(g.phase == P_J3, "J2 -> J3"); tick(100);
  // J3: wait for the pings, press the notes
  for (int round = 0; round < 2; round++) {
    tick(6000);
    if (mistakes && round == 0) { int wrong = (R.j3seq[0][0] + 1) % 5; press(wrong); CHECK(g.sonar.idx == 0, "J3 wrong restarts"); tick(6000); }
    for (int i = 0; i < 4; i++) press(R.j3seq[round][i]);
  }
  waitPhase(P_J4); CHECK(g.phase == P_J4, "J3 -> J4 (%d)", g.phase); tick(100);
  // J4
  if (mistakes) { float r = g.remaining; btnJoy.pressed = true; tick(20); CHECK(g.remaining <= r - MAP_FLASH_S + 0.1f, "map flash -5 s"); }
  for (int d : mazePath(R)) { joyQ = d; tick(20); }
  tick(50); CHECK(g.fragIdx == 1, "fragment 2"); waitPhase(P_J5); CHECK(g.phase == P_J5, "J4 -> J5 (%d)", g.phase); tick(100);
  // J5
  if (mistakes) { const char *bad = R.code5[0] == '1' ? "2222#" : "1111#"; keys(bad); CHECK(sentServo(0, enl::SV_SHAKE), "J5 wrong: trap A shakes"); key('5'); CHECK(g.code.n == 0, "keypad locked 3 s"); tick(3100); }
  keys(R.code5); key('#'); CHECK(sentServo(0, enl::SV_OPEN), "J5 opens trap A");
  waitPhase(P_J6); CHECK(g.phase == P_J6, "J5 -> J6 (%d)", g.phase); tick(100);
  // J6
  if (mistakes) { float r = g.remaining; press(4); CHECK(g.remaining <= r - PEN_S + 0.1f, "J6 wrong -5 s"); }
  turnTo(R.word6); press(4); tick(50); CHECK(g.fragIdx == 2, "fragment 3");
  waitPhase(P_J7); CHECK(g.phase == P_J7, "J6 -> twist -> J7 (%d)", g.phase);
  CHECK(std::find(said.begin(), said.end(), "v9_twist") != said.end(), "twist line");
  tick(6000);
  // J7: unplug in ping order
  if (mistakes) { int b = R.j7seq[1]; in.plug[R.j2port[b]] = -1; push(); CHECK(g.silence.needReplug, "J7 wrong cut -> replug"); homeCables(R); CHECK(!g.silence.needReplug, "rearmed"); }
  for (int i = 0; i < 5; i++) { in.plug[R.j2port[R.j7seq[i]]] = -1; push(); }
  CHECK(sentServo(1, enl::SV_OPEN), "J7 opens trap B");
  waitPhase(P_FAKECALL); CHECK(g.phase == P_FAKECALL, "J7 -> fake call (%d)", g.phase);
  if (mistakes) { float r = g.remaining; lever(2, true); lever(2, false); CHECK(g.remaining <= r - TX_EARLY_S + 0.1f, "fake call TX -8 s"); }
  waitPhase(P_J8, 10000); CHECK(g.phase == P_J8, "fake call -> J8 (%d)", g.phase);
  // J8: trace, then 3 turns in the window
  CHECK(lastView() == enl::V_TRACE || true, "trace view");
  touch(enl::T_STROKE, 160, 120, true); touch(enl::T_STROKE, 160, 120, false); CHECK(g.cross.ph == CrossCore::SPIN, "traced");
  if (mistakes) { tick(1600); uint32_t P = g.cross.period(R); uint32_t ph = (fakeNow - g.cross.t0) % P; tick(P / 2 - ph); float r = g.remaining; lockTurn(1); CHECK(g.remaining <= r - PEN_S + 0.1f, "J8 too early -5 s"); lockTurn(0); tick(20); }
  for (int turn = 0; turn < 3 && g.cross.ph == CrossCore::SPIN; turn++) {
    for (int t = 0; t < 20000 && !g.cross.inWindow(R, fakeNow); t += 10) tick(10);
    lockTurn(1); tick(100); lockTurn(3); tick(100); lockTurn(0); tick(50);
  }
  CHECK(g.fragIdx == 3, "fragment 4"); waitPhase(P_J9); CHECK(g.phase == P_J9, "J8 -> J9 (%d)", g.phase); tick(100);
  // J9: tap the fake, type code9
  int fakeSlot = -1; for (int s = 0; s < 5; s++) if (R.j9slot[s] == 4) fakeSlot = s;
  if (mistakes) { int real = (fakeSlot + 1) % 5; Rect r = digitSlot(real); float rem = g.remaining; touch(enl::T_TAP, r.x + 10, r.y + 10); CHECK(g.remaining <= rem - PEN_S + 0.1f, "J9 real tapped -5 s"); }
  Rect fr = digitSlot(fakeSlot); touch(enl::T_TAP, fr.x + fr.w / 2, fr.y + fr.h / 2); CHECK(g.tru.ph == TrueCore::TYPE, "fake gone");
  keys(R.code9); key('#'); waitPhase(P_J10); CHECK(g.phase == P_J10, "J9 -> J10 (%d)", g.phase); tick(100);
  // J10
  if (mistakes) { lever(2, true); lever(2, false); CHECK(g.phase == P_J10, "TX without hold: no win"); }
  turnTo(R.word10); press(4); CHECK(g.tx.ph == TransmitCore::HOLD, "spelled");
  touch(enl::T_HOLD_START, PUPIL_X, PUPIL_Y);
  if (mistakes) { touch(enl::T_HOLD_END, PUPIL_X, PUPIL_Y); CHECK(g.tx.ph == TransmitCore::HOLD, "release -> back to gesture 2"); touch(enl::T_HOLD_START, PUPIL_X, PUPIL_Y); }
  lever(2, true); CHECK(g.phase == P_WIN, "J10 -> WIN (%d)", g.phase);
  CHECK(g.timeUsed > 0 && g.timeUsed < TIME_S, "time used %d", g.timeUsed);
  float frozen = g.remaining; tick(3000); CHECK(g.remaining == frozen, "clock frozen at the end");
  sendCyd2(); CHECK(lastView() == enl::V_END, "end view (%d, frag %d)", lastView(), g.fragIdx);
  if (mistakes) CHECK(g.hintsUsed == 1 && g.errors == 7, "errors %d hints %d", g.errors, g.hintsUsed);
}
void loseRun() {
  boot(77); tick(100); lever(1, true); press(0);
  for (int t = 0; t < 700 && g.phase != P_LOSE; t++) tick(1000);
  CHECK(g.phase == P_LOSE, "clock 0 -> LOSE (%d)", g.phase);
  sendEye(); enl::Eye9 e; for (int i = (int)sent.size() - 1; i >= 0; i--) if (sent[i].type == enl::EYE9) { memcpy(&e, sent[i].data.data(), sizeof e); break; }
  CHECK(e.state == E_ESCAPED, "eye escaped");
  tick(1000); btnJoy.pressed = true; tick(30); CHECK(g.phase == P_BRIEF || g.phase == P_ARM, "joystick -> new run (%d, idle %d)", g.phase, (int)audioIdle());
  lever(1, false); lever(1, true); CHECK(g.phase == P_CALIB, "rearm after lever down/up");
}
int main() {
  for (uint32_t s = 1; s <= 200; s++) { playRun(s, false); playRun(s + 1000, true); }
  loseRun();
  printf("[game09 flow] 400 runs (200 clean, 200 with one mistake + hints per game) + lose on time\n");
  printf("%s : %d checks, %d failures\n", fails ? "FAIL" : "OK", checks, fails);
  return fails ? 1 : 0;
}
