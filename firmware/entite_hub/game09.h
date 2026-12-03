// game09.h — Entité v0.9 « vraie valise » on the hub (ENTITE_V09 = 1, EntiteLink.h). 10 games J1..J10, medium only.
// Rules: libraries/EntiteV09 (pure, tested by tools/test_v09.sh). Spec: docs/v09-proposition-pascal-go-2026-12-03.md.
// Protocol + voice ids: docs/v09-firmware-protocol.md. Built BEFORE APP's v09-case logic is frozen: align when it is.
// No stereo puzzle (Pascal Dec 2), no Liar trial, every voice mono. Untested on the real case.
#pragma once
#include <EntiteV09.h>
#include <EntiteLink.h>
#include <EntitePuzzles.h>   // RingRx, RING_EMPTY
#include "hw.h"
using namespace v09;
using entite::DIR_NAMES;   // bench.h

static const Phase PH_BENCH = P_BENCH, PH_ARM = P_ARM;   // bench.h saves / restores g.phase
struct S3bView { enl::S3bIn in = {}; uint32_t at = 0; bool init = false; entite::RingRx keys, touches; };

struct Game {
  Run run; Phase phase = P_IDLE; bool armWaitDown = false;
  float remaining = TIME_S; uint32_t lastTick = 0; int errors = 0, hintsUsed = 0, hint = 0; int timeUsed = 0;
  Knobs kn;
  CradleCore cradle; LinesCore lines; SonarCore sonar; bool sonarLitHint = false; int sonarFirstHint = -1;
  WreckCore wreck; ReactorCore reactor; Code4 code; SilenceCore silence; uint32_t j7PlayT0 = 0; bool j7Playing = false;
  CrossCore cross; TrueCore tru; TransmitCore tx;
  bool trapOpen[2] = {false, false};
  uint32_t okUntil = 0, koUntil = 0, redUntil = 0, noteUntil = 0; int noteBar = -1;
  uint32_t fragUntil = 0; int fragIdx = -1;
  uint32_t greenMaskUntil = 0; uint8_t greenMask = 0;
  uint32_t fakeT0 = 0; bool fakePulled = false;
  uint32_t eyeTapAt = 0, blinkUntil = 0, shakeUntil = 0;   // shakeUntil: LEDs capped at 30 % while a servo moves (3 A budget)
  uint8_t prevLevers = 0, prevLocks = 0; uint32_t endAt = 0;
  bool waitCue = false; uint8_t afterCue = 0;   // phase / action to start when the voice queue is empty
  uint8_t lastTouchSeq[5] = {0, 0, 0, 0, 0}; bool touchSeqInit[5] = {false, false, false, false, false};
};
Game g; S3bView s3b;
extern enl::Link L;

// game that takes input now: 0 while the "after" line of a solved game plays (no double solve)
int activeGame() { return g.waitCue && g.afterCue < 100 ? 0 : gameOf(g.phase); }

// ---------------- voice ids (docs/v09-firmware-protocol.md §5). Missing mp3 = counted by VOIX, the game goes on.
void vsay(const char *id, bool now = false) { if (now) sayClear(); say(id); }
void vsayf(bool now, const char *fmt, int a, int b = 0) { char id[32]; snprintf(id, sizeof id, fmt, a, b); vsay(id, now); }
uint8_t svSeq = 0;
void servo(uint8_t trap, uint8_t act) { g.shakeUntil = millis() + 1500; enl::S3bCmd c = {trap, act, ++svSeq}; for (int i = 0; i < 2; i++) L.send(enl::S3B, enl::S3B_CMD, &c, sizeof c); }

void bad(int sec, const char *line = nullptr) {
  audioTone(110, 300); g.koUntil = millis() + 600; g.errors++; g.remaining -= sec;
  if (line) vsay(line);
  Serial.printf("[v09] erreur -%d s (phase %d)\n", sec, g.phase);
}
void lose() { g.phase = P_LOSE; g.endAt = millis(); g.timeUsed = TIME_S; sayClear(); vsay("v9_lose"); servo(0, enl::SV_CLOSE); Serial.println("[v09] FIN : echappee (chrono a zero)"); }
void win() { g.phase = P_WIN; g.endAt = millis(); g.timeUsed = TIME_S - (int)g.remaining; sayClear(); vsay("v9_j10_after"); Serial.printf("[v09] FIN : victoire en %d s, %d indices, %d erreurs\n", g.timeUsed, g.hintsUsed, g.errors); }

