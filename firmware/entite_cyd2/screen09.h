// screen09.h — CYD 2 v0.9 base screen (landscape 320×240). Hub sends enl::Cyd2v9 every 100 ms; this board sends
// enl::Touch9 gestures (tap, hold on the pupil, straight strokes, "?" icon), each 3 times with the same seq.
// Spec: the screen shows NO sentences (letters, digits, symbols only) and never the clock.
// UNTESTED on the board: touch feel (resistive), stroke thresholds, colours. Run CAL3 once before playing.
#pragma once
using namespace v09;
static_assert((int)enl::T_TAP == (int)v09::Gesture::G_TAP && (int)enl::T_HOLD_START == (int)v09::Gesture::G_HOLD_START && (int)enl::T_HOLD_END == (int)v09::Gesture::G_HOLD_END && (int)enl::T_STROKE == (int)v09::Gesture::G_STROKE && (int)enl::T_HINT == (int)v09::Gesture::G_HINT, "Touch9 kinds = Gesture kinds");

enl::Cyd2v9 S = {}, D = {}; bool have = false, full = true; uint32_t sAt = 0;
v09::Gesture ges; uint8_t seq = 0;
uint32_t traceClearAt = 0, redUntil = 0; int lastTx = -1, lastTy = -1;
static inline uint16_t c565(uint32_t rgb) { return tft.color565(rgb >> 16, (rgb >> 8) & 255, rgb & 255); }
static inline uint16_t colOf(uint8_t c) { return c < 7 ? c565(COL_RGB[c]) : 0x7BEF; }
static const uint16_t BG = ILI9341_BLACK, TEALC = 0x1659, DIM = 0x2945;

