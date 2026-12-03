// game09.h — Entité v0.9 « vraie valise » on the hub (ENTITE_V09 = 1, EntiteLink.h).
// The rules are APP's engine, ported 1:1 to C++ (libraries/EntiteV09/src/EntiteV09Engine.h, parity-tested against
// js/v09/engine.js by tools/test_parity_v09.sh). This file is only the glue: hardware -> engine events, engine effects ->
// voice / tones / servos, engine view -> LED bars, TM1637, CYD 1 (Eye9) and CYD 2 (Cyd2v9).
// Clock 12:00, narration included (Pascal Dec 3 3:45 PM): the engine clock never pauses for a voice.
// Voices: mp3 from LittleFS over I2S (no DFPlayer). File = /v/<id>.mp3, or /v/<id>-<v1>[-<v2>].mp3 when the line has {vars}
// (docs/v09-firmware-protocol.md §5). The hub tells the engine VOICE_DONE when the voice queue is empty.
// Add-ons (crystal, lever lights, vibration) are OFF: their flags stay false, their effects are ignored. Untested on the case.
#pragma once
#include <new>
#include <EntiteV09.h>
#include <EntiteLink.h>
#include <EntitePuzzles.h>   // RingRx
#include "hw.h"
using entite::DIR_NAMES;     // bench.h

typedef uint8_t Phase;                                     // hub mode (bench.h saves / restores it)
static const Phase PH_RUN = 0, PH_ARM = 0, PH_BENCH = 200;
struct S3bView { enl::S3bIn in = {}; uint32_t at = 0; bool init = false; entite::RingRx keys, touches; };

struct ToneStep { uint16_t hz, ms; };
struct Game {
  Phase phase = PH_RUN; uint32_t seed = 0; bool armWaitDown = false;
  int8_t jackPort[5] = {-1, -1, -1, -1, -1};               // what the engine was told: port plugged into jack j
  uint8_t lastTouchSeq[5] = {}; bool touchSeqInit[5] = {};
  uint32_t shakeUntil = 0;                                  // LEDs capped while a servo moves (3 A budget)
  ToneStep tones[8]; uint8_t nTones = 0; uint32_t toneAt = 0;
  uint32_t voices = 0, endSeenAt = 0;
};
Game g; S3bView s3b; v09e::Engine E;
extern enl::Link L;
static inline long nowMs() { return (long)millis(); }