void startGame(int j);
void afterCueDone(uint8_t what);
// solved: "after" line, optional fragment on CYD 2 (4 s), then the next game / beat when the voice is done
void solved(int j) {
  sayClear(); g.okUntil = millis() + 900; audioTone(880, 120); g.hint = 0;
  vsayf(false, "v9_j%d_after", j);
  static const int FRAG_OF[11] = {-1, -1, 0, -1, 1, -1, 2, -1, 3, -1, -1};   // J2 violet, J4 blue, J6 green, J8 red
  if (FRAG_OF[j] >= 0) { g.fragIdx = FRAG_OF[j]; g.fragUntil = millis() + 4000; }
  if (j == 5) { servo(0, enl::SV_OPEN); g.trapOpen[0] = true; }   // trap A: key I
  if (j == 7) { servo(1, enl::SV_OPEN); g.trapOpen[1] = true; }   // trap B: key II
  if (j == 10) { win(); return; }
  g.waitCue = true; g.afterCue = j == 6 ? P_TWIST : j == 7 ? P_FAKECALL : phaseOfGame(j + 1);
  Serial.printf("[v09] J%d resolu, reste %.0f s\n", j, g.remaining);
}

void startGame(int j) {
  uint32_t now = millis(); g.phase = phaseOfGame(j); g.hint = 0; g.waitCue = true; g.afterCue = 100 + j;   // 100+j = "intro said"
  vsayf(false, "v9_j%d_intro", j);
  switch (j) {
    case 1: g.cradle.begin(now); break;
    case 2: g.lines = LinesCore(); break;
    case 3: g.sonar = SonarCore(); g.sonar.playing = false; g.sonarLitHint = false; g.sonarFirstHint = -1; break;
    case 4: g.wreck.begin(g.run); break;
    case 5: g.code.clear(); g.code.lockUntil = 0; break;
    case 6: break;
    case 7: g.silence.begin(); g.j7Playing = false; break;
    case 8: g.cross.begin(); break;
    case 9: g.tru.begin(); break;
    case 10: g.tx.begin(); break;
  }
  Serial.printf("[v09] J%d\n", j);
}
// what starts once the intro (or a beat line) has been said
void afterCueDone(uint8_t what) {
  uint32_t now = millis();
  if (what >= 101 && what <= 110) {
    int j = what - 100;
    if (j == 1) g.cradle.begin(now);
    if (j == 3) g.sonar.begin(now);
    if (j == 5) g.reactor.begin(now);
    if (j == 7) { g.j7Playing = true; g.j7PlayT0 = now; }
    return;
  }
  if (what == P_TWIST) { g.phase = P_TWIST; vsay("v9_twist"); g.waitCue = true; g.afterCue = P_J7; return; }
  if (what == P_FAKECALL) { g.phase = P_FAKECALL; vsay("v9_fakecall"); g.fakeT0 = 0; g.fakePulled = false; return; }
  if (what >= P_J1 && what <= P_J10) startGame(gameOf(what));
}

