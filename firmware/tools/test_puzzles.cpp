// test_puzzles.cpp — host simulation harness of the Entité puzzles (pure logic of EntitePuzzles.h + EntiteGame.h).
// Build + run: tools/test_puzzles.sh. Exit code 0 = every check passed. Real hardware is NOT simulated exactly:
// the banana-plug contact model (bounce, wiggle drops, transit) is an assumption, see README "Limites".
#include "EntiteGame.h"
#include "EntitePuzzles.h"
#include "EntiteText.h"
#include <regex>
#include <cstdio>
#include <cstring>
#include <random>
#include <set>
#include <cstdlib>
static bool DBG = getenv("SIMDBG") != nullptr;
using namespace entite;

static int failures = 0, checks = 0;
#define CHECK(cond, ...) do { checks++; if (!(cond)) { failures++; if (failures < 40) { printf("  FAIL %s:%d: ", __FILE__, __LINE__); printf(__VA_ARGS__); printf("\n"); } } } while (0)

// ============================ Simon: physical plug + 2nd S3 scan + ESP-NOW + hub simulation ============================
// Old 2nd-S3 logic (firmware 668a21e), kept here only to show the root cause.
struct OldTracker {
  int8_t stable[5], raw[5], cnt[5];
  OldTracker() { for (int c = 0; c < 5; c++) { stable[c] = -1; raw[c] = -1; cnt[c] = 0; } }
  int update(uint32_t, const int8_t now[5], int8_t ev[5]) {
    int n = 0;
    for (int c = 0; c < 5; c++) {
      if (now[c] != raw[c]) { raw[c] = now[c]; cnt[c] = 0; continue; }
      if (cnt[c] < 3 && ++cnt[c] == 3 && stable[c] != now[c]) { if (now[c] >= 0) ev[n++] = now[c]; stable[c] = now[c]; }
    }
    return n;
  }
};

struct World {   // physical cables: where each plug is, and contact noise
  int8_t jack[5];                   // jack the plug is IN (mechanically), -1 = in the hand / hanging
  std::vector<std::pair<uint32_t, uint32_t>> drop[5];   // contact lost during [a,b) while in a jack
  std::vector<std::pair<uint32_t, uint32_t>> amb[5];    // plug touches 2 jacks during [a,b) (transit)
  int8_t read(int c, uint32_t t) const {
    for (auto &a : amb[c]) if (t >= a.first && t < a.second) return -2;
    if (jack[c] < 0) return -1;
    for (auto &d : drop[c]) if (t >= d.first && t < d.second) return -1;
    return jack[c];
  }
};

struct SimCfg { bool newTracker = true, newRing = true, hwTiming = true; bool wiggle = true, bounce = true, transitAmb = true; double loss = 0.15; bool reboot = false; int target = 22; bool forceFirst0 = false; };
struct SimResult { int rounds = 0, fails = 0, timeouts = 0, wrongTouch = 0, firstColourFails = 0; bool solved = false; uint32_t ms = 0; };