void sendTouch(uint8_t kind, int x, int y, bool vertical = false, uint16_t len = 0) {
  enl::Touch9 t = {kind, (uint8_t)vertical, ++seq, 0, (int16_t)x, (int16_t)y, len};
  for (int i = 0; i < 3; i++) L.send(enl::HUB, enl::TOUCH9, &t, sizeof t);
}
void bigChar(char ch, int cx, int cy, uint8_t size, uint16_t col, uint16_t bg = BG) {
  tft.setTextSize(size); tft.setTextColor(col, bg); tft.setCursor(cx - 3 * size, cy - 4 * size); tft.print(ch);
}
void hintIcon(bool on) {
  Rect r = hintIcon(); int cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  tft.fillRect(r.x, r.y, r.w, r.h, BG); if (!on) return;
  tft.drawCircle(cx, cy, 22, 0xFFE0); tft.drawCircle(cx, cy, 21, 0xFFE0); bigChar('?', cx, cy + 1, 4, 0xFFE0);
}
void border(uint16_t c) { for (int k = 0; k < 4; k++) tft.drawRect(k, k, 320 - 2 * k, 240 - 2 * k, c); }
void letters(bool calib) {
  for (int i = 0; i < 5; i++) {
    int x = 14 + i * 60; uint16_t c = S.marks[i] == 1 ? 0x07E0 : TEALC;
    tft.fillRect(x, 70, 52, 90, BG); tft.drawRoundRect(x, 70, 52, 90, 8, DIM); bigChar(S.letters[i] ? S.letters[i] : ' ', x + 26, 115, 8, c);
    if (calib) bigChar('A', x + 26, 190, 3, 0x7BEF);
  }
}
void rings() { for (int b = 0; b < 5; b++) { int cx = 40 + b * 60, cy = 120; tft.fillCircle(cx, cy, 24, BG); for (int k = 0; k < 3; k++) tft.drawCircle(cx, cy, 24 - k, 0x7BEF); if (S.marks[b]) tft.fillCircle(cx, cy, 18, colOf(S.marks[b] - 1)); } }
void dots() { int n = S.dotsTotal ? S.dotsTotal : 4, w = 280 / n; for (int i = 0; i < n; i++) { int cx = 20 + w / 2 + i * w; tft.fillCircle(cx, 130, 20, BG); if (i < S.dots) tft.fillCircle(cx, 130, 18, TEALC); else tft.drawCircle(cx, 130, 18, 0x7BEF); } }
void maze() {
  const int C = 30, X0 = 55, Y0 = 15; tft.fillRect(X0 - 2, Y0 - 2, 7 * C + 5, 7 * C + 5, BG);
  for (int y = 0; y < 7; y++) for (int x = 0; x < 7; x++) {
    bool vis = !S.fog || (abs(x - S.px) <= 1 && abs(y - S.py) <= 1);
    if (!vis) continue;
    int sx = X0 + x * C, sy = Y0 + y * C; uint8_t w = S.walls[y * 7 + x]; uint16_t wc = 0xFFFF;
    tft.fillRect(sx + 1, sy + 1, C - 1, C - 1, 0x0841);
    if (w & 1) tft.drawFastHLine(sx, sy, C + 1, wc); if (w & 4) tft.drawFastHLine(sx, sy + C, C + 1, wc);
    if (w & 8) tft.drawFastVLine(sx, sy, C + 1, wc); if (w & 2) tft.drawFastVLine(sx + C, sy, C + 1, wc);
    if (x == S.gx && y == S.gy) { tft.fillRect(sx + 7, sy + 7, C - 13, C - 13, 0x2B7F); tft.drawRect(sx + 5, sy + 5, C - 9, C - 9, 0xFFFF); }   // hatch
    if (x == S.px && y == S.py) tft.fillCircle(sx + C / 2, sy + C / 2, 9, TEALC);
  }
}
void typedRow(int y) {
  for (int i = 0; i < 4; i++) {
    int x = 70 + i * 48; tft.fillRect(x, y, 40, 50, BG);
    if (i < S.nTyped) bigChar(S.typed[i], x + 20, y + 25, 5, 0xFFFF); else tft.drawFastHLine(x + 4, y + 46, 32, 0x7BEF);
  }
  int lx = 270, ly = y + 25; tft.fillRect(lx - 22, ly - 22, 45, 45, BG);
  if (S.flags & enl::DF_LOCKED) { tft.drawLine(lx - 16, ly - 16, lx + 16, ly + 16, 0xF800); tft.drawLine(lx + 16, ly - 16, lx - 16, ly + 16, 0xF800); tft.drawCircle(lx, ly, 20, 0xF800); }
}
void digits() {
  for (int s = 0; s < 5; s++) { Rect r = digitSlot(s); tft.fillRect(r.x, r.y, r.w, r.h, BG); if (S.digit[s] != 0xFF) { tft.drawRoundRect(r.x, r.y, r.w, r.h, 8, DIM); bigChar('0' + S.digit[s], r.x + r.w / 2, r.y + r.h / 2, 8, colOf(S.digitCol[s])); } }
  typedRow(178);
}
void eye2() {
  bool hold = S.flags & enl::DF_HOLDING; int cx = PUPIL_X, cy = PUPIL_Y;
  tft.fillCircle(cx, cy, 96, 0x1082); tft.fillCircle(cx, cy, 86, c565(COL_RGB[C_VIOLET]));
  for (int k = 1; k <= 3; k++) tft.drawCircle(cx, cy, 86 * k / 4, 0x780F);
  tft.fillCircle(cx, cy, PUPIL_R, hold ? 0xF800 : BG); tft.fillCircle(cx - 14, cy - 14, 5, 0xFFFF);
}
void traceGuides() {
  tft.fillRect(0, 0, 260, 240, BG); tft.fillRect(260, 60, 60, 180, BG);
  uint16_t cv = S.marks[0] ? 0x07E0 : DIM, ch = S.marks[1] ? 0x07E0 : DIM;
  for (int y = 20; y < 230; y += 12) tft.drawFastVLine(160, y, 6, cv);
  for (int x = 20; x < 300; x += 12) tft.drawFastHLine(x, 120, 6, ch);
}
void endScreen(bool lost) {
  char t[6]; fmtTime(S.timeUsed, t); tft.setTextSize(7); tft.setTextColor(lost ? 0xF800 : 0xFFFF, BG);
  int16_t x1, y1; uint16_t w, h; tft.getTextBounds(t, 0, 0, &x1, &y1, &w, &h); tft.setCursor((320 - w) / 2, 50); tft.print(lost ? "0:00" : t);
  for (int i = 0; i < S.hints && i < 10; i++) {   // one bulb per hint used
    int cx = 160 - (S.hints - 1) * 14 + i * 28, cy = 170;
    tft.fillCircle(cx, cy, 10, 0xFFE0); tft.fillRect(cx - 5, cy + 9, 11, 8, 0x7BEF);
  }
}
void armScreen() { int cx = 160, cy = 120; tft.fillTriangle(cx - 40, cy + 10, cx + 40, cy + 10, cx, cy - 50, TEALC); tft.fillRect(cx - 14, cy + 10, 28, 50, TEALC); }

