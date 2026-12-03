// EntiteV09.h — Entité v0.9 « vraie valise » shared helpers (pure C++, no Arduino): colours, eye states, touch
// calibration, CYD gestures and screen layouts. The GAME RULES are in EntiteV09Engine.h, a 1:1 port of APP's engine
// (passcool17/entite-mallette v09-case js/v09/engine.js), checked by tools/test_parity_v09.sh. Nothing here has run on the case.
#pragma once
#include <stdint.h>
#include <string.h>
#include <stdlib.h>
#include <stdio.h>
#include <math.h>
#include "EntiteV09Engine.h"

namespace v09 {

enum Col : uint8_t { C_VIOLET = 0, C_BLUE, C_GREEN, C_RED, C_YELLOW, C_WHITE, C_TEAL, C_NONE = 0xFF };
static const uint32_t COL_RGB[7] = {0xB44AFF, 0x2B7CFF, 0x22C55E, 0xE53935, 0xF5C518, 0xFFFFFF, 0x14C9A8};
static inline uint8_t colOfEngine(uint8_t k) {   // v09e::Colour -> Col
  switch (k) { case v09e::K_VIOLET: return C_VIOLET; case v09e::K_BLUE: return C_BLUE; case v09e::K_GREEN: return C_GREEN; case v09e::K_RED: return C_RED;
    case v09e::K_YELLOW: return C_YELLOW; case v09e::K_WHITE: return C_WHITE; case v09e::K_TEAL: case v09e::K_CYAN: return C_TEAL; default: return C_NONE; }
}
static const uint16_t NOTE_HZ[5] = {262, 294, 330, 392, 440};   // APP NOTES_HZ: bar / knob 1..5 = do re mi sol la

// CYD 1 eye: 6 looks (spec) drawn from APP's moods. Shapes = what CYD 1 shows instead of the eye.
enum EyeState : uint8_t { E_CALM = 0, E_WATCH = 1, E_ANGRY = 2, E_SECOND = 3, E_DYING = 4, E_ESCAPED = 5 };
enum EyeShape : uint8_t { SH_EYE = 0, SH_LETTER = 1, SH_SONAR = 2, SH_COLUMNS = 3, SH_CROSS = 4, SH_TWIN = 5, SH_OFF = 6 };
static inline EyeState eyeStateOfMood(uint8_t mood, bool eye2) {
  switch (mood) { case v09e::MOOD_ANGRY: return E_ANGRY; case v09e::MOOD_DEFUSED: return E_DYING; case v09e::MOOD_BOOM: return E_ESCAPED;
    case v09e::MOOD_WATCHING: return eye2 ? E_SECOND : E_WATCH; default: return E_CALM; }
}

// Onboard RGB of both CYDs (C23, da-v09/composants-v08-habillage.json). E32R28T: R=IO22 G=IO16 B=IO17, common anode, active LOW
// (rgb() in EntiteCyd.h already inverts). 3 digital channels, no PWM: sarcelle = G+B.
// Colours from C23.jeux: "éteint au calme, bleu aux aguets, rouge en colère, sarcelle à la victoire".
// C23.habillage: blue blink if the hub is missing — that stays the top priority (rgbBoardLed).
struct RgbLed { bool r, g, b; };
static const uint32_t RGB_HUB_GONE_MS = 3000, RGB_BLINK_MS = 500;
static inline RgbLed rgbOfEyeState(EyeState s) {
  switch (s) {
    case E_WATCH:
    case E_SECOND:  return {false, false, true};   // bleu aux aguets (C23.jeux). E_SECOND = same watching mood after J6
    case E_ANGRY:
    case E_ESCAPED: return {true,  false, false};  // rouge en colère (C23.jeux). Lost eye (E_ESCAPED) is also red
    case E_DYING:   return {false, true,  true};   // sarcelle à la victoire (C23.jeux): G+B
    default:        return {false, false, false};  // éteint au calme (C23.jeux) — E_CALM
  }
}
// hubOk = a packet from the hub arrived within RGB_HUB_GONE_MS. If not, blue blink overrides the mood.
static inline RgbLed rgbBoardLed(bool hubOk, uint32_t now, EyeState s) {
  if (!hubOk) return {false, false, ((now / RGB_BLINK_MS) % 2) == 1};
  return rgbOfEyeState(s);
}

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
// Spec touch = taps, a hold (J10 pupil) and two long strokes (J8 cross). The CYD sends the GESTURE, the hub's engine does the
// hit tests and the stroke rules (APP's thresholds). Hold: starts at once when the finger lands in the hold circle (APP:
// TOUCH2_DOWN), ends only when the finger lifts (APP: TOUCH2_UP).
struct Gesture {
  enum Kind : uint8_t { G_NONE = 0, G_TAP = 1, G_HOLD_START = 2, G_HOLD_END = 3, G_STROKE = 4, G_HINT = 5 };
  static const uint16_t DROP_MS = 200, TAP_MAX_MS = 600, TAP_MAX_MOVE = 24;
  bool down = false; uint32_t tDown = 0, tLast = 0; int x0 = 0, y0 = 0, xl = 0, yl = 0, minX = 0, maxX = 0, minY = 0, maxY = 0; bool holdSent = false;
  int hx = 160, hy = 132, hr = 0;   // hold circle (0 = no hold)
  struct Out { Kind k = G_NONE; int x = 0, y = 0, x1 = 0, y1 = 0; };
  static bool inHint(int x, int y) { const v09e::Consts C; return x >= C.HINT_RECT[0] && x < C.HINT_RECT[0] + C.HINT_RECT[2] && y >= C.HINT_RECT[1] && y < C.HINT_RECT[1] + C.HINT_RECT[3]; }
  Out sample(bool touched, int x, int y, uint32_t now) {
    Out o;
    if (touched) {
      if (!down) {
        down = true; tDown = now; x0 = xl = x; y0 = yl = y; minX = maxX = x; minY = maxY = y; holdSent = false;
        if (hr && inCircle(x, y)) { holdSent = true; o.k = G_HOLD_START; o.x = x; o.y = y; }
      }
      xl = x; yl = y; tLast = now; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
      return o;
    }
    if (!down || now - tLast < DROP_MS) return o;
    down = false; uint32_t dur = tLast - tDown; int w = maxX - minX, h = maxY - minY;
    if (holdSent) { holdSent = false; o.k = G_HOLD_END; o.x = xl; o.y = yl; return o; }
    o.x = x0; o.y = y0; o.x1 = xl; o.y1 = yl;
    if (dur <= TAP_MAX_MS && w <= TAP_MAX_MOVE && h <= TAP_MAX_MOVE) { o.k = inHint(x0, y0) ? G_HINT : G_TAP; return o; }
    if (w > TAP_MAX_MOVE || h > TAP_MAX_MOVE) o.k = G_STROKE;   // the engine classifies (APP: v >= 140 px, h >= 180 px, slant <= 0.35)
    else o.k = G_TAP;                                            // long still press = a tap
    return o;
  }
  bool inCircle(int x, int y) const { int dx = x - hx, dy = y - hy; return dx * dx + dy * dy <= hr * hr; }
};

// ---------------------------------------------------------------- CYD 2 layouts = APP's hit boxes (engine.js C), 320x240 landscape
struct Rect { int x, y, w, h; bool in(int px, int py) const { return px >= x && py >= y && px < x + w && py < y + h; } };
static inline Rect digitSlot(int i) { int r[4]; v09e::j9Rect(i, r); return Rect{r[0], r[1], r[2], r[3]}; }   // J9: 60 x 100
static inline int digitSlotAt(int x, int y) { for (int i = 0; i < 5; i++) if (digitSlot(i).in(x, y)) return i; return -1; }
static inline Rect hintIcon() { const v09e::Consts C; return Rect{C.HINT_RECT[0], C.HINT_RECT[1], C.HINT_RECT[2], C.HINT_RECT[3]}; }   // APP 0.9.1: 256,0 64x64
static const int PUPIL_X = 160, PUPIL_Y = 132, PUPIL_R = 40;   // J10 hold target (APP PUPIL2)
static const int PUPIL1_X = 160, PUPIL1_Y = 120, PUPIL1_R = 50;   // CYD 1 optional tap (APP PUPIL1)

static inline void fmtTime(int s, char out[6]) { if (s < 0) s = 0; if (s > 5999) s = 5999; snprintf(out, 6, "%d:%02d", s / 60, s % 60); }

}  // namespace v09