// ---------------- outputs
uint8_t svSeq = 0;
void servo(uint8_t trap, uint8_t act) { g.shakeUntil = millis() + 1500; enl::S3bCmd c = {trap, act, ++svSeq}; for (int i = 0; i < 2; i++) L.send(enl::S3B, enl::S3B_CMD, &c, sizeof c); }
void toneSeq(std::initializer_list<ToneStep> s) { g.nTones = 0; for (auto &t : s) if (g.nTones < 8) g.tones[g.nTones++] = t; g.toneAt = 0; }
void toneTick() {
  if (!g.nTones || millis() < g.toneAt) return;
  ToneStep t = g.tones[0]; memmove(g.tones, g.tones + 1, (--g.nTones) * sizeof(ToneStep));
  if (t.hz) audioTone(t.hz, t.ms); g.toneAt = millis() + t.ms;
}
// APP sim.js TONES, squeezed to one square-wave voice
void toneOf(const char *k) {
  if (!strcmp(k, "ok")) toneSeq({{660, 100}, {990, 180}});
  else if (!strcmp(k, "ko")) toneSeq({{110, 320}});
  else if (!strcmp(k, "win")) toneSeq({{523, 90}, {659, 90}, {784, 90}, {1047, 350}});
  else if (!strcmp(k, "bump")) toneSeq({{90, 120}});
  else if (!strcmp(k, "step")) toneSeq({{1400, 30}});
  else if (!strcmp(k, "key")) toneSeq({{1800, 25}});
  else if (!strcmp(k, "cut")) toneSeq({{2500, 60}, {1800, 60}});
  else if (!strcmp(k, "cross")) toneSeq({{392, 160}, {494, 160}, {587, 200}});
  else if (!strcmp(k, "shatter")) toneSeq({{2200, 80}, {3000, 60}, {1500, 60}});
  else if (!strcmp(k, "hold")) toneSeq({{70, 600}});
}
// voice file for an engine "say": id, then the var values in key order (j2.h3 {j:3,p:5} -> "j2.h3-3-5"). Missing -> base id.
void playSay(const v09e::Fx &f) {
  char name[32]; snprintf(name, sizeof name, "%s", f.s);
  for (int i = 0; i < f.nv; i++) { size_t n = strlen(name); snprintf(name + n, sizeof name - n, "-%s", f.vv[i]); }
  if (f.nv > 0 && !voiceFileExists(name)) { Serial.printf("[v09] voix %s absente -> %s\n", name, f.s); snprintf(name, sizeof name, "%s", f.s); }
  say(name); g.voices++;
}
void applyEffects() {
  v09e::Fx fx[16]; int n;
  while ((n = E.drain(fx, 16)) > 0) for (int i = 0; i < n; i++) {
    const v09e::Fx &f = fx[i];
    switch (f.t) {
      case v09e::FX_SAY: playSay(f); break;
      case v09e::FX_STOPVOICE: sayClear(); break;
      case v09e::FX_TONE: toneOf(f.s); break;
      case v09e::FX_NOTE: if (f.n >= 0 && f.n < 5) toneSeq({{v09::NOTE_HZ[f.n], 600}}); break;
      case v09e::FX_PENALTY: Serial.printf("[v09] -%d s (total %d)\n", f.n, E.penalty); break;
      case v09e::FX_HATCH: {
        uint8_t trap = f.h == 'A' ? 0 : 1; bool open = trap == 0 ? E.hatchA : E.hatchB;
        if (!strcmp(f.s, "open")) servo(trap, enl::SV_OPEN);
        else if (!strcmp(f.s, "wiggle")) servo(trap, enl::SV_WIGGLE_OPEN);
        else if (!strcmp(f.s, "shake")) servo(trap, open ? enl::SV_WIGGLE_OPEN : enl::SV_SHAKE);   // an open trap only wiggles around OPEN
        break;
      }
      case v09e::FX_PULSE: break;      // J5 beat: drawn by CYD 1 (Eye9 EF_HEART) and the bar; no sound in APP's sim either
      case v09e::FX_BLINK: break;      // CYD 1 blink: Eye9 EF_BLINK from view().blinkAt
      case v09e::FX_KEYSBACK: break;   // the sim springs the keys back; the real locks are turned back by the player
      case v09e::FX_VIBE: break;       // vibration add-on: not approved, OFF
    }
  }
}

// ---------------- run
void startRun(uint32_t seed = 0, int8_t startAt = v09e::G_NONE) {
  g.seed = seed ? seed : esp_random(); sayClear();
  E.~Engine(); new (&E) v09e::Engine();   // reset in place (no big temporary on the loop stack)
  if (!E.begin(g.seed, startAt)) { Serial.printf("[v09] graine %lu : puzzle impossible, autre graine\n", (unsigned long)g.seed); startRun(g.seed + 1, startAt); return; }
  for (int i = 0; i < 2; i++) servo(i, enl::SV_CLOSE);
  for (int j = 0; j < 5; j++) g.jackPort[j] = -1;
  g.armWaitDown = s3b.in.levers & 1; g.endSeenAt = 0;
  // cables already in when the run starts: tell the engine (no game listens yet)
  if (s3b.init) for (int p = 0; p < 5; p++) { int j = s3b.in.plug[p]; if (j >= 0 && j < 5) { g.jackPort[j] = p; E.evJackIn(j, p, nowMs()); } }
  for (int k = 0; k < 2; k++) E.evKey(k, s3b.in.locks & (1 << k), nowMs());
  if (s3b.in.levers & 2) E.evTxOn(nowMs());
  applyEffects();
  char c5[5], c9[5]; v09e::j5CodeOf(E.P, c5); v09e::j9CodeOf(E.P, c9);
  Serial.printf("[v09] partie graine %lu : J2 %d%d%d%d%d, J5 %s, J9 %s, J7 %d%d%d%d%d\n", (unsigned long)g.seed, E.P.j2counts[0], E.P.j2counts[1], E.P.j2counts[2], E.P.j2counts[3], E.P.j2counts[4], c5, c9,
                E.P.j7order[0] + 1, E.P.j7order[1] + 1, E.P.j7order[2] + 1, E.P.j7order[3] + 1, E.P.j7order[4] + 1);
}

