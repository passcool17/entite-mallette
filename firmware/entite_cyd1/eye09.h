// eye09.h — CYD 1 v0.9 eye (lid). Hub sends enl::Eye9 every 50 ms, built from APP's engine view (docs/v09-firmware-protocol.md §3).
// Drawn into an off-screen 200×160 canvas (64 KB) pushed in one go -> no flicker, ~20 fps. If the canvas cannot be
// allocated, falls back to drawing straight on the screen (flicker, logged). Screen text: letters only (spec: no sentences).
// UNTESTED on the board: frame rate, heap and colours must be checked at the first flash (serial EYE prints fps + heap).
#pragma once
using namespace v09;

static const int CW = 200, CH = 160, OX = (320 - CW) / 2, OY = (240 - CH) / 2;   // canvas on screen
GFXcanvas16 *cv = nullptr; Adafruit_GFX *G = &tft; int gx0 = 0, gy0 = 0;     // G = where we draw; gx0/gy0 = canvas origin offset
enl::Eye9 e9 = {}; uint32_t e9At = 0, frames = 0, fpsT0 = 0; float fps = 0;
v09::Gesture ges; uint8_t tapSeq = 0;
uint32_t nextBlink = 0, blinkUntil = 0;

static inline uint16_t c565(uint32_t rgb) { return tft.color565(rgb >> 16, (rgb >> 8) & 255, rgb & 255); }
static inline uint16_t dim(uint32_t rgb, float k) { if (k < 0) k = 0; if (k > 1) k = 1; return tft.color565(((rgb >> 16) & 255) * k, ((rgb >> 8) & 255) * k, (rgb & 255) * k); }
struct Look { uint32_t iris; int pupil; float lid; float tremble; };   // lid 0 open .. 1 shut
Look lookFor(uint8_t st, uint8_t level) {
  switch (st) {
    case E_WATCH: return {0xF5A524, 18 + level / 20, 0.25f, 0};
    case E_ANGRY: return {0xE53935, 12 + level / 24, 0.35f, 2};
    case E_SECOND: return {0xB44AFF, 20 + level / 16, 0.1f, 1};
    case E_DYING: return {0x6B7280, 30, 0.55f, 3};
    case E_ESCAPED: return {0xE53935, 6, 0, 0};
    default: return {0x14C9A8, 22 + level / 16, 0.1f, 0};   // E_CALM
  }
}
// one eye at (cx, cy) in canvas coordinates
void drawEye(int cx, int cy, int R, const Look &lk, int gx, int gy, float lidExtra) {
  uint32_t now = millis();
  G->fillCircle(cx, cy, R + 8, tft.color565(18, 18, 24));
  G->fillCircle(cx, cy, R, c565(lk.iris));
  for (int k = 1; k <= 3; k++) G->drawCircle(cx, cy, R * k / 4, dim(lk.iris, 0.6f));   // iris rings
  int px = cx + gx * (R - lk.pupil) / 110, py = cy + gy * (R - lk.pupil) / 110;
  if (lk.tremble > 0) { px += (int)(sinf(now / 23.0f) * lk.tremble); py += (int)(cosf(now / 31.0f) * lk.tremble); }
  G->fillCircle(px, py, lk.pupil, 0);
  G->fillCircle(px - lk.pupil / 3, py - lk.pupil / 3, 3, 0xFFFF);
  float lid = lk.lid + lidExtra; if (lid > 1) lid = 1;
  if (lid > 0.02f) { int h = (int)((R + 9) * lid); G->fillRect(cx - R - 9, cy - R - 9, 2 * R + 18, h, 0); G->fillRect(cx - R - 9, cy + R + 9 - h / 2, 2 * R + 18, h / 2 + 1, 0); }
}
void drawLetter(char ch, uint8_t col) {
  G->setTextColor(c565(COL_RGB[col < 7 ? col : (uint8_t)C_TEAL])); G->setTextSize(16);   // 96×128 px glyph
  G->setCursor(gx0 + CW / 2 - 48, gy0 + CH / 2 - 60); G->print(ch);
}
void drawSonar() {
  uint32_t now = millis(); int cx = gx0 + CW / 2, cy = gy0 + CH / 2;
  for (int k = 1; k <= 3; k++) G->drawCircle(cx, cy, 22 * k, tft.color565(10, 70, 60));
  int r = (now / 8) % 75; G->drawCircle(cx, cy, r, c565(0x14C9A8));
  if (e9.flags & enl::EF_PING) G->fillCircle(cx, cy, 10, c565(0x14C9A8));
  for (int i = 0; i < e9.sonarTotal && i < 8; i++) { int x = gx0 + 30 + i * 20, y = gy0 + CH - 12; if (i < e9.sonarDots) G->fillCircle(x, y, 5, c565(0x14C9A8)); else G->drawCircle(x, y, 5, tft.color565(60, 60, 60)); }
}
void drawColumns() {
  for (int k = 0; k < 5; k++) {
    int x = gx0 + 12 + k * 37, w = 26, base = gy0 + CH - 8, step = 17, lv = e9.col[k] > 8 ? 8 : e9.col[k];
    uint32_t c = e9.colTarget[k] == 0xFF ? 0x4B5563 : lv == 8 ? 0x22C55E : 0x14C9A8;
    for (int s = 0; s < lv; s++) G->fillRect(x, base - (s + 1) * step + 2, w, step - 3, c565(c));
    if (e9.colTarget[k] != 0xFF) G->drawFastHLine(x - 3, base - 8 * step, w + 6, 0xFFFF);
  }
}
// J8: two half-crosses spin in opposite directions; they line up as a full cross once per period
void drawCross() {
  int cx = gx0 + CW / 2, cy = gy0 + CH / 2, L = 70; uint32_t P = e9.crossPeriodMs ? e9.crossPeriodMs : 3000;
  uint32_t ph = e9.crossPhaseMs == 0xFFFF ? 0 : (e9.crossPhaseMs + (millis() - e9At)) % P;   // extrapolated between hub packets
  float a = 6.2831853f * ph / P;
  bool full = e9.crossPhaseMs != 0xFFFF && (ph < 300 || P - ph < 300);
  uint16_t ca = c565(full ? 0x22C55E : 0x14C9A8), cb = c565(full ? 0x22C55E : 0xB44AFF);
  for (int t = -3; t <= 3; t++) {   // half A: up + right arms, angle +a ; half B: down + left arms, angle -a
    float s = sinf(a), c = cosf(a);
    G->drawLine(cx + t, cy, cx + t + (int)(s * L), cy - (int)(c * L), ca);
    G->drawLine(cx, cy + t, cx + (int)(c * L), cy + t + (int)(s * L), ca);
    G->drawLine(cx + t, cy, cx + t + (int)(sinf(-a) * L), cy + (int)(cosf(-a) * L), cb);
    G->drawLine(cx, cy + t, cx - (int)(cosf(-a) * L), cy + t - (int)(sinf(-a) * L), cb);
  }
  G->fillCircle(cx, cy, 8, full ? c565(0x22C55E) : 0xFFFF);
}
void frame() {
  uint32_t now = millis();
  if (cv) { cv->fillScreen(0); gx0 = gy0 = 0; } else { gx0 = OX; gy0 = OY; tft.fillRect(OX, OY, CW, CH, 0); }
  bool hubOk = e9At && now - e9At < 3000;
  Look lk = lookFor(hubOk ? e9.state : (uint8_t)E_CALM, e9.level);
  if (now > nextBlink) { blinkUntil = now + 130; nextBlink = now + 2500 + random(4000); }
  float lidExtra = (now < blinkUntil || (e9.flags & enl::EF_BLINK)) ? 1.0f : 0;
  if (e9.state == E_DYING) lidExtra += 0.2f * (1 + sinf(now / 300.0f));
  int gx = e9.gazeX, gy = e9.gazeY;
  if (!gx && !gy && e9.state != E_ESCAPED) { gx = (int)(sinf(now / 2300.0f) * 25); gy = (int)(sinf(now / 3100.0f) * 15); }
  int cx = gx0 + CW / 2, cy = gy0 + CH / 2;
  switch (hubOk ? e9.shape : (uint8_t)SH_EYE) {
    case SH_LETTER: drawLetter(e9.letter, e9.letterCol); break;
    case SH_SONAR: drawSonar(); break;
    case SH_COLUMNS: drawColumns(); break;
    case SH_CROSS: drawCross(); break;
    case SH_OFF: break;   // APP: eye off (crystal add-on, before the brief)
    case SH_TWIN: {   // second eye: approaches (J9), fused (J10)
      int d = (e9.flags & enl::EF_FUSED) ? 18 : 48 - (int)(10 * sinf(now / 900.0f));
      Look l2 = lookFor(E_SECOND, e9.level); if (e9.flags & enl::EF_TREMBLE) l2.tremble = 3;
      drawEye(cx - d, cy, 44, lk, gx, gy, lidExtra); drawEye(cx + d, cy, 44, l2, -gx, gy, lidExtra);
      break;
    }
    default:
      if (e9.state == E_ESCAPED && hubOk) {   // escaped: empty socket, a small red pupil drifting away
        int px = cx + (int)(sinf(now / 700.0f) * 70), py = cy + (int)(cosf(now / 900.0f) * 50);
        G->drawCircle(cx, cy, 70, tft.color565(40, 40, 40)); G->fillCircle(px, py, 6, c565(0xE53935));
      } else {
        if (e9.flags & enl::EF_TREMBLE) lk.tremble += 3;
        int R = 66; if (e9.flags & enl::EF_HEART) R += (int)(4 * powf(fabsf(sinf(now / 380.0f)), 8));   // J5 heartbeat
        drawEye(cx, cy, R, lk, gx, gy, lidExtra);
        if (e9.flags & enl::EF_ARROW) { G->fillTriangle(cx - 8, gy0 + 4, cx + 8, gy0 + 4, cx, gy0 + 16, 0xFFFF); }
      }
  }
  if (!hubOk && (now / 500) % 2) G->fillCircle(gx0 + CW - 6, gy0 + 6, 3, c565(0x2B7CFF));   // no hub: small blue dot
  if (cv) tft.drawRGBBitmap(OX, OY, cv->getBuffer(), CW, CH);
  frames++; if (now - fpsT0 >= 2000) { fps = frames * 1000.0f / (now - fpsT0); frames = 0; fpsT0 = now; }
}

