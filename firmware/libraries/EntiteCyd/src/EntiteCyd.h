// EntiteCyd.h — firmware commun des deux CYD (ELEGOO E32R28T, USB-C : ILI9341 240×320, tactile XPT2046, 4 Mo).
// Pins = E32R28T spec V1.0 §4.2 (impression3d/cyd-elegoo/sources/E32R28T_Specification_V1.0.pdf p. 9-10), NOT the Sunton 2432S028R:
// TFT 12/13/14/15/2 + BL 21 and touch 25/32/39/33/36 are the same on both; RGB red is IO22 here (IO4 on Sunton),
// and IO4 is the onboard audio amp enable (LOW = on), held HIGH (we do not use the CYD speaker).
// Unused (add-ons out of scope v0.9, Pascal Dec 3 4:47 PM): official SPI 4P IO27 CS / IO18 SCK / IO19 MISO / IO23 MOSI
// (shared with the empty microSD, CS IO5); IO35 input on Expand; IO34 battery ADC; IO26 audio DAC.
// Inclure APRÈS « #define CYD_ROLE 1 » (CYD 1, l'œil du couvercle) ou « #define CYD_ROLE 2 » (CYD 2, écran de la base).
// Données : ESP-NOW uniquement (pas d'UART de données). Alim : 5 V sur P1 ; jamais USB + VIN en même temps sans diode.
// Banc : TEST au moniteur série (115200), ou doigt posé sur l'écran au démarrage, ou commande BENCH du hub.
#pragma once
#ifndef CYD_ROLE
#error "definir CYD_ROLE 1 ou 2 avant d'inclure EntiteCyd.h"
#endif
#include <SPI.h>
#include <Adafruit_GFX.h>
#include <Adafruit_ILI9341.h>
#include <XPT2046_Touchscreen.h>
#include <Preferences.h>
#include <EntiteLink.h>
#include <EntiteText.h>
#if ENTITE_V09
#include <EntiteV09.h>
#endif

#define CYD_FW_VERSION "cyd-1.3.0-v09"
// ---- broches de la carte (fixes, ne pas réutiliser)
static const int TFT_MISO = 12, TFT_MOSI = 13, TFT_SCK = 14, TFT_CS = 15, TFT_DC = 2, TFT_BL = 21;
static const int T_CLK = 25, T_MISO = 39, T_MOSI = 32, T_CS = 33, T_IRQ = 36;
static const int LED_R = 22, LED_G = 16, LED_B = 17;   // DEL RVB (anode commune), actives à LOW — E32R28T : rouge = IO22
static const int AUDIO_EN = 4;                          // E32R28T : ampli audio intégré, LOW = actif ; gardé HIGH (coupé)

SPIClass hspi(HSPI), tspi(VSPI);
Adafruit_ILI9341 tft(&hspi, TFT_DC, TFT_CS, -1);
XPT2046_Touchscreen ts(T_CS, T_IRQ);
Preferences prefs;
enl::Link L;
static const uint8_t MY_ROLE = CYD_ROLE == 1 ? enl::CYD1 : enl::CYD2;
int calX0 = 300, calX1 = 3800, calY0 = 300, calY1 = 3800;   // calibration par défaut, À CONFIRMER (banc : CAL)
uint32_t lastHub = 0;
// Screen facing (v0.9, Dec 3). Both CYDs landscape, image "up" = away from the hinge (layout_v08.py lines 2-3: base hinge at y=0,
// lid hinge at y=169, interior views). CYD 2's east side has only 2-3.5 mm to the joystick tub (layout_v08.py line 273 and the
// JOY_TUB note line 669 ; print-v08/README.md line 7), so its micro-USB (flashing only: in the case the CYDs run on 5 V P1,
// firmware/README.md line 50) can only be reached on the WEST side. Default = USB on the left as the player looks at it, same
// for CYD 1. Adafruit/TFT_eSPI MADCTL: rotation 1 = USB right, 3 = USB left (rntlab CYD thread) ; one LovyanGFX source says the
// opposite -> bench check: if the start screen's '>' points left or the image is upside down, send FLIP (saved), then CAL3.
#ifndef CYD_ROT_DEFAULT
#define CYD_ROT_DEFAULT 3
#endif
uint8_t cydRot = CYD_ROT_DEFAULT;   // 1 or 3 (serial FLIP toggles and saves)
#if ENTITE_V09
// v0.9: 3-point touch calibration (serial CAL3), detects swapped / inverted axes. Without CAL3 the 2-point CAL map is used.
v09::TouchMap tmap; bool tmapOk = false;
bool touchXY9(int &x, int &y) {
  if (!ts.touched()) return false;
  TS_Point p = ts.getPoint(); if (p.z < 200) return false;   // light / ghost touch
  if (tmapOk) { tmap.map(p.x, p.y, x, y); return true; }
  x = constrain(map(p.x, calX0, calX1, 0, 320), 0, 319); y = constrain(map(p.y, calY0, calY1, 0, 240), 0, 239); return true;
}
#endif