// ---------------- 2nd S3 inputs
void onS3bIn(const enl::S3bIn &in) {
  enl::S3bIn old = s3b.in; s3b.in = in; s3b.at = millis(); long now = nowMs();
  int nk = s3b.keys.take(in.bootId, in.keySeq); s3b.touches.take(in.bootId, in.touchSeq);
  if (!s3b.init) { s3b.init = true; g.armWaitDown = in.levers & 1; old = in; for (int k = 0; k < 2; k++) E.evKey(k, in.locks & (1 << k), now); if (in.levers & 2) E.evTxOn(now); }
  if (s3b.keys.rebooted) { s3b.keys.rebooted = s3b.touches.rebooted = false; old = in; Serial.println("[s3b] redemarrage detecte"); }
  for (int i = 4 - nk; i < 4; i++) E.evKeypad(in.keys[i], now);
  if (!(in.levers & 1)) g.armWaitDown = false;
  uint8_t up = in.levers & ~old.levers, down = old.levers & ~in.levers;
  if ((up & 1) && !g.armWaitDown) E.evArmOn(now);
  if (up & 2) E.evTxOn(now);
  if (down & 2) E.evTxOff(now);
  for (int k = 0; k < 2; k++) if ((in.locks ^ old.locks) & (1 << k)) E.evKey(k, in.locks & (1 << k), now);
  // cables: plug[port] = jack -> jackPort[jack] = port. An ambiguous reading (-2) waits for the next packet.
  bool amb = false; int8_t nj[5] = {-1, -1, -1, -1, -1};
  for (int p = 0; p < 5; p++) { int j = in.plug[p]; if (j == -2) amb = true; else if (j >= 0 && j < 5) nj[j] = p; }
  if (!amb) for (int j = 0; j < 5; j++) if (nj[j] != g.jackPort[j]) {
    if (g.jackPort[j] >= 0) E.evJackOut(j, now);
    if (nj[j] >= 0) E.evJackIn(j, nj[j], now);
    g.jackPort[j] = nj[j];
  }
  applyEffects();
}

// ---------------- touch: CYD 2 gestures, CYD 1 pupil tap. Each event is sent 3 times: dedupe by (source, seq).
void onTouch9(uint8_t from, const enl::Touch9 &t) {
  if (from > 4) return;
  if (g.touchSeqInit[from] && t.seq == g.lastTouchSeq[from]) return;
  g.touchSeqInit[from] = true; g.lastTouchSeq[from] = t.seq; long now = nowMs();
  if (from == enl::CYD1) { if (t.kind == enl::T_TAP) E.evTouch1Tap(t.x, t.y, now); }
  else if (from == enl::CYD2) {
    switch (t.kind) {
      case enl::T_TAP: E.gestureTap(t.x, t.y, now); break;
      case enl::T_HINT: { v09::Rect r = v09::hintIcon(); E.gestureTap(r.x + r.w / 2, r.y + r.h / 2, now); break; }
      case enl::T_HOLD_START: E.gestureHold(t.x, t.y, true, now); break;
      case enl::T_HOLD_END: E.gestureHold(t.x, t.y, false, now); break;
      case enl::T_STROKE: E.gestureStroke(t.x, t.y, t.x1, t.y1, now); break;
    }
  }
  applyEffects();
}
void onTouch(uint8_t, const enl::Touch &) {}   // v2 touch: unused in v0.9

