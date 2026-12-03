// Replays the '>' lines of driver.mjs output through the C++ engine port and prints the same file.
#include "../../libraries/EntiteV09/src/EntiteV09Engine.h"
#include <string>
#include <vector>
#include <map>
#include <iostream>
#include <sstream>
#include <fstream>
using namespace v09e;

static std::vector<std::string> out;
static void w(const std::string &s) { out.push_back(s); }
static std::string puzzleDigest(const Puzzles &P) {
  char b[1024]; int p = 0; std::string cells;
  for (int c = 0; c < 49; c++) { char h[4]; snprintf(h, 4, "%x", P.j4.cells[c]); cells += h; }
  char c5[5], c9[5]; j5CodeOf(P, c5); j9CodeOf(P, c9);
  p += snprintf(b + p, sizeof b - p, "P %u j1=", P.seed); for (int i = 0; i < 5; i++) p += snprintf(b + p, sizeof b - p, "%d", P.j1order[i]);
  p += snprintf(b + p, sizeof b - p, " j2="); for (int i = 0; i < 5; i++) p += snprintf(b + p, sizeof b - p, "%d", P.j2counts[i]);
  p += snprintf(b + p, sizeof b - p, " j3="); for (int i = 0; i < 4; i++) p += snprintf(b + p, sizeof b - p, "%d", P.j3rounds[0][i]); p += snprintf(b + p, sizeof b - p, "/"); for (int i = 0; i < 4; i++) p += snprintf(b + p, sizeof b - p, "%d", P.j3rounds[1][i]);
  p += snprintf(b + p, sizeof b - p, " j4=%s:%d>%d j5=%d/", cells.c_str(), P.j4.start, P.j4.exit, P.j5missing);
  for (int i = 0; i < 5; i++) p += snprintf(b + p, sizeof b - p, "%s%d", i ? "," : "", P.j5bars[i]); p += snprintf(b + p, sizeof b - p, "/"); for (int i = 0; i < 5; i++) p += snprintf(b + p, sizeof b - p, "%d", P.j5counts[i]);
  p += snprintf(b + p, sizeof b - p, " code5=%s frags=", c5); for (int i = 0; i < 4; i++) p += snprintf(b + p, sizeof b - p, "%d", P.frags[i]); p += snprintf(b + p, sizeof b - p, "+%d j9=", P.frags[4]);
  for (int i = 0; i < 4; i++) p += snprintf(b + p, sizeof b - p, "%d", P.j9barCols[i]); p += snprintf(b + p, sizeof b - p, "/"); for (int i = 0; i < 5; i++) p += snprintf(b + p, sizeof b - p, "%d", P.j9screen[i]);
  p += snprintf(b + p, sizeof b - p, "/"); for (int i = 0; i < 4; i++) p += snprintf(b + p, sizeof b - p, "%d", P.j9dieOrder[i]);
  p += snprintf(b + p, sizeof b - p, " code9=%s j7=", c9); for (int i = 0; i < 5; i++) p += snprintf(b + p, sizeof b - p, "%d", P.j7order[i]);
  return b;
}
static std::string stateDigest(const Engine &e) {
  char b[256]; char jk[6]; for (int j = 0; j < 5; j++) jk[j] = e.jacks[j] < 0 ? '-' : '0' + e.jacks[j]; jk[5] = 0;
  snprintf(b, sizeof b, "s %s %s %s %d pen=%d hints=%d vp=%d enc=%d.%d.%d.%d.%d jacks=%s keys=%d%d tx=%d eye2=%d", PHASE_NAME[e.phase], gameName(e.game), STAGE_NAME[e.stage], e.stepIdx, e.penalty, e.hintsUsed, e.voicePending,
           e.enc[0], e.enc[1], e.enc[2], e.enc[3], e.enc[4], jk, e.keys[0], e.keys[1], e.tx, e.eye2);
  return b;
}
static int gameIdx(const std::string &s) { for (int i = 0; i < 11; i++) if (s == GAME_NAME[i]) return i; return G_NONE; }
static int dirIdx(const std::string &s) { for (int i = 0; i < 4; i++) if (s == DIR_NAME[i]) return i; return -1; }