static SimResult simulateSimon(uint32_t seed, const SimCfg &cfg) {
  std::mt19937 rng(seed * 2654435761u + 7); auto U = [&](int a, int b) { return std::uniform_int_distribution<int>(a, b)(rng); };
  std::vector<int> seq; for (int i = 0; i < cfg.target; i++) seq.push_back(U(0, 4));
  if (cfg.forceFirst0) seq[0] = 0;
  SimonTier tier = SIMON_MOYEN; tier.start = 1; tier.target = cfg.target;
  SimonCore S; S.begin(seq, tier, 0);
  if (!cfg.hwTiming) S.tm = {tier.first, tier.between};
  World W; for (int c = 0; c < 5; c++) W.jack[c] = c;   // rest: cable c in jack c
  PlugTracker NT; OldTracker OT;
  // 2nd S3 state
  uint32_t boot = 1; uint8_t tseq = 0, ring[4]; memset(ring, cfg.newRing ? RING_EMPTY : 0, 4);
  RingRx rx; uint8_t oldSeen = 0; bool oldInit = false;   // old hub logic: no boot id
  bool dirty = false; uint32_t lastSend = 0;
  struct Pkt { uint32_t at, boot; uint8_t seq, ring[4]; }; std::vector<Pkt> air;
  // player
  enum PlSt { IDLE, PULL, TRANSIT, HOLD } pst = IDLE; uint32_t pAt = U(300, 1500); int pCable = -1, pTarget = -1; int nextIdx = 0;
  
  SimResult R; uint32_t rebootAt = cfg.reboot ? 20000 + U(0, 20000) : 0xFFFFFFFF; bool rebooting = false;
  for (uint32_t t = 0; t < 30u * 60u * 1000u; t++) {
    // ---- hub Simon tick
    if (t % 5 == 0) {
      SimonCore::Ev e = S.tick(t, false);
      if (e == SimonCore::S_TIMEOUT) { R.timeouts++; R.fails++; }
      if (DBG && e) printf("%u HUB tick ev %d\n", t, e);
      if (e == SimonCore::S_INPUT_OPEN) { nextIdx = 0; if (pst == IDLE) pAt = t + U(300, 1500); }
      
      if (S.ph == SimonCore::S_DONE) { R.solved = true; R.ms = t; break; }
    }
    // ---- 2nd S3 reboot (brown-out model)
    if (t == rebootAt) { rebooting = true; }
    if (rebooting && t == rebootAt + 300) { rebooting = false; boot++; tseq = 0; memset(ring, cfg.newRing ? RING_EMPTY : 0, 4); NT = PlugTracker(); OT = OldTracker(); dirty = true; }
    // ---- 2nd S3 scan every 10 ms
    if (!rebooting && t % 10 == 0) {
      int8_t cur[5], ev[5]; for (int c = 0; c < 5; c++) cur[c] = W.read(c, t);
      int n = cfg.newTracker ? NT.update(t, cur, ev) : OT.update(t, cur, ev);
      for (int i = 0; i < n; i++) { if (DBG) printf("%u S3 entry jack %d\n", t, ev[i]); memmove(ring, ring + 1, 3); ring[3] = ev[i]; tseq++; dirty = true; }
    }
    if (!rebooting && (dirty || t - lastSend >= 250)) { lastSend = t; dirty = false; if (U(0, 999) >= cfg.loss * 1000) { Pkt p = {t + (uint32_t)U(2, 8), boot, tseq, {ring[0], ring[1], ring[2], ring[3]}}; air.push_back(p); } }
    // ---- hub receives
    for (size_t i = 0; i < air.size();) {
      if (air[i].at != t) { i++; continue; }
      Pkt p = air[i]; air.erase(air.begin() + i);
      int n;
      if (cfg.newRing) { n = rx.take(p.boot, p.seq); if (rx.rebooted) { rx.rebooted = false; S.replay(t, 800); if (DBG) printf("%u HUB 2nd S3 rebooted: replay\n", t); } }
      else { if (!oldInit) { oldInit = true; oldSeen = p.seq; n = 0; } else { uint8_t d = p.seq - oldSeen; n = d > 4 ? 4 : d; oldSeen = p.seq; } }
      for (int k = 4 - n; k < 4; k++) {
        if (p.ring[k] == RING_EMPTY) continue;
        int wantNow = S.ph == SimonCore::S_INPUT ? S.want((int)S.input.size()) : -1; int idx = (int)S.input.size();
        SimonCore::Ev e = S.touch(t, p.ring[k]); if (DBG) printf("%u HUB touch %d want %d -> ev %d (len %d)\n", t, p.ring[k], wantNow, e, S.len);
        if (e == SimonCore::S_FAIL) { R.fails++; R.wrongTouch++; if (idx == 0 || wantNow == seq[0]) R.firstColourFails++; }
        if (e == SimonCore::S_ROUND || e == SimonCore::S_ROUND_REVERSED || e == SimonCore::S_SOLVED) R.rounds++;
      }
    }
    // ---- player (perfect memory; only the physical gesture is imperfect)
    if (S.ph != SimonCore::S_INPUT && pst == IDLE) continue;
    if (t < pAt) continue;
    if (pst == IDLE) {
      // the player does not read the hub: own index, reset only when a new playback starts (INPUT_OPEN)
      if (S.ph != SimonCore::S_INPUT || nextIdx >= S.len) continue;
      pTarget = S.want(nextIdx); if (DBG) printf("%u PLAYER goes for jack %d (idx %d)\n", t, pTarget, nextIdx);
      int occupant = -1; for (int c = 0; c < 5; c++) if (W.jack[c] == pTarget) occupant = c;
      if (occupant >= 0) { pCable = occupant; W.jack[pCable] = -1; pst = TRANSIT; pAt = t + U(220, 600); }   // pull it out, push it back
      else {
        int inHand = -1; for (int c = 0; c < 5; c++) if (W.jack[c] < 0) inHand = c;
        if (inHand >= 0) { pCable = inHand; pst = TRANSIT; pAt = t + U(250, 800); }
        else { pCable = U(0, 4); W.jack[pCable] = -1; pst = TRANSIT; pAt = t + U(300, 900); }
        if (cfg.transitAmb && U(0, 3) == 0) { uint32_t a = pAt - U(20, 60); W.amb[pCable].push_back({a, a + U(5, 25)}); }
      }
    } else if (pst == TRANSIT) {
      W.jack[pCable] = pTarget; W.drop[pCable].clear();
      if (cfg.bounce) { uint32_t a = t; for (int k = U(0, 5); k > 0; k--) { a += U(2, 8); uint32_t b = a + U(2, 15); W.drop[pCable].push_back({a, b}); a = b; } }
      uint32_t hold = U(150, 1500);
      if (cfg.wiggle) { uint32_t a = t + 60; for (int k = U(0, 3); k > 0; k--) { a += U(50, 400); uint32_t b = a + U(20, 100); W.drop[pCable].push_back({a, b}); a = b; } }   // separate drops, each 20-100 ms
      pst = HOLD; pAt = t + hold; nextIdx++;
    } else if (pst == HOLD) {
      // wiggles may continue after we "let go" if the plug stays in: keep them only within the hold
      if (U(0, 1)) { W.jack[pCable] = -1; W.drop[pCable].clear(); }   // pull it out (else leave it plugged)
      pst = IDLE; pAt = t + U(100, 700);
    }
  }
  return R;
}

