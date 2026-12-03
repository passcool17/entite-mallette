// La mallette de l'Entité — CYD 2 (base) : n° de série, lettres des molettes (étapes 1 et 8), points du code (6 et 11),
// Simon (3), labyrinthe (5 et 9), couleurs des trappes (2), prises de la baie (4 et 10), et une aide courte par étape.
// Deux boutons tactiles : RÉÉCOUTER et INDICE. Ne montre jamais le chrono ni une réponse.
// ENTITE_V09 = 1 : v0.9 screen in screen09.h instead (no sentences, gestures, "?" hint icon).
// Tous les textes : libraries/EntiteText (anglais d'abord, puis français du Québec ; -DENTITE_LANG_EN pour l'anglais).
#define CYD_ROLE 2
#include <EntiteCyd.h>
#if ENTITE_V09
#include "screen09.h"   // v0.9: symbols only, touch gestures (EntiteLink.h ENTITE_V09)
#else
using etx::tx;

enl::Cyd2 S = {}; bool dirtyAll = true; uint32_t lastDraw = 0; enl::Cyd2 shown = {};
static const int BTN_Y = 200, BTN_H = 38, HELP_Y = 160;
// couleurs (565) : trappes {rouge, vert, bleu} = entite::TRAP_COLORS ; câbles au repos B1..B5 = noir, bleu, vert, rouge, jaune
// (HARDWARE.md, PORT_WIRE du hub) ; le noir est dessiné gris foncé avec un contour pour rester visible.
static const uint16_t TRAP565[3] = {0xE8E4, 0x2E2B, 0x2BFF};
static const uint16_t PORT565[5] = {0x39E7, 0x2BFF, 0x2E2B, 0xE8E4, 0xF620};