// ---------------- hints: CYD 2 "?" icon. Cost 0 / 15 / 30 s (HINT_COST). Each level once per game.
void giveHint() {
  int j = activeGame(); if (!j || g.hint >= 3) { audioTone(150, 60); return; }
  int lvl = ++g.hint; g.hintsUsed++; g.remaining -= HINT_COST[lvl]; uint32_t now = millis();
  vsayf(true, "v9_j%d_h%d", j, lvl);
  if (j == 1 && lvl == 3) { char a[16]; snprintf(a, sizeof a, "lettre_%c", g.run.word1[0] + 32); vsay(a); snprintf(a, sizeof a, "lettre_%c", g.run.word1[1] + 32); vsay(a); }
  if (j == 3 && lvl == 2) { g.sonarLitHint = true; g.sonar.startRound(now + 2500); }          // replay the round with lights
  if (j == 3 && lvl == 3) g.sonarFirstHint = g.run.j3seq[g.sonar.round][0];                     // 1st note lit
  if (j == 4 && lvl == 3) { g.wreck.mapUntil = now + 2000; }                                     // whole map 2 s
  if (j == 5 && lvl == 3) { char a[16]; snprintf(a, sizeof a, "chiffre_%c", g.run.code5[0]); vsay(a); }
  if (j == 8 && lvl == 3) g.cross.slow = true;
  if (j == 9 && lvl == 2) g.tru.relight(now);
  if (j == 10 && lvl == 3) { char a[16]; snprintf(a, sizeof a, "lettre_%c", g.run.word10[0] + 32); vsay(a); snprintf(a, sizeof a, "lettre_%c", g.run.word10[1] + 32); vsay(a); }
  Serial.printf("[v09] indice %d (J%d) -%d s\n", lvl, j, HINT_COST[lvl]);
}

void startRun() {
  uint32_t seed = esp_random(); g = Game(); g.run = makeRun(seed);
  for (int i = 0; i < 2; i++) servo(i, enl::SV_CLOSE);
  g.prevLevers = s3b.in.levers; g.prevLocks = s3b.in.locks;
  g.armWaitDown = s3b.in.levers & 1;
  g.phase = P_BRIEF; vsay("v9_brief"); g.waitCue = true; g.afterCue = P_ARM;
  Serial.printf("[v09] partie graine %lu (J1 ordre %d%d%d%d%d, code J5 %s, code J9 %s)\n", (unsigned long)seed, g.run.j1order[0], g.run.j1order[1], g.run.j1order[2], g.run.j1order[3], g.run.j1order[4], g.run.code5, g.run.code9);
}
void armUp() {
  if (g.phase != P_BRIEF && g.phase != P_ARM) return;
  sayClear(); g.waitCue = false; g.phase = P_CALIB; g.lastTick = millis(); audioTone(440, 150);
  vsay("v9_arm"); vsay("v9_calib");   // "You woke me..." then "Set all five knobs to A, then press one."
}