static void testSimon() {
  printf("[Simon] %d-round runs (target 22 => 21 rounds after the first), plug model: bounce + wiggle drops 20-100 ms + transit contact, 15%% ESP-NOW loss\n", 22);
  int n = 120; SimResult tot; int solved = 0, minRounds = 999;
  for (int s = 1; s <= n; s++) { SimCfg c; c.forceFirst0 = s % 2; SimResult r = simulateSimon(s, c); tot.fails += r.fails; tot.timeouts += r.timeouts; tot.firstColourFails += r.firstColourFails; solved += r.solved; minRounds = std::min(minRounds, r.rounds); }
  printf("  NEW firmware : %d/%d runs solved, fewest rounds in a run %d, fails %d (timeouts %d, first-colour %d)\n", solved, n, minRounds, tot.fails, tot.timeouts, tot.firstColourFails);
  CHECK(solved == n && tot.fails == 0, "new firmware must solve every run with 0 fails");
  CHECK(minRounds >= 20, "at least 20 rounds in a row");
  // root cause demonstrations
  SimResult o; int os = 0; for (int s = 1; s <= n; s++) { SimCfg c; c.newTracker = false; c.newRing = false; c.forceFirst0 = s % 2; SimResult r = simulateSimon(s, c); o.fails += r.fails; o.wrongTouch += r.wrongTouch; o.firstColourFails += r.firstColourFails; os += r.solved; }
  printf("  OLD 2nd-S3 debounce (30 ms) : %d/%d runs solved within 30 min, wrong touches %d (first colour %d)  <- bug reproduced\n", os, n, o.wrongTouch, o.firstColourFails);
  CHECK(o.wrongTouch > 0, "old logic should reproduce the bug under wiggle");
  SimResult ow; for (int s = 1; s <= n; s++) { SimCfg c; c.newTracker = false; c.newRing = false; c.wiggle = false; c.bounce = true; SimResult r = simulateSimon(s, c); ow.wrongTouch += r.wrongTouch; }
  printf("  OLD logic, no wiggle (bounce only) : wrong touches %d  (bug needs contact drops > 30 ms)\n", ow.wrongTouch);
  SimResult rb, rbo; for (int s = 1; s <= n; s++) { SimCfg c; c.reboot = true; c.forceFirst0 = true; SimResult r = simulateSimon(s, c); rb.wrongTouch += r.wrongTouch; c.newRing = false; c.newTracker = false; c.wiggle = false; c.bounce = false; c.transitAmb = false; r = simulateSimon(s, c); rbo.wrongTouch += r.wrongTouch; rbo.firstColourFails += r.firstColourFails; }
  printf("  2nd S3 reboot mid-game : NEW wrong touches %d ; OLD (no boot id, clean plugs) wrong touches %d (first colour %d)\n", rb.wrongTouch, rbo.wrongTouch, rbo.firstColourFails);
  CHECK(rb.wrongTouch == 0, "reboot must not inject touches");
  SimResult wt; for (int s = 1; s <= n; s++) { SimCfg c; c.hwTiming = false; SimResult r = simulateSimon(s, c); wt.timeouts += r.timeouts; }
  printf("  NEW tracker with WEB windows (8 s / 2.5 s) : timeouts %d  (why the case uses %d s / %d s)\n", wt.timeouts, simonHwTiming(SIMON_MOYEN).first / 1000, simonHwTiming(SIMON_MOYEN).between / 1000);
  // unit cases on the tracker
  { PlugTracker T; int8_t ev[5]; int8_t cur[5] = {0, 1, 2, 3, 4}; uint32_t t = 0; int n0 = 0;
    for (; t < 1000; t += 10) n0 += T.update(t, cur, ev);
    CHECK(n0 == 0, "boot state makes no touch (got %d)", n0);
    int n1 = 0; cur[0] = -1; for (int k = 0; k < 9; k++, t += 10) n1 += T.update(t, cur, ev);   // 90 ms drop
    cur[0] = 0; for (int k = 0; k < 20; k++, t += 10) n1 += T.update(t, cur, ev);
    CHECK(n1 == 0, "90 ms contact drop is not a new touch (got %d)", n1);
    int n2 = 0; cur[0] = -1; for (int k = 0; k < 25; k++, t += 10) n2 += T.update(t, cur, ev);   // 250 ms out
    cur[0] = 0; for (int k = 0; k < 20; k++, t += 10) { int m = T.update(t, cur, ev); n2 += m; if (m) CHECK(ev[0] == 0, "jack 1 event"); }
    CHECK(n2 == 1, "real pull + push back in the SAME jack = 1 touch (got %d)", n2);
    int n3 = 0; cur[1] = -2; for (int k = 0; k < 30; k++, t += 10) n3 += T.update(t, cur, ev); cur[1] = 3; cur[3] = -1;
    for (int k = 0; k < 30; k++, t += 10) { int m = T.update(t, cur, ev); n3 += m; if (m) CHECK(ev[0] == 3, "moved cable event on jack 4"); }
    CHECK(n3 == 1, "ambiguous then jack 4 = 1 touch (got %d)", n3); }
  { RingRx r; CHECK(r.take(7, 5) == 0, "first packet"); CHECK(r.take(7, 6) == 1, "+1"); CHECK(r.take(7, 6) == 0, "dup"); CHECK(r.take(9, 0) == 0 && r.rebooted, "new boot resync"); CHECK(r.take(9, 10) == 4, "cap 4"); CHECK(r.take(9, 4) == 4, "wrap"); }
  // reversed last round (difficile)
  { SimonCore S; std::vector<int> q = {0, 3, 1, 4, 2, 2}; S.begin(q, SIMON_DIFF, 0); S.len = 6; S.ph = SimonCore::S_INPUT; S.deadline = 99999;
    CHECK(S.reversed(), "last round reversed"); bool ok = true; for (int i = 5; i >= 0; i--) { auto e = S.touch(10, q[i]); ok &= (i ? e == SimonCore::S_OK : e == SimonCore::S_SOLVED); } CHECK(ok, "reversed input solves"); }
}

