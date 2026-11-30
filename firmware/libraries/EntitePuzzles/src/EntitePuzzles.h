// EntitePuzzles.h — puzzle logic of the Entité case, pure C++ (no Arduino): used by the hub / 2nd S3 firmware
// AND by the host simulation harness (tools/test_puzzles.cpp). Times are milliseconds from any monotonic clock.
#pragma once
#include <stdint.h>
#include <string>
#include <vector>
#include <algorithm>
#include <EntiteGame.h>

namespace entite {

// =====================================================================================================================
// 2nd S3: banana-plug tracker. Input = raw matrix scan (socket of each cable, -1 out, -2 ambiguous).
// Output = "jack entry" events (a plug ENTERS a jack) = one Simon touch.
// Root-cause fix (Simon bug, Nov 30): the old 3-scan (30 ms) debounce turned a short contact drop while a plug sits in a
// jack (wiggle / spring bounce, typically 30–100 ms) into an "unplug + plug again" = a SECOND touch of the same jack.
// Now: a plug must stay OUT for OUT_MS before it counts as removed, IN for IN_MS (2 scans) before it counts as inserted (a quick 150 ms dab with spring bounce must still count);
// "ambiguous" (-2, plug touching 2 jacks) never commits; states seen at boot never make events.
struct PlugTracker {
  static const uint16_t IN_MS = 20, OUT_MS = 150, BOOT_QUIET_MS = 400;
  int8_t stable[5], raw[5]; uint32_t since[5]; uint32_t t0 = 0; bool started = false;
  PlugTracker() { for (int c = 0; c < 5; c++) { stable[c] = raw[c] = -1; since[c] = 0; } }
  // returns number of entry events written in ev[] (jack index 0..4), at most 5
  int update(uint32_t now, const int8_t cur[5], int8_t ev[5]) {
    if (!started) { started = true; t0 = now; }
    bool quiet = now - t0 < BOOT_QUIET_MS; int n = 0;
    for (int c = 0; c < 5; c++) {
      if (cur[c] != raw[c]) { raw[c] = cur[c]; since[c] = now; }
      if (raw[c] == stable[c] || raw[c] == -2) continue;
      uint32_t need = quiet ? IN_MS : raw[c] >= 0 ? IN_MS : OUT_MS;
      if (now - since[c] < need) continue;
      stable[c] = raw[c];
      if (raw[c] >= 0 && !quiet) ev[n++] = raw[c];
    }
    return n;
  }
};

// =====================================================================================================================
// Hub: receiver of the 2nd S3 event rings (keys and touches). The S3 sends its boot id; a new boot id (S3 rebooted, e.g.
// brown-out when a servo moves) resyncs the counters INSTEAD of replaying stale / zero-filled ring entries
// (old firmware: a reboot made the hub read up to 4 stale entries; empty entries were 0 = jack 1 = "first colour").
struct RingRx {
  uint32_t boot = 0; uint8_t seq = 0; bool init = false; bool rebooted = false;   // rebooted: set on a NEW boot id (caller clears it)
  // returns how many of the newest ring entries (ring[4-n..3]) are new; 0 on first packet / new boot
  int take(uint32_t bootId, uint8_t newSeq) {
    if (init && bootId != boot) rebooted = true;   // touches made during the reboot are lost: the hub replays the Simon round
    if (!init || bootId != boot) { init = true; boot = bootId; seq = newSeq; return 0; }
    uint8_t n = newSeq - seq; seq = newSeq; return n > 4 ? 4 : n;   // >4 lost: keep the 4 newest (ring size)
  }
};
static const uint8_t RING_EMPTY = 0xFF;

// =====================================================================================================================
// Simon (step 3). Same rules as js/app.js v0.5.4 (start/target/speedup/last-round reversed, fail = replay the round),
// with longer input windows on the real case on purpose (moving a banana plug takes longer than tapping a screen).
struct SimonTiming { int first, between; };
static inline SimonTiming simonHwTiming(const SimonTier &t) { return {t.first + 4000, t.between + 3500}; }   // moyen 12/6 s, difficile 10/5.5 s

struct SimonCore {
  enum Ph : uint8_t { S_OFF, S_WAIT, S_PLAY, S_INPUT, S_DONE };
  enum Ev : uint8_t { S_NONE, S_PLAY_START, S_NOTE, S_INPUT_OPEN, S_TIMEOUT, S_IGNORED, S_OK, S_FAIL, S_ROUND, S_ROUND_REVERSED, S_SOLVED };
  std::vector<int> seq; SimonTier tier; SimonTiming tm;
  Ph ph = S_OFF; int len = 0, round = 0; std::vector<int> input;
  uint32_t t0 = 0, deadline = 0, resumeAt = 0; int stepMs = SIMON_STEP_MS, gapMs = SIMON_GAP_MS, lastNote = -1;
  int fails = 0, timeouts = 0, ignored = 0;
  void begin(const std::vector<int> &s, const SimonTier &t, uint32_t now) {
    seq = s; tier = t; tm = simonHwTiming(t); ph = S_WAIT; len = t.start; round = 0; input.clear(); resumeAt = now; fails = timeouts = ignored = 0;
  }
  bool reversed() const { return tier.lastReversed && len == tier.target; }
  int want(int i) const { return reversed() ? seq[len - 1 - i] : seq[i]; }
  int beatMs() const { return SIMON_SWEEPS * SIMON_LEDS * stepMs; }
  int perMs() const { return beatMs() + gapMs; }
  void replay(uint32_t now, uint32_t delayMs) { if (ph == S_OFF || ph == S_DONE) return; ph = S_WAIT; input.clear(); resumeAt = now + delayMs; }
  // blocked = a voice line is still playing (the round waits for it)
  Ev tick(uint32_t now, bool blocked, int *note = nullptr) {
    if (ph == S_WAIT && !blocked && (int32_t)(now - resumeAt) >= 0) {
      double f = tier.speedup ? std::pow(SIMON_SPEEDUP, round) : 1;
      stepMs = std::max(SIMON_STEP_MIN, (int)std::lround(SIMON_STEP_MS * f)); gapMs = std::max(SIMON_GAP_MIN, (int)std::lround(SIMON_GAP_MS * f));
      ph = S_PLAY; t0 = now; input.clear(); lastNote = -1; return S_PLAY_START;
    }
    if (ph == S_PLAY) {
      int t = (int)(now - t0), k = t / perMs();
      if (k < len && k != lastNote && t - k * perMs() < beatMs()) { lastNote = k; if (note) *note = seq[k]; return S_NOTE; }
      if (t >= len * perMs()) { ph = S_INPUT; deadline = now + tm.first; return S_INPUT_OPEN; }
    }
    if (ph == S_INPUT && (int32_t)(now - deadline) > 0) { timeouts++; fail(now); return S_TIMEOUT; }
    return S_NONE;
  }
  void fail(uint32_t now) { fails++; ph = S_WAIT; input.clear(); resumeAt = now + 1400; }
  Ev touch(uint32_t now, int s) {
    if (ph != S_INPUT) { ignored++; return S_IGNORED; }          // during playback / pause: does not count (as on the web)
    if (s < 0 || s > 4 || s != want((int)input.size())) { fail(now); return S_FAIL; }
    input.push_back(s);
    if ((int)input.size() < len) { deadline = now + tm.between; return S_OK; }
    if (len >= tier.target) { ph = S_DONE; return S_SOLVED; }
    len++; round++; ph = S_WAIT; input.clear(); resumeAt = now + 700;
    return reversed() ? S_ROUND_REVERSED : S_ROUND;
  }
};

// =====================================================================================================================
// Steps 4 / 10: banana patch. plug[c] = jack of cable c (-1 out). Hardware rule: the step starts only once every cable is
// back in its own jack (cable c in jack c) — the web resets the cables itself ("straightCables"); a real case cannot.
static inline bool patchRest(const int8_t plug[5]) { for (int c = 0; c < 5; c++) if (plug[c] != c) return false; return true; }
static inline bool patchSolved(const Patch &p, const int8_t plug[5]) {
  for (int c = 0; c < 5; c++) { if (p.req[c] == REQ_FREE) continue; if (p.req[c] == REQ_OUT ? plug[c] != -1 : plug[c] != p.req[c]) return false; }
  return true;
}

// =====================================================================================================================
// Steps 1 / 8: letters on the 5 knobs. pos = ring index (0..19) per knob, target = ring index per knob.
static inline int lettersRight(const int pos[5], const int target[5]) { int ok = 0; for (int i = 0; i < 5; i++) ok += pos[i] == target[i]; return ok; }
static inline int ringStep(int pos, int d) { return ((pos + d) % DETENTS + DETENTS) % DETENTS; }

// =====================================================================================================================
// Steps 6 / 11: 4-digit code on the keypad. '*' or 'D' erases; other letters and '#' do nothing; 4th digit = check.
struct CodeEntry {
  std::string typed; uint32_t lockUntil = 0;
  enum Res : uint8_t { C_NONE, C_LOCKED, C_DIGIT, C_CLEARED, C_RIGHT, C_WRONG };
  Res key(uint32_t now, char k, const std::string &want, uint32_t lockMs = KEYPAD_LOCK_MS) {
    if ((int32_t)(now - lockUntil) < 0) return C_LOCKED;
    if (k == '*' || k == 'D') { typed.clear(); return C_CLEARED; }
    if (k < '0' || k > '9') return C_NONE;
    typed += k; if (typed.size() < 4) return C_DIGIT;
    bool ok = typed == want; typed.clear(); if (!ok) lockUntil = now + lockMs; return ok ? C_RIGHT : C_WRONG;
  }
};

// =====================================================================================================================
// Step 7: two keys. Green signal after 0 (moyen) or 2 (difficile) false "now!" alerts. ensemble: both keys within 1 s.
// legere / lourde: keyOrder. Any key before green, wrong order or too slow = fail; then both keys must go back upright.
struct KeysCore {
  enum Ph : uint8_t { K_WAIT_CUE, K_ARMED, K_GREEN, K_DONE };
  enum Ev : uint8_t { K_NONE, K_FALSE_ALERT, K_SIGNAL, K_TOO_EARLY, K_WRONG_ORDER, K_NOT_TOGETHER, K_FIRST_OK, K_SOLVED };
  Ph ph = K_WAIT_CUE; bool together = true; int order[2] = {0, 1}; int alertsLeft = 0; bool waitRelease = false;
  uint32_t nextAt = 0, first = 0; std::vector<int> turned;
  void begin(bool ensemble, const int keyOrder[2], bool hard) { ph = K_WAIT_CUE; together = ensemble; order[0] = keyOrder[0]; order[1] = keyOrder[1]; alertsLeft = hard ? 2 : 0; waitRelease = false; turned.clear(); }
  void arm(uint32_t now, uint32_t rnd) { ph = K_ARMED; turned.clear(); first = 0; nextAt = now + (alertsLeft ? 1600 + rnd % 1200 : 1800 + rnd % 1400); }
  // locks = bit0 key I turned, bit1 key II turned; voiceIdle = no voice playing
  Ev tick(uint32_t now, uint8_t locks, bool voiceIdle, uint32_t rnd) {
    if (waitRelease) { if ((locks & 3) == 0) { waitRelease = false; arm(now, rnd); } return K_NONE; }
    if (ph == K_ARMED && (int32_t)(now - nextAt) >= 0 && voiceIdle) {
      if (alertsLeft) { alertsLeft--; nextAt = now + 1600 + rnd % 1200; return K_FALSE_ALERT; }
      ph = K_GREEN; return K_SIGNAL;
    }
    return K_NONE;
  }
  Ev turn(uint32_t now, int k) {
    if (ph == K_DONE || waitRelease) return K_NONE;   // before the intro ends = too early too (as before)
    if (std::find(turned.begin(), turned.end(), k) != turned.end()) return K_NONE;
    if (ph != K_GREEN) { waitRelease = true; ph = K_ARMED; return K_TOO_EARLY; }
    if (!together && k != order[turned.size()]) { waitRelease = true; ph = K_ARMED; return K_WRONG_ORDER; }
    turned.push_back(k);
    if (turned.size() == 1) { first = now; return K_FIRST_OK; }
    if (together && now - first > (uint32_t)KEYS_WINDOW_MS) { waitRelease = true; ph = K_ARMED; return K_NOT_TOGETHER; }
    ph = K_DONE; return K_SOLVED;
  }
};

}  // namespace entite