// ---------------- 2nd S3 inputs
void keypadKey(char k) {
  int j = activeGame(); if (j != 5 && !(j == 9 && g.tru.ph == TrueCore::TYPE)) return;
  Code4 &c = j == 5 ? g.code : g.tru.code; const char *want = j == 5 ? g.run.code5 : g.run.code9;
  switch (c.key(millis(), k, want)) {
    case Code4::LOCKED: audioTone(120, 80); break;
    case Code4::DIGIT: audioTone(1200, 25); break;
    case Code4::CLEARED: audioTone(600, 40); break;
    case Code4::RIGHT: solved(j); break;
    case Code4::WRONG: bad(PEN_S); if (j == 5) servo(0, enl::SV_SHAKE); break;
    default: break;
  }
}
void onS3bIn(const enl::S3bIn &in) {
  enl::S3bIn old = s3b.in; s3b.in = in; s3b.at = millis();
  int nk = s3b.keys.take(in.bootId, in.keySeq); s3b.touches.take(in.bootId, in.touchSeq);
  if (!s3b.init) { s3b.init = true; g.prevLevers = in.levers; g.prevLocks = in.locks; g.armWaitDown = in.levers & 1; return; }
  if (s3b.keys.rebooted) { s3b.keys.rebooted = s3b.touches.rebooted = false; old = in; Serial.println("[s3b] redemarrage detecte"); }
  for (int i = 4 - nk; i < 4; i++) keypadKey(in.keys[i]);
  uint8_t up = in.levers & ~old.levers;
  if (!(in.levers & 1)) g.armWaitDown = false;
  if ((up & 1) && !g.armWaitDown) armUp();
  if (up & 2) {   // TRANSMIT
    if (activeGame() == 10) { if (g.tx.transmit() == TransmitCore::WIN) solved(10); else { audioTone(200, 120); vsay("v9_j10_hold", true); } }
    else if (g.phase == P_FAKECALL) { if (!g.fakePulled) { g.fakePulled = true; bad(TX_EARLY_S, nullptr); vsay("v9_fakecall_pulled", true); g.waitCue = true; g.afterCue = P_J8; } }
    else if (gameOf(g.phase) || g.phase == P_CALIB || g.phase == P_TWIST) { bad(TX_EARLY_S); vsay("v9_tx_early", true); }
  }
  // locks (J8)
  uint8_t turned = in.locks & ~old.locks;
  if (activeGame() == 8) for (int k = 0; k < 2; k++) if (turned & (1 << k)) {
    switch (g.cross.key(g.run, k, millis())) {
      case CrossCore::TOO_EARLY: bad(PEN_S, "v9_j8_early"); break;   // spec: trap shakes; both traps are OPEN here: no shake (it would close them)
      case CrossCore::NOT_TOGETHER: bad(PEN_S, "v9_j8_apart"); break;
      case CrossCore::TURN_OK: g.okUntil = millis() + 700; audioTone(990, 200); break;
      case CrossCore::SOLVED: solved(8); break;
      default: break;
    }
  }
  // cables
  if (memcmp(old.plug, in.plug, 5)) {
    if (activeGame() == 2) {
      switch (g.lines.update(g.run, in.plug)) {
        case LinesCore::WRONG: g.redUntil = millis() + 700; audioTone(160, 200); break;
        case LinesCore::PROGRESS: audioTone(660, 60); break;
        case LinesCore::SOLVED: solved(2); break;
        default: break;
      }
    } else if (activeGame() == 7) {
      switch (g.silence.update(g.run, in.plug)) {
        case SilenceCore::CUT_OK: audioTone(500, 80); g.blinkUntil = millis() + 250; break;
        case SilenceCore::WRONG: g.redUntil = millis() + 700; audioTone(160, 250); vsay("v9_j7_wrong"); break;
        case SilenceCore::REARMED: audioTone(700, 60); break;
        case SilenceCore::SOLVED: solved(7); break;
        default: break;
      }
    } else audioTone(520, 20);
  }
}

// ---------------- touch (CYD 2 gestures, CYD 1 pupil tap). Each event is sent 3 times: dedupe by (source, seq).
void onTouch9(uint8_t from, const enl::Touch9 &t) {
  if (from > 4) return;
  if (g.touchSeqInit[from] && t.seq == g.lastTouchSeq[from]) return;
  g.touchSeqInit[from] = true; g.lastTouchSeq[from] = t.seq; uint32_t now = millis();
  if (from == enl::CYD1) {   // optional: tap the pupil -> blink + one taunt, at most every 20 s
    if (t.kind == enl::T_TAP && now - g.eyeTapAt > 20000 && audioIdle() && g.phase != P_WIN && g.phase != P_LOSE) { g.eyeTapAt = now; g.blinkUntil = now + 250; vsay("v9_eye_tap"); }
    return;
  }
  if (from != enl::CYD2) return;
  if (t.kind == enl::T_HINT) { giveHint(); return; }
  if (activeGame() == 8 && t.kind == enl::T_STROKE) {
    CrossCore::Ev e = g.cross.stroke(t.vertical, now); audioTone(t.vertical ? 700 : 900, 80);
    if (e == CrossCore::TRACED) { vsay("v9_j8_core"); }
  }
  if (activeGame() == 9 && t.kind == enl::T_TAP) {
    int slot = digitSlotAt(t.x, t.y);
    TrueCore::Ev e = g.tru.tapSlot(g.run, slot, now);
    if (e == TrueCore::FAKE_GONE) { audioTone(1400, 150); }
    else if (e == TrueCore::REAL_TAPPED) bad(PEN_S);
  }
  if (activeGame() == 10 && (t.kind == enl::T_HOLD_START || t.kind == enl::T_HOLD_END)) {
    TransmitCore::Ev e = g.tx.hold(t.kind == enl::T_HOLD_START);
    if (e == TransmitCore::HOLD_OK) audioTone(300, 400);
    if (e == TransmitCore::HOLD_LOST) { audioTone(150, 200); vsay("v9_j10_lost", true); }
  }
}
void onTouch(uint8_t, const enl::Touch &) {}   // v2 touch: unused in v0.9