void rgb(bool r, bool g, bool b) { digitalWrite(LED_R, !r); digitalWrite(LED_G, !g); digitalWrite(LED_B, !b); }
#if ENTITE_V09
// C23 onboard RGB: mood colour, but a missing hub (no packet for 3 s) always blinks blue first.
void cydMoodLed(uint8_t eyeState) {
  bool hubOk = lastHub && (millis() - lastHub < v09::RGB_HUB_GONE_MS);
  v09::RgbLed c = v09::rgbBoardLed(hubOk, millis(), (v09::EyeState)eyeState);
  rgb(c.r, c.g, c.b);
}
#endif
bool touchXY(int &x, int &y, int &z) {
  if (!ts.touched()) return false;
  TS_Point p = ts.getPoint(); z = p.z;
  x = map(p.x, calX0, calX1, 0, tft.width()); y = map(p.y, calY0, calY1, 0, tft.height());
  x = constrain(x, 0, tft.width() - 1); y = constrain(y, 0, tft.height() - 1); return true;
}
bool touchRaw(int &rx, int &ry) { if (!ts.touched()) return false; TS_Point p = ts.getPoint(); rx = p.x; ry = p.y; return true; }
// textes UTF-8 (EntiteText.h) -> cp437 de la police classique (accents français)
void centerText(const char *s, int y, uint8_t size, uint16_t col, uint16_t bg = ILI9341_BLACK) {
  char b[160]; etx::toCp437(s, b, sizeof b);
  tft.setTextSize(size); tft.setTextColor(col, bg); int16_t x1, y1; uint16_t w, h; tft.getTextBounds(b, 0, 0, &x1, &y1, &w, &h);
  tft.setCursor((tft.width() - w) / 2, y); tft.print(b);
}
// texte coupé aux mots dans une boîte (x, y, largeur w), au plus maxLines lignes ; renvoie la hauteur utilisée
int wrapText(const char *s, int x, int y, int w, uint8_t size, uint16_t col, int maxLines) {
  char b[200]; etx::toCp437(s, b, sizeof b); int st[12], ln[12]; int maxC = w / (6 * size);
  int n = etx::wrapLines(b, maxC, st, ln, maxLines > 12 ? 12 : maxLines); if (n > maxLines) n = maxLines;
  tft.setTextSize(size); tft.setTextColor(col, ILI9341_BLACK);
  for (int i = 0; i < n; i++) { char l[64]; int k = ln[i] < 63 ? ln[i] : 63; memcpy(l, b + st[i], k); l[k] = 0; tft.setCursor(x, y + i * (8 * size + 2)); tft.print(l); }
  return n * (8 * size + 2);
}