// ---------------- main tick
void gameTick() {
  hwPollButtons(); toneTick();
  if (g.phase == PH_BENCH) return;
  long now = nowMs();
  for (int i = 0; i < 5; i++) { int d = encDelta(i) * ENC_DIR; while (d > 0) { E.evEncTurn(i, 1, now); d--; } while (d < 0) { E.evEncTurn(i, -1, now); d++; } }
  for (int i = 0; i < 5; i++) if (btnTake(btnEnc[i])) E.evEncPress(i, now);
  int jd = joyEvent(); if (jd >= 0) E.evJoyDir(jd, now);
  bool jp = btnTake(btnJoy);
  if (jp) { if (E.phase == v09e::PH_IDLE) E.evStart(now); else E.evJoyPress(now); }
  applyEffects();   // queue the lines said by these events BEFORE asking if the voice queue is empty
  if (E.voicePending > 0 && audioIdle()) E.evVoiceDone(now);   // no id = the play queue is empty (APP 0.9.1)
  E.tick(now);
  applyEffects();
  if (E.phase == v09e::PH_WON || E.phase == v09e::PH_LOST) {
    if (!g.endSeenAt) { g.endSeenAt = millis(); Serial.printf("[v09] FIN : %s, %ld s, %d indices, penalites %d s\n", E.phase == v09e::PH_WON ? "victoire" : "echappee", (E.endElapsed + 999) / 1000, E.hintsUsed, E.penalty); }
    if (millis() - g.endSeenAt > 3000 && audioIdle() && (jp || millis() - g.endSeenAt > 90000)) startRun();
  }
}