// ---------------- main tick
void gameTick() {
  uint32_t now = millis(); hwPollButtons();
  if (g.phase == P_BENCH) return;
  if (g.waitCue && audioIdle()) { g.waitCue = false; uint8_t w = g.afterCue; g.afterCue = 0; if (w == P_ARM) { g.phase = P_ARM; vsay("v9_arm_cue"); } else afterCueDone(w); }
  bool clock = g.phase == P_CALIB || g.phase == P_TWIST || g.phase == P_FAKECALL || gameOf(g.phase);
  if (clock) {
    g.remaining -= (now - g.lastTick) / 1000.0f; g.lastTick = now;
    if (g.remaining <= 0) { g.remaining = 0; lose(); return; }
  } else g.lastTick = now;
  int j = activeGame();
  // knobs
  for (int i = 0; i < 5; i++) { int d = encDelta(i); if (d) { g.kn.turn(i, d); if (j || g.phase == P_CALIB) audioTone(1800, 4); } }   // always tracked: relative encoders
  bool press[5]; for (int i = 0; i < 5; i++) press[i] = btnTake(btnEnc[i]);
  if (g.phase == P_CALIB && (press[0] || press[1] || press[2] || press[3] || press[4])) {   // spec: all knobs on A, press any knob
    g.kn.calibrateAllA(); audioTone(990, 120); startGame(1); }
  if (j == 1 && press[4]) { if (g.cradle.validate(g.run, g.kn) == CradleCore::OK) solved(1); else { g.greenMask = g.cradle.lastMask; g.greenMaskUntil = now + 2000; bad(PEN_S); } }
  if (j == 3) for (int i = 0; i < 5; i++) if (press[i]) {
    audioTone(SONAR_HZ[i], 300); g.noteBar = i; g.noteUntil = now + 300;
    switch (g.sonar.press(g.run, i, now)) {
      case SonarCore::WRONG: audioTone(90, 400); g.koUntil = now + 600; g.errors++; break;   // spec: low beep, round restarts (no time penalty)
      case SonarCore::ROUND_DONE: g.sonarLitHint = false; g.sonarFirstHint = -1; vsay("v9_j3_round2"); break;
      case SonarCore::SOLVED: solved(3); break;
      default: break;
    }
  }
  if (j == 6 && press[4]) { if (SourceCore::solved(g.run, g.kn)) solved(6); else bad(PEN_S); }
  if (j == 7) for (int i = 0; i < 5; i++) if (press[i]) { audioTone(SONAR_HZ[i], 300); }   // tuning fork
  if (j == 10 && press[4] && g.tx.ph == TransmitCore::SPELL) {
    if (g.tx.validate(g.run, g.kn) == TransmitCore::SPELL_OK) { audioTone(880, 150); vsay("v9_j10_hold_cue"); } else bad(PEN_S);
  }
  // joystick
  int jd = joyEvent(); bool jp = btnTake(btnJoy);
  if (j == 4) {
    if (jd >= 0) { if (g.wreck.move(g.run, jd)) audioTone(400, 15); else audioTone(120, 40); if (g.wreck.done(g.run)) solved(4); }
    if (jp) { if (g.wreck.flash(now)) { g.remaining -= MAP_FLASH_S; audioTone(2000, 60); } else audioTone(150, 80); }
  }
  if (j == 7 && jp && !g.j7Playing) { g.remaining -= REPLAY_S; g.j7Playing = true; g.j7PlayT0 = now; }
  if ((g.phase == P_WIN || g.phase == P_LOSE) && (jp || now - g.endAt > 60000) && audioIdle()) startRun();
  // J3 sonar pings
  if (j == 3) { int p = g.sonar.pingNow(g.run, now); static int lastP = -1; if (p >= 0 && p != lastP) audioTone(SONAR_HZ[p], SonarCore::PING_MS - 50); lastP = p; }
  // J7: 5 pings once (bars off)
  if (j == 7 && g.j7Playing) {
    uint32_t t = now - g.j7PlayT0, per = 1050; int k = t / per; static int lastK = -1;
    if (k >= 5) { g.j7Playing = false; lastK = -1; }
    else if (k != lastK && t % per < 700) { lastK = k; audioTone(SONAR_HZ[g.run.j7seq[k]], 650); }
  }
  if (j == 8) g.cross.tick(now, s3b.in.locks);
  if (j == 9) g.tru.tick(now);
  if (g.phase == P_FAKECALL && audioIdle() && !g.fakePulled) { if (!g.fakeT0) g.fakeT0 = now; if (now - g.fakeT0 > 8000) startGame(8); }
}