void setup() {
  cydCommonSetup();
  cv = new (std::nothrow) GFXcanvas16(CW, CH);
  if (cv && !cv->getBuffer()) { delete cv; cv = nullptr; }
  G = cv ? (Adafruit_GFX *)cv : (Adafruit_GFX *)&tft;
  Serial.printf("eye v09: canvas %s, free heap %u\n", cv ? "OK" : "FAIL (direct draw, flicker)", (unsigned)ESP.getFreeHeap());
  ges.hx = 160; ges.hy = 120; ges.hr = 0;   // no hold on the lid: taps only
}
void loop() {
  cydSerial();
  enl::Msg m;
  while (L.poll(m)) {
    if (cydCommonMsg(m)) { tft.fillScreen(0); continue; }
    if (m.h.type == enl::EYE9 && m.len >= (int)sizeof(enl::Eye9)) { memcpy(&e9, m.data, sizeof e9); e9At = millis(); }
  }
  // optional pupil tap (spec "facultatif"): a tap near the eye centre -> hub engine (r 50 around 160,120: blink + taunt, max 1 per 20 s)
  int x = 0, y = 0; bool t = touchXY9(x, y);
  v09::Gesture::Out o = ges.sample(t, x, y, millis());
  if (o.k == v09::Gesture::G_TAP || o.k == v09::Gesture::G_HINT) {
    int dx = o.x - 160, dy = o.y - 120;
    if (dx * dx + dy * dy <= 80 * 80) { enl::Touch9 t9 = {enl::T_TAP, ++tapSeq, {0, 0}, (int16_t)o.x, (int16_t)o.y, (int16_t)o.x, (int16_t)o.y}; for (int i = 0; i < 3; i++) L.send(enl::HUB, enl::TOUCH9, &t9, sizeof t9); blinkUntil = millis() + 150; }
  }
  static uint32_t tf = 0; if (millis() - tf >= 50) { tf = millis(); frame(); }
  static uint32_t tl = 0; if (millis() - tl > 1000) { tl = millis(); rgb(0, 0, !(lastHub && millis() - lastHub < 3000)); }
  static uint32_t tp = 0; if (millis() - tp > 30000) { tp = millis(); Serial.printf("eye v09: %.1f fps, state %d shape %d, heap %u\n", fps, e9.state, e9.shape, (unsigned)ESP.getFreeHeap()); }
}