void drawButtons() {
  tft.fillRoundRect(4, BTN_Y, 154, BTN_H, 6, tft.color565(30, 60, 120)); tft.fillRoundRect(162, BTN_Y, 154, BTN_H, 6, tft.color565(90, 60, 10));
  char b[24]; tft.setTextSize(2); tft.setTextColor(ILI9341_WHITE);
  etx::toCp437(tx(etx::BTN_REPLAY), b, sizeof b); tft.setCursor(4 + (154 - 12 * (int)strlen(b)) / 2, BTN_Y + 12); tft.print(b);
  etx::toCp437(tx(etx::BTN_HINT), b, sizeof b); tft.setCursor(162 + (154 - 12 * (int)strlen(b)) / 2, BTN_Y + 12); tft.print(b);
}
void drawHeader() {
  tft.fillRect(0, 0, 320, 30, tft.color565(15, 15, 20));
  tft.setTextSize(2); tft.setTextColor(ILI9341_WHITE); tft.setCursor(6, 8); tft.print("N\xF8 "); tft.print(S.serial[0] ? S.serial : "--");   // \xF8 = ° en cp437
  tft.setTextSize(1); tft.setTextColor(ILI9341_DARKGREY); tft.setCursor(150, 12); tft.printf("LOT %u", S.lot);
  if (S.step) { tft.setCursor(250, 12); tft.setTextColor(ILI9341_LIGHTGREY); tft.printf("%02u/12", S.step); }
}
void drawHelp() { if (S.help < etx::N_IDS && S.mode != enl::C_MAZE) wrapText(tx((etx::Id)S.help), 4, HELP_Y, 312, 1, ILI9341_LIGHTGREY, 3); }
void drawMaze() {
  // toi = carré blanc plein (hint1_verrou) ; cible = cercle vert (obj_verrou / obj_noir)
  const int cs = 32, ox = 16, oy = 36; uint16_t wc = (S.flags & 1) ? ILI9341_RED : ILI9341_CYAN;
  tft.fillRect(ox - 2, oy - 2, cs * 5 + 5, cs * 5 + 5, ILI9341_BLACK);
  for (int y = 0; y < 5; y++) for (int x = 0; x < 5; x++) {
    uint8_t w = S.walls[y * 5 + x]; int X = ox + x * cs, Y = oy + y * cs;
    if (w == 0xFF) { tft.fillRect(X + 1, Y + 1, cs - 2, cs - 2, tft.color565(10, 10, 12)); continue; }
    if (w & 1) tft.drawFastHLine(X, Y, cs + 1, wc); if (w & 4) tft.drawFastHLine(X, Y + cs, cs + 1, wc);
    if (w & 8) tft.drawFastVLine(X, Y, cs + 1, wc); if (w & 2) tft.drawFastVLine(X + cs, Y, cs + 1, wc);
  }
  if (S.gx >= 0 && S.walls[S.gy * 5 + S.gx] != 0xFF) { int gx = ox + S.gx * cs + cs / 2, gy = oy + S.gy * cs + cs / 2; tft.drawCircle(gx, gy, 10, ILI9341_GREEN); tft.drawCircle(gx, gy, 9, ILI9341_GREEN); }
  tft.fillRect(ox + S.px * cs + 9, oy + S.py * cs + 9, cs - 18, cs - 18, ILI9341_WHITE);   // « le carré blanc, c'est toi » (hint1_verrou)
  for (int k = 0; k < 2; k++) tft.drawRect(ox - 4 + k, oy - 4 + k, cs * 5 + 8 - 2 * k, cs * 5 + 8 - 2 * k, (S.flags & 1) ? ILI9341_RED : ILI9341_BLACK);   // sabotage : cadre rouge (« l'écran devient rouge »)
  tft.fillRect(190, 36, 130, 162, ILI9341_BLACK);
  char b[32]; etx::toCp437(tx(S.step == 9 ? etx::DARK_TITLE : etx::MAZE_TITLE), b, sizeof b);
  tft.setTextSize(2); tft.setTextColor(ILI9341_WHITE); tft.setCursor(192, 40); tft.print(b);
  int y = 62;
  if (S.step == 9) { char f[40]; snprintf(f, sizeof f, tx(etx::FLASHES), S.arg[0]); wrapText(f, 192, y, 126, 1, ILI9341_LIGHTGREY, 1); y += 12; }
  if (S.flags & 1) { wrapText(tx(etx::SABOTAGE), 192, y, 126, 1, ILI9341_RED, 1); y += 12; }
  if (S.help < etx::N_IDS) wrapText(tx((etx::Id)S.help), 192, y, 126, 1, ILI9341_LIGHTGREY, 9);
}
void drawBody() {
  tft.fillRect(0, 30, 320, BTN_Y - 30, ILI9341_BLACK);
  char b[40];
  switch (S.mode) {
    case enl::C_IDLE: centerText(tx(etx::TITLE_IDLE), 80, 3, ILI9341_RED); centerText(tx(etx::WAIT_HUB), 130, 1, ILI9341_LIGHTGREY); break;
    case enl::C_ARM: centerText(tx(etx::ARM_TITLE), 70, 4, tft.color565(40, 120, 255)); break;
    case enl::C_LETTERS: {
      // 5 cases : la lettre de chaque molette E1..E5 ; étape 1 : lettres mêlées (+ score) ; étape 8 : l'anneau
      for (int i = 0; i < 5; i++) { int X = 14 + i * 60; tft.drawRoundRect(X, 40, 52, 64, 6, ILI9341_WHITE); char c[2] = {S.text[i] ? S.text[i] : ' ', 0}; tft.setTextSize(5); tft.setTextColor(ILI9341_YELLOW); tft.setCursor(X + 12, 52); tft.print(c); tft.setTextSize(1); tft.setTextColor(ILI9341_DARKGREY); tft.setCursor(X + 20, 108); tft.printf("E%d", i + 1); }
      if (S.sub[0]) { if (S.arg[0]) snprintf(b, sizeof b, "%s  %d/5", S.sub, S.arg[0] - 1); else snprintf(b, sizeof b, "%s", S.sub); centerText(b, 124, 3, ILI9341_CYAN); }
      if (S.arg[1]) centerText(tx(etx::RING_LINE), 136, 1, ILI9341_CYAN);
      break;
    }
    case enl::C_CODE: if (S.flags & 16) centerText(tx(etx::CODE_LOCKED), 75, 5, ILI9341_RED); else centerText(S.text, 75, 5, ILI9341_WHITE); break;
    case enl::C_SIMON: centerText("SIMON", 50, 4, ILI9341_MAGENTA); snprintf(b, sizeof b, tx(etx::SIMON_ROUND), S.arg[0], S.arg[1]); centerText(b, 95, 2, ILI9341_WHITE);
      centerText(tx(S.arg[2] ? etx::SIMON_GO : etx::SIMON_WATCH), 125, 2, S.arg[2] ? ILI9341_GREEN : ILI9341_LIGHTGREY); break;
    case enl::C_MAZE: drawMaze(); break;
    case enl::C_TRAP:
      for (int k = 0; k < 2; k++) { int X = k ? 176 : 24; uint16_t col = TRAP565[S.arg[k] % 3]; tft.fillRoundRect(X, 44, 120, 90, 10, col);
        if (S.arg[2] == k) { tft.drawRoundRect(X - 4, 40, 128, 98, 12, ILI9341_WHITE); tft.drawRoundRect(X - 3, 41, 126, 96, 11, ILI9341_WHITE); }
        tft.setTextSize(5); tft.setTextColor(ILI9341_WHITE); tft.setCursor(X + 46, 70); tft.print(k ? "B" : "A"); }
      break;
    case enl::C_PATCH: {
      centerText(tx(S.flags & 32 ? etx::PATCH_REST_TITLE : S.step == 10 ? etx::PATCH2_TITLE : etx::PATCH_TITLE), 40, 3, ILI9341_WHITE);
      // les 5 prises, de gauche à droite : couleur du câble branché (port B n), ✓ vert si c'est son câble de repos
      for (int j = 0; j < 5; j++) { int X = 14 + j * 60, Y = 72; uint8_t k = S.arg[j];
        tft.drawRoundRect(X, Y, 52, 60, 6, ILI9341_DARKGREY);
        if (k) { tft.fillRoundRect(X + 6, Y + 6, 40, 30, 4, PORT565[(k - 1) % 5]); tft.drawRoundRect(X + 6, Y + 6, 40, 30, 4, ILI9341_WHITE); }
        tft.setTextSize(2); tft.setTextColor((S.flags & 32) && k == j + 1 ? ILI9341_GREEN : ILI9341_WHITE); tft.setCursor(X + 20, Y + 40); tft.print(j + 1); }
      break; }
    case enl::C_KEYS: centerText(tx(etx::KEYS_TITLE), 60, 3, S.arg[0] ? ILI9341_GREEN : ILI9341_WHITE); break;
    case enl::C_TX: centerText(tx(etx::TX_TITLE), 70, 3, ILI9341_RED); break;
    case enl::C_WIN: centerText(tx(etx::WIN1), 60, 4, ILI9341_GREEN); centerText(tx(etx::WIN2), 110, 4, ILI9341_GREEN); break;
    case enl::C_BOOM: tft.fillRect(0, 30, 320, BTN_Y - 30, ILI9341_RED); centerText(tx(etx::BOOM), 80, 5, ILI9341_WHITE, ILI9341_RED); break;
    case enl::C_TEST: centerText(tx(etx::BENCH), 60, 4, ILI9341_MAGENTA); centerText(S.text, 120, 2, ILI9341_WHITE); centerText(S.sub, 150, 1, ILI9341_LIGHTGREY); break;
    default: break;
  }
  if (S.mode != enl::C_BOOM && S.mode != enl::C_WIN) drawHelp();
}
void setup() { cydCommonSetup(); S.help = 0xFF; }
void loop() {
  cydSerial();
  enl::Msg m;
  while (L.poll(m)) {
    if (cydCommonMsg(m)) { dirtyAll = true; continue; }
    if (m.h.type == enl::CYD2_STATE && m.len >= (int)sizeof(enl::Cyd2)) memcpy(&S, m.data, sizeof S);
  }
  bool changed = memcmp(&S, &shown, sizeof S) != 0;
  if (dirtyAll || (changed && millis() - lastDraw > 60)) {
    bool onlyMaze = !dirtyAll && S.mode == enl::C_MAZE && shown.mode == enl::C_MAZE && !strcmp(S.serial, shown.serial) && S.step == shown.step;
    if (onlyMaze) drawMaze(); else { if (dirtyAll) tft.fillScreen(ILI9341_BLACK); drawHeader(); drawBody(); drawButtons(); }
    shown = S; dirtyAll = false; lastDraw = millis();
  }
  int x, y, z; static uint32_t lastT = 0;
  if (touchXY(x, y, z) && millis() - lastT > 350) {
    lastT = millis(); uint8_t zone = y >= BTN_Y - 6 ? (x < 160 ? 1 : 2) : 0;
    enl::Touch t = {(uint16_t)x, (uint16_t)y, zone, (uint8_t)min(z / 16, 255)}; L.send(enl::HUB, enl::TOUCH, &t, sizeof t);
    if (zone) { tft.drawRoundRect(zone == 1 ? 4 : 162, BTN_Y, 154, BTN_H, 6, ILI9341_WHITE); delay(80); drawButtons(); }
  }
  rgb(0, 0, lastHub && millis() - lastHub < 3000 ? 0 : (millis() / 500) % 2);   // bleu clignotant = pas de hub
}
#endif