// ---------------- render: bars, TM1637, CYD 1, CYD 2 (all from the engine's view)
void barFill(int b, uint32_t rgb, float lvl, int n = 8) { for (int i = 0; i < n && i < 8; i++) ledSet(b, i, rgb, lvl); }
void renderLeds() {
  uint32_t now = millis(); ledClear(); ledCap = now < g.shakeUntil ? 77 : 255;
  v09e::View V; E.view(nowMs(), V);
  for (int b = 0; b < 5; b++) if (V.bars[b].n && V.bars[b].c) barFill(b, v09e::COLOUR_RGB[V.bars[b].c], 0.8f, V.bars[b].n);
  ledShow();
}
void renderTm() {
  static uint32_t last = 0; uint32_t now = millis(); if (now - last < 100) return; last = now;
  v09e::View V; E.view(nowMs(), V);
  int sec = (V.tm[0] - '0') * 600 + (V.tm[1] - '0') * 60 + (V.tm[3] - '0') * 10 + (V.tm[4] - '0');
  tmTime(sec, V.tmColon, V.tmBlink && (now / 250) % 2);
}
void sendEye() {
  enl::Eye9 e = {}; long now = nowMs(); v09e::View V; E.view(now, V);
  e.state = v09::eyeStateOfMood(V.mood, E.eye2); e.level = voiceLevel; e.crossPhaseMs = 0xFFFF;
  e.gazeX = V.lookX100; e.gazeY = V.lookY100;
  if (now - V.blinkAt < 200 && V.blinkAt > 0) e.flags |= enl::EF_BLINK;
  if (V.tremble) e.flags |= enl::EF_TREMBLE;
  if (V.beat) e.flags |= enl::EF_HEART;
  switch (V.m1) {
    case v09e::M1_OFF: e.shape = v09::SH_OFF; break;
    case v09e::M1_LETTER: e.shape = v09::SH_LETTER; e.letter = V.ch ? V.ch : ' '; e.letterCol = v09::C_TEAL; break;
    case v09e::M1_SONAR: e.shape = v09::SH_SONAR; for (int i = 0; i < V.nBlips; i++) if (V.blipAge100[i] < 20) e.flags |= enl::EF_PING; break;
    case v09e::M1_EQ:     // APP: knob level vs target + noise ; CYD 1 draws 0..8 high columns
      e.shape = v09::SH_COLUMNS;
      for (int k = 0; k < 5; k++) {
        if (V.eqTarget[k] == 0xFF) { int top = 1 + V.noise1000 * 7 / 1000; e.col[k] = esp_random() % (top + 1); e.colTarget[k] = 0xFF; }
        else { int d = abs(V.eqLvl[k] - V.eqTarget[k]); if (d > 10) d = 20 - d; e.col[k] = d >= 8 ? 0 : 8 - d; e.colTarget[k] = 8; }
      }
      break;
    case v09e::M1_CROSS: e.shape = v09::SH_CROSS; e.crossPeriodMs = E.g.period; e.crossPhaseMs = (uint16_t)((now - E.g.phase0) % E.g.period); break;
    default: e.shape = V.twin ? v09::SH_TWIN : v09::SH_EYE; if (V.twin && E.game == v09e::G_J10) e.flags |= enl::EF_APPROACH; break;
  }
  L.send(enl::CYD1, enl::EYE9, &e, sizeof e);
}
void sendCyd2() {
  enl::Cyd2v9 c = {}; long now = nowMs(); v09e::View V; E.view(now, V);
  c.phase = E.phase; c.eyeState = v09::eyeStateOfMood(V.mood, E.eye2); c.timeLeft = (uint16_t)max(0L, E.timeLeftMs(now) / 1000);
  if (V.hint) c.flags |= enl::DF_HINT_ICON;
  memcpy(c.letters, V.letters, 6);
  switch (V.m2) {
    case v09e::M2_START: c.view = enl::V_ARM; break;
    case v09e::M2_CAL: c.view = enl::V_CALIB; if (V.calDone) for (int i = 0; i < 5; i++) c.marks[i] = 1; break;
    case v09e::M2_LETTERS: c.view = enl::V_LETTERS;
      if (E.game == v09e::G_J1 && now < E.g.fbUntil) for (int i = 0; i < 5; i++) c.marks[i] = E.g.fb[i] ? 1 : 2; break;
    case v09e::M2_RINGS: c.view = enl::V_RINGS; for (int j = 0; j < 5; j++) c.marks[j] = V.fill[j] ? v09::colOfEngine(V.fill[j]) + 1 : 0; break;
    case v09e::M2_DOTS: c.view = enl::V_DOTS; c.dots = V.dotsFilled; c.dotsTotal = V.dotsN; break;
    case v09e::M2_MAZE: case v09e::M2_MAP: {
      c.view = enl::V_MAZE; c.mazeN = 7; c.fog = V.m2 == v09e::M2_MAZE; c.px = V.pos % 7; c.py = V.pos / 7; c.gx = V.exitCell % 7; c.gy = V.exitCell / 7;
      for (int i = 0; i < 49; i++) c.walls[i] = ~E.P.j4.cells[i] & 15;   // engine bits = open passage ; CYD 2 draws walls
      break;
    }
    case v09e::M2_BOXES: c.view = enl::V_CODE; memcpy(c.typed, V.entry, 5); c.nTyped = V.entryLen; if (V.locked) c.flags |= enl::DF_LOCKED; break;
    case v09e::M2_DIGITS: c.view = enl::V_DIGITS;
      for (int s = 0; s < 5; s++) { c.digit[s] = V.digits[s].gone ? 0xFF : V.digits[s].d; c.digitCol[s] = v09::colOfEngine(V.digits[s].c); c.marks[s] = V.digits[s].red ? 2 : 0; }
      if (V.digitsCode) { c.nTyped = V.entryLen; memset(c.typed, '*', 4); } break;
    case v09e::M2_EYE2: c.view = enl::V_EYE2; if (V.pupil) c.flags |= enl::DF_PUPIL; if (V.holding) c.flags |= enl::DF_HOLDING; if (V.sealWait) c.flags |= enl::DF_SEAL; break;
    case v09e::M2_TRACE: c.view = enl::V_TRACE; c.marks[0] = V.gotV; c.marks[1] = V.gotH; break;
    case v09e::M2_FRAG: c.view = enl::V_FRAG; c.digit[0] = V.fragDigit; c.digitCol[0] = v09::colOfEngine(V.fragColour); break;
    case v09e::M2_END: c.view = V.won ? enl::V_END : enl::V_LOSE; c.hints = V.bulbs; c.timeUsed = (uint16_t)((E.endElapsed + 999) / 1000); break;
    default: c.view = enl::V_BLANK; break;
  }
  L.send(enl::CYD2, enl::CYD2_V9, &c, sizeof c);
}