// ---------------- banc
String benchOut;
void blog(const String &s) { Serial.println(s); enl::LogLine l = {}; strncpy(l.txt, s.c_str(), sizeof l.txt - 1); L.send(enl::HUB, enl::LOG, &l, sizeof l); }
void calibrate() {
  int rx, ry, ax = 0, ay = 0, bx = 0, by = 0;
  for (int k = 0; k < 2; k++) {
    tft.fillScreen(ILI9341_BLACK); int cx = k ? tft.width() - 20 : 20, cy = k ? tft.height() - 20 : 20;
    tft.drawFastHLine(cx - 10, cy, 21, ILI9341_WHITE); tft.drawFastVLine(cx, cy - 10, 21, ILI9341_WHITE);
    centerText(etx::tx(k ? etx::CAL_BR : etx::CAL_TL), 110, 1, ILI9341_WHITE);
    while (ts.touched()) delay(10);
    uint32_t t0 = millis(); bool got = false;
    while (millis() - t0 < 20000 && !got) { if (touchRaw(rx, ry)) { delay(80); if (touchRaw(rx, ry)) got = true; } delay(10); }
    if (!got) { blog("  calibration : pas de toucher, gardee"); return; }
    (k ? bx : ax) = rx; (k ? by : ay) = ry;
  }
  // croix à 20 px du bord : on extrapole aux bords
  float sx = (bx - ax) / float(tft.width() - 40), sy = (by - ay) / float(tft.height() - 40);
  calX0 = ax - 20 * sx; calX1 = bx + 20 * sx; calY0 = ay - 20 * sy; calY1 = by + 20 * sy;
  prefs.putInt("x0", calX0); prefs.putInt("x1", calX1); prefs.putInt("y0", calY0); prefs.putInt("y1", calY1);
  blog(String("  calibration enregistree : x ") + calX0 + ".." + calX1 + "  y " + calY0 + ".." + calY1);
}
#if ENTITE_V09
// average of 8 raw readings while the finger stays down (resistive noise)
bool rawAvg(int &rx, int &ry) {
  long sx = 0, sy = 0; int n = 0; uint32_t t0 = millis();
  while (n < 8 && millis() - t0 < 1500) { int a, b; if (touchRaw(a, b)) { sx += a; sy += b; n++; } delay(15); }
  if (n < 6) return false; rx = sx / n; ry = sy / n; return true;
}
void calibrate3() {
  const int PX[3] = {20, 300, 20}, PY[3] = {20, 20, 220}; int rx[3], ry[3];
  for (int k = 0; k < 3; k++) {
    tft.fillScreen(ILI9341_BLACK); tft.drawFastHLine(PX[k] - 12, PY[k], 25, ILI9341_WHITE); tft.drawFastVLine(PX[k], PY[k] - 12, 25, ILI9341_WHITE); tft.drawCircle(PX[k], PY[k], 6, ILI9341_CYAN);
    while (ts.touched()) delay(10);
    uint32_t t0 = millis(); bool got = false;
    while (millis() - t0 < 20000 && !got) { if (ts.touched()) got = rawAvg(rx[k], ry[k]); delay(10); }
    if (!got) { blog("  CAL3 : no touch, kept"); tft.fillScreen(ILI9341_BLACK); return; }
    blog(String("  CAL3 point ") + (k + 1) + " raw " + rx[k] + "," + ry[k]);
  }
  v09::TouchMap m;
  if (!m.solve3(rx[0], ry[0], rx[1], ry[1], rx[2], ry[2])) { blog("  CAL3 : points too close, FAIL (kept)"); tft.fillScreen(ILI9341_BLACK); return; }
  tmap = m; tmapOk = true; prefs.putBytes("tmap", &tmap, sizeof tmap);
  blog(String("  CAL3 saved") + (tmap.swapped() ? " (axes SWAPPED on this board: handled)" : "") + ", tap the 4 corners to check (TEST)");
  tft.fillScreen(ILI9341_BLACK);
}
#endif
void runBench() {
  int fails = 0;
  blog(String("=== BANC CYD") + CYD_ROLE + " " CYD_FW_VERSION " — MAC " + L.mac() + " ===");
  blog("[1] Couleurs plein ecran (regarder : rouge, vert, bleu, blanc, noir, sans bande morte)");
  const uint16_t C[5] = {ILI9341_RED, ILI9341_GREEN, ILI9341_BLUE, ILI9341_WHITE, ILI9341_BLACK}; const char *N[5] = {"ROUGE", "VERT", "BLEU", "BLANC", "NOIR"};
  for (int i = 0; i < 5; i++) { tft.fillScreen(C[i]); blog(String("  ") + N[i]); delay(700); }
  blog("  ecran : VISUEL (a confirmer par Pascal)");
  blog("[2] DEL RVB de la carte : R, V, B");
  rgb(1, 0, 0); delay(400); rgb(0, 1, 0); delay(400); rgb(0, 0, 1); delay(400); rgb(0, 0, 0);
  blog("[3] Tactile 30 s : touche les 4 coins (coordonnees au serie). Tape CAL au serie pour calibrer.");
  tft.fillScreen(ILI9341_BLACK); centerText(etx::tx(etx::TOUCH_CORNERS), 100, 2, ILI9341_YELLOW);
  bool q[4] = {}; uint32_t t0 = millis(), lastP = 0; String line;
  while (millis() - t0 < 30000) {
    int x, y, z;
#if ENTITE_V09
    bool tch = touchXY9(x, y); z = 0;
#else
    bool tch = touchXY(x, y, z);
#endif
    if (tch && millis() - lastP > 120) {
      lastP = millis(); TS_Point p = ts.getPoint(); tft.fillCircle(x, y, 3, ILI9341_CYAN);
      int qi = (x >= tft.width() / 2) + 2 * (y >= tft.height() / 2); if (!q[qi]) { q[qi] = true; }
      Serial.printf("  touch x=%d y=%d (brut %d,%d z=%d) quart %d\n", x, y, p.x, p.y, z, qi + 1);
    }
    while (Serial.available()) { char ch = Serial.read(); if (ch == '\n' || ch == '\r') { line.trim(); line.toUpperCase(); if (line == "CAL") { calibrate(); tft.fillScreen(ILI9341_BLACK); t0 = millis(); }
#if ENTITE_V09
      if (line == "CAL3") { calibrate3(); t0 = millis(); }
#endif
      line = ""; } else line += ch; }
    delay(5);
  }
  int nq = q[0] + q[1] + q[2] + q[3];
  blog(String("  tactile : ") + nq + "/4 quarts " + (nq == 4 ? "PASS" : "FAIL")); if (nq < 4) fails++;
  blog("[4] ESP-NOW ping hub");
  uint32_t tp = micros(); enl::Ping pg = {tp, MY_ROLE}; L.send(enl::HUB, enl::PING, &pg, sizeof pg);
  bool pong = false; uint32_t tw = millis(); enl::Msg m;
  while (millis() - tw < 1500 && !pong) { while (L.poll(m)) if (m.h.type == enl::PONG && m.h.src == enl::HUB) { pong = true; blog(String("  PONG hub ") + (micros() - tp) / 1000.0 + " ms RSSI " + m.rssi + " PASS"); } delay(5); }
  if (!pong) { blog("  hub muet FAIL (hub eteint ?)"); fails++; }
  blog(String("=== FIN BANC CYD") + CYD_ROLE + " : " + (fails ? String(fails) + " FAIL" : "TOUT PASS") + " ===");
  tft.fillScreen(ILI9341_BLACK);
}