// ============================ other puzzles, all seeds ============================
static const char *NEXT_ALPHA = "ABCDEFGHIJLMNOPRSTUV";
static void testLetters(const Run &R) {
  for (auto &th : THEMES) for (auto w : th) for (int i = 0; i < 5; i++) CHECK(ringIdx(w[i]) >= 0, "theme word %s letter %c not on the ring", w, w[i]);
  for (auto w : WORDS) for (int i = 0; i < 5; i++) CHECK(ringIdx(w[i]) >= 0, "word %s letter %c not on the ring", w, w[i]);
  // v0.6.2 (Pascal 1 dec.): exactly 20 simple singular words; every theme word is one of them; no duplicate
  CHECK(WORDS.size() == 20, "WORDS has %d words, want 20", (int)WORDS.size());
  for (size_t i = 0; i < WORDS.size(); i++) for (size_t j = i + 1; j < WORDS.size(); j++) CHECK(strcmp(WORDS[i], WORDS[j]), "duplicate word %s", WORDS[i]);
  for (auto &th : THEMES) for (auto w : th) { bool in = false; for (auto x : WORDS) in |= !strcmp(x, w); CHECK(in, "theme word %s not in WORDS", w); }
  // hint 3 (steps 1 and 8) says the 1st AND 2nd letter of the answer
  auto lc = [](char c) { return std::string("lettre_") + (char)(c + 32); };
  auto h1 = hint3Letters(R, 1), h8 = hint3Letters(R, 8);
  CHECK(h1.size() == 4 && h1[0] == "hint3_mot_melange" && h1[1] == lc(R.word1[0]) && h1[2] == "hint3_deuxieme_lettre" && h1[3] == lc(R.word1[1]), "seed %u hint3 step 1", R.seed);
  CHECK(h8.size() == 4 && h8[0] == "hint3_mot_melange" && h8[1] == lc(RING[R.enc2[0]]) && h8[2] == "hint3_deuxieme_lettre" && h8[3] == lc(RING[R.enc2[1]]), "seed %u hint3 step 8", R.seed);
  std::string a = R.scramble, b = R.word1; std::sort(a.begin(), a.end()); std::sort(b.begin(), b.end());
  CHECK(a == b && R.scramble != R.word1, "seed %u scramble %s is a real mix of %s", R.seed, R.scramble.c_str(), R.word1.c_str());
  int tgt1[5]; for (int i = 0; i < 5; i++) tgt1[i] = ringIdx(R.word1[i]);
  CHECK(lettersRight(tgt1, R.enc1) == 5, "seed %u enc1 target", R.seed);
  // step 8: independent re-derivation
  std::string w = R.word, exp = w;
  if (R.vWord == "suivante") for (auto &ch : exp) { const char *p = strchr(NEXT_ALPHA, ch); ch = p[1] ? p[1] : 'A'; }
  for (int i = 0; i < 5; i++) CHECK(RING[R.enc2[i]] == exp[i], "seed %u cryptex %s (%s) knob %d", R.seed, R.word.c_str(), R.vWord.c_str(), i + 1);
  std::string sp = R.spell; if (R.vWord == "envers") std::reverse(sp.begin(), sp.end()); CHECK(sp == R.word, "spelling");
  // turning from a random start with the shortest way reaches the target
  int pos[5]; std::mt19937 g(R.seed); for (int i = 0; i < 5; i++) { pos[i] = g() % DETENTS; int d = (R.enc2[i] - pos[i] + DETENTS) % DETENTS; int st = d <= 10 ? 1 : -1; int n = d <= 10 ? d : DETENTS - d; for (int k = 0; k < n; k++) pos[i] = ringStep(pos[i], st); }
  CHECK(lettersRight(pos, R.enc2) == 5, "turning reaches target");
}
static void testTrap(const Run &R) {
  int cnt[3] = {0, 0, 0}; for (int h = 0; h < 10; h++) cnt[R.bar[h]]++;
  int most = 0, least = 0; for (int c = 1; c < 3; c++) { if (cnt[c] > cnt[most]) most = c; if (cnt[c] < cnt[least]) least = c; }
  int mid = 3 - most - least;
  CHECK(cnt[most] > cnt[mid] && cnt[mid] > cnt[least], "seed %u counts distinct", R.seed);
  int want = R.vTrap == "frequente" ? most : R.vTrap == "rare" ? least : R.vTrap == "moyenne" ? mid : R.bar[0];
  CHECK(R.trapColors[R.trap] == want && R.trapColors[1 - R.trap] != want, "seed %u trap rule %s", R.seed, R.vTrap.c_str());
}
static void testPatch(const Run &R) {
  int8_t rest[5] = {0, 1, 2, 3, 4};
  for (const Patch *p : {&R.patch1, &R.patch2}) {
    CHECK(!patchSolved(*p, rest), "seed %u patch %s already solved at rest", R.seed, p->kind.c_str());
    // physical solution from rest: pull every cable that must move or leave, free target jacks, then plug targets
    int8_t pl[5]; memcpy(pl, rest, 5);
    for (int c = 0; c < 5; c++) if (p->req[c] != REQ_FREE && p->req[c] != c) pl[c] = -1;
    for (int c = 0; c < 5; c++) if (p->req[c] >= 0) { for (int o = 0; o < 5; o++) if (o != c && pl[o] == p->req[c]) { CHECK(p->req[o] == REQ_FREE, "seed %u occupant must be free", R.seed); pl[o] = -1; } pl[c] = p->req[c]; }
    std::set<int> used; bool uniq = true; for (int c = 0; c < 5; c++) if (pl[c] >= 0) uniq &= used.insert(pl[c]).second;
    CHECK(uniq && patchSolved(*p, pl), "seed %u patch %s solvable", R.seed, p->kind.c_str());
    if (p->kind == "serie") { int A = -1; for (int c = 0; c < 5; c++) if (p->req[c] >= 0) A = c; int dig = -1; sscanf(p->cues.back().c_str(), "chiffre_%d", &dig); int rank = -1; for (int i = 0; i < 4; i++) if (R.digits[i] == dig) rank = i; CHECK(rank == p->req[A], "seed %u serie rank", R.seed); }
  }
}
static void testCodes(const Run &R) {
  const int *f = R.frags; char c1[5] = {}, c2[5] = {};
  for (int i = 0; i < 4; i++) c1[i] = '0' + (R.vCode1 == "ordre" ? f[i] : R.vCode1 == "envers" ? f[3 - i] : (f[i] + 1) % 10);
  for (int i = 0; i < 4; i++) c2[i] = '0' + (R.vCode2 == "envers" ? f[3 - i] : R.vCode2 == "rotation" ? f[(i + 2) % 4] : (f[i] + R.digits[3]) % 10);
  CHECK(R.code1 == c1 && R.code2 == c2, "seed %u codes %s/%s vs %s/%s", R.seed, R.code1.c_str(), R.code2.c_str(), c1, c2);
  for (int i = 0; i < 4; i++) CHECK(R.decoyFrags[i] != f[i], "seed %u decoy fragment %d equals the true one", R.seed, i);
  CodeEntry E; uint32_t t = 0; std::string wrong = R.code1; wrong[3] = wrong[3] == '9' ? '0' : wrong[3] + 1;
  for (char k : wrong) E.key(t, k, R.code1);
  CHECK(E.key(t + 100, '1', R.code1) == CodeEntry::C_LOCKED, "locked after wrong");
  t += KEYPAD_LOCK_MS + 1; E.key(t, '5', R.code1); E.key(t, '*', R.code1); CHECK(E.typed.empty(), "* clears");
  E.key(t, '#', R.code1); E.key(t, 'A', R.code1); CHECK(E.typed.empty(), "# and A ignored");
  CodeEntry::Res r = CodeEntry::C_NONE; for (char k : R.code1) r = E.key(t, k, R.code1); CHECK(r == CodeEntry::C_RIGHT, "right code");
}
static void testKeys(const Run &R) {
  bool ens = R.vKeys == "ensemble";
  int exp0 = R.vKeys == "lourde" ? (R.digits[0] > R.digits[1] ? 0 : 1) : R.vKeys == "legere" ? (R.digits[0] < R.digits[1] ? 0 : 1) : 0;
  if (!ens) CHECK(R.keyOrder[0] == exp0 && R.keyOrder[1] == 1 - exp0, "seed %u key order %s", R.seed, R.vKeys.c_str());
  KeysCore K; K.begin(ens, R.keyOrder, R.hard); uint32_t t = 0;
  CHECK(K.turn(t, 0) == KeysCore::K_TOO_EARLY, "turn during intro = too early");
  K.tick(t += 50, 1, true, 5); CHECK(K.waitRelease, "must release"); K.tick(t += 50, 0, true, 5); CHECK(!K.waitRelease && K.ph == KeysCore::K_ARMED, "re-armed");
  int alerts = 0; KeysCore::Ev e = KeysCore::K_NONE; for (int i = 0; i < 20000 && e != KeysCore::K_SIGNAL; i++) { e = K.tick(t += 10, 0, true, 7); alerts += e == KeysCore::K_FALSE_ALERT; }
  CHECK(e == KeysCore::K_SIGNAL && alerts == (R.hard ? 2 : 0), "seed %u false alerts %d", R.seed, alerts);
  if (ens) { CHECK(K.turn(t, 1) == KeysCore::K_FIRST_OK, "first"); CHECK(K.turn(t + 1500, 0) == KeysCore::K_NOT_TOGETHER, "1.5 s apart fails");
    K.tick(t += 1600, 0, true, 1); for (int i = 0; i < 400 && K.ph != KeysCore::K_GREEN; i++) K.tick(t += 10, 0, true, 1);
    CHECK(K.turn(t, 0) == KeysCore::K_FIRST_OK && K.turn(t + 400, 1) == KeysCore::K_SOLVED, "together solves"); }
  else { CHECK(K.turn(t, 1 - R.keyOrder[0]) == KeysCore::K_WRONG_ORDER, "wrong first key");
    K.tick(t += 100, 0, true, 1); for (int i = 0; i < 400 && K.ph != KeysCore::K_GREEN; i++) K.tick(t += 10, 0, true, 1);
    CHECK(K.turn(t, R.keyOrder[0]) == KeysCore::K_FIRST_OK && K.turn(t + 3000, R.keyOrder[1]) == KeysCore::K_SOLVED, "order solves"); }
}
static void testMazes(const Run &R) {
  for (const Maze *m : {&R.maze1, &R.maze2}) for (int y = 0; y < 5; y++) for (int x = 0; x < 5; x++) {
    auto p = m->solve(x, y); bool atGoal = x == m->gx && y == m->gy; CHECK(atGoal || !p.empty(), "seed %u maze unreachable from %d,%d", R.seed, x, y); }
  if (R.swap5.ok) { Maze m = R.maze1; m.setWall(R.swap5.cx, R.swap5.cy, R.swap5.cd, true); m.setWall(R.swap5.ox, R.swap5.oy, R.swap5.od, false);
    for (int y = 0; y < 5; y++) for (int x = 0; x < 5; x++) { auto p = m.solve(x, y); CHECK((x == m.gx && y == m.gy) || !p.empty(), "seed %u swapped maze unreachable from %d,%d", R.seed, x, y); } }
}