bool sameExceptTime(const enl::Cyd2v9 &a, const enl::Cyd2v9 &b) { enl::Cyd2v9 x = a, y = b; x.timeLeft = y.timeLeft = 0; return !memcmp(&x, &y, sizeof x); }
void draw() {
  if (!have) return;
  if (S.view != D.view) full = true;
  if (!full && sameExceptTime(S, D)) return;
  if (full) tft.fillScreen(BG);
  switch (S.view) {
    case enl::V_ARM: if (full) armScreen(); break;
    case enl::V_CALIB: letters(true); break;
    case enl::V_LETTERS: letters(false); break;
    case enl::V_RINGS: rings(); break;
    case enl::V_DOTS: dots(); break;
    case enl::V_MAZE: if (full || S.px != D.px || S.py != D.py || S.fog != D.fog) maze(); break;
    case enl::V_CODE: typedRow(95); break;
    case enl::V_DIGITS: digits(); break;
    case enl::V_EYE2: if (full || ((S.flags ^ D.flags) & enl::DF_HOLDING)) eye2(); break;
    case enl::V_TRACE: if (full || S.marks[0] != D.marks[0] || S.marks[1] != D.marks[1]) traceGuides(); break;
    case enl::V_FRAG: if (full) bigChar('0' + S.digit[0], 160, 120, 18, colOf(S.digitCol[0])); break;
    case enl::V_END: if (full) endScreen(false); break;
    case enl::V_LOSE: if (full) endScreen(true); break;
    default: break;
  }
  if (full || ((S.flags ^ D.flags) & enl::DF_HINT_ICON)) hintIcon(S.flags & enl::DF_HINT_ICON);
  uint8_t fb = S.flags & (enl::DF_ERR | enl::DF_OK), fd = D.flags & (enl::DF_ERR | enl::DF_OK);
  if (full || fb != fd) border(S.flags & enl::DF_ERR ? 0xF800 : S.flags & enl::DF_OK ? 0x07E0 : BG);
  D = S; full = false;
}

void setup() { cydCommonSetup(); tft.fillScreen(BG); }
void loop() {
  cydSerial();
  enl::Msg m;
  while (L.poll(m)) {
    if (cydCommonMsg(m)) { full = true; continue; }
    if (m.h.type == enl::CYD2_V9 && m.len >= (int)sizeof(enl::Cyd2v9)) { memcpy(&S, m.data, sizeof S); have = true; sAt = millis(); }
  }
  uint32_t now = millis();
  // gestures. Hold target = the 2nd eye's pupil, only in J10 (phase P_J10) on the eye view.
  ges.hx = PUPIL_X; ges.hy = PUPIL_Y; ges.hr = (S.view == enl::V_EYE2 && S.phase == P_J10) ? PUPIL_R + 12 : 0;
  int x = 0, y = 0; bool t = touchXY9(x, y);
  if (t && S.view == enl::V_TRACE) { if (lastTx < 0) tft.fillCircle(x, y, 4, 0x07FF); if (lastTx >= 0 && abs(x - lastTx) < 40 && abs(y - lastTy) < 40) for (int k = -2; k <= 2; k++) { tft.drawLine(lastTx + k, lastTy, x + k, y, 0x07FF); tft.drawLine(lastTx, lastTy + k, x, y + k, 0x07FF); } tft.fillCircle(x, y, 4, 0x07FF); lastTx = x; lastTy = y; }
  v09::Gesture::Out o = ges.sample(t, x, y, now);
  if (o.k != v09::Gesture::G_NONE) {
    sendTouch(o.k, o.x, o.y, o.vertical, o.len);   // Gesture::Kind values == enl::TouchKind
    if (S.view == enl::V_TRACE) { lastTx = lastTy = -1; traceClearAt = now + 500; }
    if (S.view == enl::V_DIGITS && o.k == v09::Gesture::G_TAP) {   // spec J9: a real digit tapped blinks red (the fake is the yellow one)
      int sl = digitSlotAt(o.x, o.y);
      if (sl >= 0 && S.digit[sl] != 0xFF && S.digitCol[sl] != C_YELLOW) { Rect r = digitSlot(sl); bigChar('0' + S.digit[sl], r.x + r.w / 2, r.y + r.h / 2, 8, 0xF800); redUntil = now + 500; }
    }
  }
  if (!t && ges.down == false && lastTx >= 0 && now - ges.tLast > 400) { lastTx = lastTy = -1; traceClearAt = now + 100; }
  if (traceClearAt && now > traceClearAt) { traceClearAt = 0; if (S.view == enl::V_TRACE) traceGuides(); }
  if (redUntil && now > redUntil) { redUntil = 0; if (S.view == enl::V_DIGITS) digits(); }
  static uint32_t td = 0; if (now - td > 40) { td = now; draw(); }
  static uint32_t tl = 0; if (now - tl > 1000) { tl = now; rgb(0, 0, !(lastHub && now - lastHub < 3000)); }
}