void cydCommonSetup() {
  Serial.begin(115200); delay(200);
  pinMode(AUDIO_EN, OUTPUT); digitalWrite(AUDIO_EN, HIGH); pinMode(LED_R, OUTPUT); pinMode(LED_G, OUTPUT); pinMode(LED_B, OUTPUT); rgb(0, 0, 0);
  pinMode(TFT_BL, OUTPUT); digitalWrite(TFT_BL, HIGH);
  hspi.begin(TFT_SCK, TFT_MISO, TFT_MOSI, TFT_CS); tft.begin(40000000); prefs.begin("entite-cyd", false); { uint8_t r = prefs.getUChar("rot", CYD_ROT_DEFAULT); cydRot = (r == 1 || r == 3) ? r : CYD_ROT_DEFAULT; } tft.setRotation(cydRot); tft.fillScreen(ILI9341_BLACK); tft.cp437(true);
  tspi.begin(T_CLK, T_MISO, T_MOSI, T_CS); ts.begin(tspi); ts.setRotation(cydRot);
  calX0 = prefs.getInt("x0", calX0); calX1 = prefs.getInt("x1", calX1); calY0 = prefs.getInt("y0", calY0); calY1 = prefs.getInt("y1", calY1);
#if ENTITE_V09
  if (prefs.getBytesLength("tmap") == sizeof tmap) { prefs.getBytes("tmap", &tmap, sizeof tmap); tmapOk = true; }
#endif
  Serial.printf("\nEntite CYD%d %s, rotation %d, link v%d\n", CYD_ROLE, CYD_FW_VERSION, cydRot, enl::LINK_VER);
  if (!L.begin(MY_ROLE)) Serial.println("ESP-NOW init FAIL");
  Serial.println("MAC " + L.mac() + " — tape TEST pour le banc, CAL pour calibrer le tactile");
  if (ts.touched()) { Serial.println("doigt sur l'ecran au demarrage : banc"); runBench(); }
}
String serLine;
void cydSerial() {
  while (Serial.available()) { char ch = Serial.read(); if (ch == '\n' || ch == '\r') { serLine.trim(); serLine.toUpperCase(); if (serLine == "TEST") runBench(); else if (serLine == "CAL") calibrate();
#if ENTITE_V09
    else if (serLine == "CAL3") calibrate3();
#endif
    else if (serLine == "FLIP") { cydRot = cydRot == 1 ? 3 : 1; prefs.putUChar("rot", cydRot); tft.setRotation(cydRot); ts.setRotation(cydRot); tft.fillScreen(ILI9341_BLACK); Serial.printf("rotation %d saved: redo CAL3\n", cydRot); }
    serLine = ""; } else serLine += ch; }
}
// renvoie vrai si le message a été traité (ping / banc)
bool cydCommonMsg(const enl::Msg &m) {
  if (m.h.src == enl::HUB) lastHub = millis();
  if (m.h.type == enl::PING) { enl::Ping p; memcpy(&p, m.data, sizeof p); p.from = MY_ROLE; L.send(m.h.src, enl::PONG, &p, sizeof p); return true; }
  if (m.h.type == enl::BENCH && m.len >= 1 && m.data[0]) { runBench(); return true; }
  return false;
}