// ---------------- render: bars, TM1637, eye, CYD 2
static const uint32_t TEAL = 0x14C9A8;
void barFill(int b, uint32_t rgb, float lvl, int n = 8) { for (int i = 0; i < n && i < 8; i++) ledSet(b, i, rgb, lvl); }
void renderLeds() {
  uint32_t now = millis(); ledClear(); ledCap = now < g.shakeUntil ? 77 : 255; int j = gameOf(g.phase); const Run &R = g.run;
  if (g.phase == P_BRIEF || g.phase == P_ARM || g.phase == P_IDLE) { int k = (now / 900) % 5; barFill(k, 0x3D8BFF, 0.25f + 0.25f * sinf(now / 150.0f)); }
  else if (g.phase == P_CALIB) { for (int b = 0; b < 5; b++) barFill(b, 0xFFFFFF, 0.15f); }
  else if (j == 1) { int k = g.cradle.current(R, now); if (k >= 0) barFill(k, TEAL, 1); if (now < g.greenMaskUntil) for (int b = 0; b < 5; b++) if (g.greenMask & (1 << b)) barFill(b, 0x22C55E, 1); }
  else if (j == 2) { for (int b = 0; b < 5; b++) { if (g.lines.okMask & (1 << b)) barFill(b, COL_RGB[R.j2port[b]], 0.8f); else barFill(b, 0xFFFFFF, 0.5f, R.j2port[b] + 1); }
    if (now < g.redUntil && g.lines.wrongJack >= 0 && (now / 120) % 2) barFill(g.lines.wrongJack, 0xE53935, 1); }
  else if (j == 3) { int p = g.sonar.pingNow(R, now); bool lit = g.sonar.lit() || g.sonarLitHint; if (p >= 0 && lit) barFill(p, COL_RGB[p], 1);
    if (g.sonarFirstHint >= 0 && !g.sonar.playing && g.sonar.idx == 0) barFill(g.sonarFirstHint, COL_RGB[g.sonarFirstHint], 0.4f);
    if (now < g.noteUntil && g.noteBar >= 0 && g.sonar.lit()) barFill(g.noteBar, COL_RGB[g.noteBar], 0.7f); }
  else if (j == 5) { uint8_t c; int b = g.reactor.litBar(R, now, c); if (b >= 0 && audioIdle()) barFill(b, COL_RGB[c], 0.8f); }
  else if (j == 6) { for (int k = 0; k < 5; k++) { int lv = SourceCore::level(R, g.kn, k); if (lv < 0) { for (int i = 0; i < 8; i++) if (esp_random() % 100 < 30) ledSet(k, i, 0x14C9A8, 0.3f); } else barFill(k, lv == 8 ? 0x22C55E : TEAL, 0.6f, lv); } }
  else if (j == 7) { if (g.silence.needReplug) for (int b = 0; b < 5; b++) if (s3b.in.plug[R.j2port[b]] != b) barFill(b, 0xE53935, 0.3f + 0.3f * ((now / 300) % 2)); }
  else if (j == 8 && g.cross.ph == CrossCore::SPIN) { int32_t d = abs(g.cross.toCross(R, now)); float lv = d > 1500 ? 0.05f : 0.05f + 0.6f * (1500 - d) / 1500.0f; uint32_t c = g.cross.inWindow(R, now) ? 0x22C55E : TEAL; for (int b = 0; b < 5; b++) barFill(b, c, lv); }
  else if (j == 9 && g.tru.ph == TrueCore::TYPE) { for (int b = 0; b < 4; b++) if (g.tru.barsOn & (1 << b)) barFill(b, COL_RGB[R.j9barCol[b]], 0.8f); }
  else if (j == 10) { int n = g.tx.ph == TransmitCore::SPELL ? 0 : g.tx.ph == TransmitCore::HOLD ? 1 : 2; for (int b = 0; b < n; b++) barFill(b, TEAL, 0.8f); if (g.tx.holding) barFill(2, 0xE53935, 0.4f + 0.4f * ((now / 150) % 2)); }
  else if (g.phase == P_WIN) { float lv = now - g.endAt < 6000 ? 1.0f - (now - g.endAt) / 6000.0f : 0; for (int b = 0; b < 5; b++) barFill(b, TEAL, lv); }
  else if (g.phase == P_LOSE) { for (int b = 0; b < 5; b++) barFill(b, 0xFFFFFF, 0.5f); }   // spec: all white (capped: 40 LEDs)
  if (now < g.okUntil && j != 2) for (int k = 0; k < 40; k += 3) ledSet(k / 8, k % 8, 0x22C55E, 1);
  if (now < g.koUntil && j != 5) for (int k = 1; k < 40; k += 3) ledSet(k / 8, k % 8, 0xE53935, 1);
  ledShow();
}
void renderTm() {
  static uint32_t last = 0; uint32_t now = millis(); if (now - last < 100) return; last = now;
  int sec = (int)ceilf(g.remaining);
  if (g.phase == P_BRIEF || g.phase == P_ARM || g.phase == P_IDLE) tmTime(TIME_S, true);
  else if (g.phase == P_WIN) tmTime(sec, true);                       // frozen
  else if (g.phase == P_LOSE) tmTime(0, (now / 300) % 2);
  else tmTime(sec, (now / 500) % 2 == 0, sec <= 30 && (now / 250) % 2);
}
void sendEye() {
  enl::Eye9 e = {}; uint32_t now = millis(); int j = gameOf(g.phase); const Run &R = g.run;
  e.state = eyeStateFor(g.phase, now < g.koUntil); e.shape = SH_EYE; e.level = voiceLevel; e.crossPhaseMs = 0xFFFF;
  if (now < g.blinkUntil) e.flags |= enl::EF_BLINK;
  if (j == 1) { int k = g.cradle.current(R, now); if (k >= 0) { e.shape = SH_LETTER; e.letter = R.word1[k]; e.letterCol = C_TEAL; } }
  if (j == 3) { e.shape = SH_SONAR; e.sonarDots = g.sonar.idx + 4 * g.sonar.round; e.sonarTotal = 8; if (g.sonar.pingNow(g.run, now) >= 0) e.flags |= enl::EF_PING; }
  if (j == 4) { gazeVec(g.wreck.gaze(R), e.gazeX, e.gazeY); }
  if (j == 5) e.flags |= enl::EF_HEART;
  if (j == 6) { e.shape = SH_COLUMNS; for (int k = 0; k < 5; k++) { int lv = SourceCore::level(R, g.kn, k); e.col[k] = lv < 0 ? esp_random() % 9 : lv; e.colTarget[k] = lv < 0 ? 0xFF : 8; } }
  if (j == 8 && g.cross.ph == CrossCore::SPIN && (int32_t)(now - g.cross.t0) >= 0) { e.shape = SH_CROSS; e.flags |= enl::EF_ARROW; e.crossPeriodMs = g.cross.period(R); e.crossPhaseMs = (now - g.cross.t0) % e.crossPeriodMs; }
  if (j == 9) { e.shape = SH_TWIN; e.flags |= enl::EF_APPROACH; }
  if (j == 10) { e.shape = SH_TWIN; e.flags |= enl::EF_FUSED; if (g.tx.holding) e.flags |= enl::EF_TREMBLE; }
  if (g.phase == P_FAKECALL || g.phase == P_TWIST) e.flags |= enl::EF_TREMBLE;
  L.send(enl::CYD1, enl::EYE9, &e, sizeof e);
}
void sendCyd2() {
  enl::Cyd2v9 c = {}; uint32_t now = millis(); int j = gameOf(g.phase); const Run &R = g.run;
  c.phase = g.phase; c.eyeState = eyeStateFor(g.phase, now < g.koUntil); c.timeLeft = (uint16_t)std::max(0, (int)g.remaining);
  if (j) c.flags |= enl::DF_HINT_ICON; if (now < g.koUntil) c.flags |= enl::DF_ERR; if (now < g.okUntil) c.flags |= enl::DF_OK;
  for (int i = 0; i < 5; i++) c.letters[i] = g.kn.letter(i);
  if (g.phase == P_BRIEF || g.phase == P_ARM) c.view = enl::V_ARM;
  else if (g.phase == P_CALIB) c.view = enl::V_CALIB;
  else if (now < g.fragUntil && g.fragIdx >= 0) { c.view = enl::V_FRAG; c.digit[0] = R.frag[g.fragIdx]; c.digitCol[0] = g.fragIdx; }
  else if (j == 1 || j == 6 || (j == 10 && g.tx.ph == TransmitCore::SPELL)) { c.view = enl::V_LETTERS; if (j == 1 && now < g.greenMaskUntil) for (int i = 0; i < 5; i++) c.marks[i] = g.greenMask & (1 << i) ? 1 : 0; }
  else if (j == 2) { c.view = enl::V_RINGS; for (int b = 0; b < 5; b++) c.marks[b] = g.lines.okMask & (1 << b) ? R.j2port[b] + 1 : 0; }
  else if (j == 3) { c.view = enl::V_DOTS; c.dots = g.sonar.idx; c.dotsTotal = 4; }
  else if (j == 4) { c.view = enl::V_MAZE; c.mazeN = 7; c.px = g.wreck.x; c.py = g.wreck.y; c.gx = R.maze.gx; c.gy = R.maze.gy; c.fog = now < g.wreck.mapUntil ? 0 : 1;
    for (int y = 0; y < 7; y++) for (int x = 0; x < 7; x++) c.walls[y * 7 + x] = R.maze.w[y][x]; }
  else if (j == 5) { c.view = enl::V_CODE; memcpy(c.typed, g.code.typed, 5); c.nTyped = g.code.n; if (now < g.code.lockUntil) c.flags |= enl::DF_LOCKED; }
  else if (j == 7 || g.phase == P_TWIST || g.phase == P_FAKECALL) c.view = enl::V_EYE2;
  else if (j == 8) { if (g.cross.ph == CrossCore::TRACE) { c.view = enl::V_TRACE; c.marks[0] = g.cross.gotV; c.marks[1] = g.cross.gotH; } else { c.view = enl::V_DOTS; c.dots = g.cross.turn; c.dotsTotal = 3; } }
  else if (j == 9) { c.view = enl::V_DIGITS; for (int s = 0; s < 5; s++) { int k = R.j9slot[s]; bool gone = k == 4 && g.tru.ph != TrueCore::FIND_FAKE; c.digit[s] = gone ? 0xFF : k == 4 ? R.fake9 : R.frag[k]; c.digitCol[s] = k == 4 ? C_YELLOW : k; }
    memcpy(c.typed, g.tru.code.typed, 5); c.nTyped = g.tru.code.n; if (now < g.tru.code.lockUntil) c.flags |= enl::DF_LOCKED; }
  else if (j == 10) { c.view = enl::V_EYE2; if (g.tx.holding) c.flags |= enl::DF_HOLDING; }
  else if (g.phase == P_WIN) { c.view = enl::V_END; c.hints = g.hintsUsed; c.timeUsed = g.timeUsed; }
  else if (g.phase == P_LOSE) { c.view = enl::V_LOSE; c.hints = g.hintsUsed; c.timeUsed = TIME_S; }
  L.send(enl::CYD2, enl::CYD2_V9, &c, sizeof c);
}