int main(int argc, char **argv) {
  std::ifstream in(argv[1]); std::string line; Engine *E = nullptr; long now = 0;
  auto after = [&](bool dig) {
    Fx f[64]; int n = E->drain(f, 64);
    for (int i = 0; i < n; i++) { char b[96]; f[i].fmt(b, sizeof b); w(std::string("  ") + b); }
    if (dig || n) { w("  " + stateDigest(*E)); View v; E->view(now, v); char b[512]; viewDigest(v, b, sizeof b); w(std::string("  ") + b); }
  };
  long nlines = 0;
  while (std::getline(in, line)) {
    if (line.rfind("P ", 0) == 0) { uint32_t s = std::stoul(line.substr(2, line.find(' ', 2) - 2)); Puzzles P; if (!generate(s, P)) { w("P " + std::to_string(s) + " FAIL"); continue; } w(puzzleDigest(P)); continue; }
    if (line.rfind("= ", 0) == 0) { char b[96]; snprintf(b, sizeof b, " %s pen=%d", PHASE_NAME[E->phase], E->penalty); w(line.substr(0, line.find(' ', 10)) + b); continue; }
    if (line.rfind("> ", 0) != 0) continue;
    w(line); nlines++;
    std::istringstream ss(line.substr(2)); std::string kind; ss >> kind;
    std::map<std::string, std::string> kv; std::string tok, type;
    if (kind == "run") {
      while (ss >> tok) { auto q = tok.find('='); kv[tok.substr(0, q)] = tok.substr(q + 1); }
      delete E; E = new Engine(); E->C.CLOCK_S = std::stoi(kv["clock"]); E->C.J8_MISS_SHAKE = kv["shake"] == "1";
      std::string fl = kv["flags"]; E->flagCrystal = fl[0] == '1'; E->flagLights = fl[1] == '1'; E->flagVibe = fl[2] == '1';
      E->begin(std::stoul(kv["seed"]), kv["start"] == "-" ? G_NONE : gameIdx(kv["start"])); now = 1000; continue;
    }
    ss >> now;
    if (kind == "t") { E->tick(now); after(now % 1000 == 0); continue; }
    ss >> type; while (ss >> tok) { auto q = tok.find('='); kv[tok.substr(0, q)] = tok.substr(q + 1); }
    auto I = [&](const char *k) { return (int)lround(std::stod(kv[k])); };
    if (type == "VOICE_DONE") E->evVoiceDone(now, kv.count("id") ? kv["id"].c_str() : nullptr);
    else if (type == "START") E->evStart(now);
    else if (type == "ARM_ON") E->evArmOn(now);
    else if (type == "TX_ON") E->evTxOn(now);
    else if (type == "TX_OFF") E->evTxOff(now);
    else if (type == "CRYSTAL") E->evCrystal(I("on"), now);
    else if (type == "ENC_TURN") E->evEncTurn(I("i"), I("d"), now);
    else if (type == "ENC_SET") E->evEncSet(I("i"), I("v"), now);
    else if (type == "ENC_PRESS") E->evEncPress(I("i"), now);
    else if (type == "JACK_IN") E->evJackIn(I("jack"), I("port"), now);
    else if (type == "JACK_OUT") E->evJackOut(I("jack"), now);
    else if (type == "KEY") E->evKey(I("k"), I("on"), now);
    else if (type == "KEYPAD") E->evKeypad(kv["key"][0], now);
    else if (type == "JOY_DIR") E->evJoyDir(dirIdx(kv["dir"]), now);
    else if (type == "JOY_PRESS") E->evJoyPress(now);
    else if (type == "TOUCH1_TAP") E->evTouch1Tap(I("x"), I("y"), now);
    else if (type == "TAP") E->evTap(kv.count("scr") ? I("scr") : 2, I("x"), I("y"), now);
    else if (type == "HINT") E->evHint(now);
    else if (type == "STROKE") E->evStroke(I("x0"), I("y0"), I("x1"), I("y1"), now);
    else if (type == "HOLD_START") E->evHoldStart(I("x"), I("y"), now);
    else if (type == "HOLD_END") E->evHoldEnd(now);
    else if (type == "TOUCH2_DOWN") E->evTouch2Down(I("x"), I("y"), now);
    else if (type == "TOUCH2_MOVE") E->evTouch2Move(I("x"), I("y"), now);
    else if (type == "TOUCH2_UP") E->evTouch2Up(I("x"), I("y"), now);
    else { w("UNKNOWN " + type); }
    after(true);
  }
  std::ofstream o(argv[2]); for (auto &s : out) o << s << '\n';
  fprintf(stderr, "replay: %ld input lines\n", nlines);
}