// ============================ screen texts: cp437 conversion + fit on the 320x240 CYD ============================
static void testTexts() {
  int worst = 0; const char *names[2] = {"EN", "FR"};
  for (int L = 0; L < 2; L++) for (int i = 0; i < etx::N_IDS; i++) {
    const char *src = L ? etx::FR[i] : etx::EN[i];
    std::string s = std::regex_replace(std::string(src), std::regex("%d"), "10");
    char out[400]; etx::toCp437(s.c_str(), out, sizeof out);
    int q0 = 0, q1 = 0; for (const char *p = s.c_str(); *p; p++) q0 += *p == '?'; for (char *p = out; *p; p++) q1 += *p == '?';
    CHECK(q0 == q1, "%s id %d: character not in the CYD font: %s", names[L], i, src);
    const etx::Box &b = etx::BOX[i]; int maxC = b.w / (6 * b.size); int st[12], ln[12];
    int n = etx::wrapLines(out, maxC, st, ln, b.lines);
    CHECK(n >= 1 && n <= b.lines, "%s id %d does not fit (%d chars/line, %d lines max): %s", names[L], i, maxC, b.lines, src);
    for (int k = 0; k < n && k < 12; k++) CHECK(ln[k] <= maxC, "%s id %d line too long", names[L], i);
    bool simonId = i == etx::SIMON_WATCH || i == etx::SIMON_GO || i == etx::SIMON_ROUND || i == etx::H_SIMON;
    if (L && simonId) { bool ascii = true; for (const unsigned char *p = (const unsigned char *)src; *p; p++) ascii &= *p >= 0x20 && *p <= 0x7E;
      CHECK(ascii, "FR Simon id %d has an accent / non-ASCII byte (Pascal 17:52: no accents in Simon): %s", i, src); }
    worst = std::max(worst, (int)strlen(out));
  }
  printf("[Texts] %d ids x EN/FR: cp437 + fit checked, FR Simon texts pure ASCII (no accents) (longest %d glyphs)\n", (int)etx::N_IDS, worst);
}

int main() {
  if (DBG) { SimCfg c; c.forceFirst0 = true; SimResult r = simulateSimon(atoi(getenv("SIMDBG")), c); printf("fails %d\n", r.fails); return 0; }
  testTexts();
  testSimon();
  int n = 0; std::vector<uint32_t> seeds; for (uint32_t s = 1; s <= 300; s++) seeds.push_back(s);
  for (uint32_t s : {0xdeadbeefu, 123456789u, 4294967295u, 2654435761u}) seeds.push_back(s);
  int before = failures;
  for (uint32_t s : seeds) { Run R = makeRun(s, nullptr); static const int PW[5] = {1, 4, 3, 0, 2}; Run H = makeRun(s, PW);
    testLetters(R); testTrap(R); testPatch(H); testCodes(R); testKeys(R); testMazes(R); n++; }
  printf("[Letters/Trap/Patch/Codes/Keys/Mazes] %d seeds, %d failures\n", n, failures - before);
  printf("%s : %d checks, %d failures\n", failures ? "FAIL" : "OK", checks, failures);
  return failures ? 1 : 0;
}
