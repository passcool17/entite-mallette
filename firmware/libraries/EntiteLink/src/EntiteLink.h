// EntiteLink.h — liaison ESP-NOW de la mallette (hub <-> 2e S3, CYD 1, CYD 2). Diffusion (broadcast) sur le canal 1,
// filtrée par un mot magique et un n° de rôle. Aucune autre émission radio : pas de Wi-Fi connecté, pas de point d'accès.
#pragma once
#include <Arduino.h>
#include <WiFi.h>
#include <esp_wifi.h>
#include <esp_now.h>

namespace enl {

static const uint32_t MAGIC = 0x35544E45;  // "ENT5"
// v3 (Dec 3, Entité v0.9 case games): new EYE9 / CYD2_V9 / TOUCH9 messages. v2 structs unchanged. Flash all 4 boards together.
static const uint8_t LINK_VER = 3, LINK_CHANNEL = 1;
// ENTITE_V09 = 1 : the 4 boards run the v0.9 games (EntiteV09.h). 0 = the v0.6.2/v0.7.6 game (game.h). Same value on all 4 boards.
#ifndef ENTITE_V09
#define ENTITE_V09 1
#endif
// v0.9 hardware add-ons from the spec (NOT approved, Nov 27 decisions stand: no RC522, no MCP23017). All OFF.
// No add-on code exists yet: turning one on stops the build on purpose. Review: docs/v09-firmware-report.md §Part 2.
#ifndef ENTITE_ADDON_I2C      // PN532 / MCP23017 over I2C: NO valid pin plan yet. The old "CYD 2 IO22/IO27" plan is WRONG on the
                             // ELEGOO E32R28T (IO22 = red RGB LED; IO27 = SPI 4P CS, reserved for RC522). Needs a new plan if approved.
#define ENTITE_ADDON_I2C 0
#endif
#ifndef ENTITE_ADDON_RC522    // CYD 2: RC522 crystal reader on the official SPI 4P: CS IO27, SCK IO18, MISO IO19, MOSI IO23 (software SPI;
#define ENTITE_ADDON_RC522 0  // both hardware SPI units are used by TFT + touch), 3.3 V/GND from Expand, RST tied high. Pins RESERVED, no code.
#endif
#ifndef ENTITE_ADDON_HALL     // hall sensors (A3144 or a 3.3 V part) on the crystal / mask
#define ENTITE_ADDON_HALL 0
#endif
#ifndef ENTITE_ADDON_VIBRO    // vibration motor through a transistor
#define ENTITE_ADDON_VIBRO 0
#endif
#ifndef ENTITE_ADDON_LEVER_LIGHTS
#define ENTITE_ADDON_LEVER_LIGHTS 0
#endif
#if ENTITE_ADDON_I2C || ENTITE_ADDON_RC522 || ENTITE_ADDON_HALL || ENTITE_ADDON_VIBRO || ENTITE_ADDON_LEVER_LIGHTS
#error "v0.9 add-ons are not approved and not written yet (EntiteLink.h)"
#endif
enum Role : uint8_t { ALL = 0xFF, HUB = 1, S3B = 2, CYD1 = 3, CYD2 = 4 };
inline const char *roleName(uint8_t r) { return r == HUB ? "HUB" : r == S3B ? "S3B" : r == CYD1 ? "CYD1" : r == CYD2 ? "CYD2" : "?"; }

enum Type : uint8_t {
  PING = 1, PONG = 2,
  S3B_IN = 10,     // 2e S3 -> hub : état des entrées
  S3B_CMD = 11,    // hub -> 2e S3 : servo / bench
  EYE = 20,        // hub -> CYD 1 : humeur de l'œil
  CYD2_STATE = 30, // hub -> CYD 2 : écran du bas
  TOUCH = 40,      // CYD -> hub : appui tactile
  BENCH = 50,      // hub -> tous : démarrer / arrêter le banc
  LOG = 60,        // n'importe qui -> hub : ligne de rapport de banc (texte)
  EYE9 = 21,       // v0.9 hub -> CYD 1 : état de l'œil + forme de jeu (Eye9)
  CYD2_V9 = 31,    // v0.9 hub -> CYD 2 : vue du bas (Cyd2v9)
  TOUCH9 = 41      // v0.9 CYD -> hub : geste reconnu (Touch9), envoyé 3 fois avec le même seq
};

struct __attribute__((packed)) Hdr { uint32_t magic; uint8_t ver, src, dst, type; uint16_t seq; };
struct __attribute__((packed)) Ping { uint32_t t0; uint8_t from; };

// 2e S3 -> hub
struct __attribute__((packed)) S3bIn {
  int8_t plug[5];      // prise (0..4) où est branché le câble du port B1..B5, -1 = débranché, -2 = ambigu
  uint8_t locks;       // bit0 serrure I tournée, bit1 serrure II tournée (LOW = tournée)
  uint8_t levers;      // bit0 ARM levé, bit1 TRANSMIT levé (LOW = actif)
  uint8_t keySeq;      // nombre total de touches (mod 256) ; keys[3] = la plus récente
  char keys[4];
  uint8_t touchSeq;    // nombre total de contacts de prise (une fiche qui ENTRE dans une prise) ; touches[3] = la plus récente
  uint8_t touches[4];  // 0xFF = vide (jamais 0 : 0 = prise 1)
  uint8_t bench;       // 1 = le 2e S3 est en mode banc
  uint32_t bootId;     // tiré au démarrage : un nouveau bootId = le 2e S3 a redémarré -> le hub resynchronise les compteurs
};
// hub -> 2e S3
// SV_SHAKE wiggles around CLOSED (trap closed, J5 wrong code). SV_WIGGLE_OPEN wiggles around OPEN and ends open (J8 miss, only if
// v09e::Consts::J8_MISS_SHAKE is turned on): a trap that is open is never driven toward closed.
enum ServoAct : uint8_t { SV_NONE = 0, SV_CLOSE = 1, SV_OPEN = 2, SV_SHAKE = 3, SV_DETACH = 4, SV_SWEEP_TEST = 5, SV_WIGGLE_OPEN = 6 };
struct __attribute__((packed)) S3bCmd { uint8_t trap; uint8_t act; uint8_t seq; };

// hub -> CYD 1
enum Mood : uint8_t { M_IDLE = 0, M_CALM, M_CLUE, M_LIE, M_OK, M_KO, M_ALERT, M_WIN, M_BOOM, M_TEST };
struct __attribute__((packed)) Eye { uint8_t mood; uint8_t level; int8_t lookX, lookY; };

// hub -> CYD 2
enum Cyd2Mode : uint8_t { C_IDLE = 0, C_ARM, C_LETTERS, C_CODE, C_SIMON, C_MAZE, C_TRAP, C_KEYS, C_PATCH, C_TX, C_WIN, C_BOOM, C_TEST };
struct __attribute__((packed)) Cyd2 {
  uint8_t mode, step;
  char serial[6]; uint16_t lot;
  char text[12];        // lettres des molettes / points du code (pas de texte de langue : voir help)
  char sub[24];         // lettres mêlées (étape 1)
  uint8_t walls[25];    // labyrinthe (bits N1 E2 S4 W8), 0xFF = case cachée (étape 9)
  int8_t px, py, gx, gy;
  uint8_t help;         // texte d'aide (etx::Id, EntiteText.h), 0xFF = aucun
  uint8_t arg[6];       // selon le mode : Simon {tour, total, à toi} ; trappe {couleur A, couleur B, choix} ; baie {prise 1..5 : n° du câble +1, 0 = vide} ;
                        // lettres {score+1, anneau} ; labyrinthe {éclairs} ; clés {remettre droites}
  uint8_t flags;        // bit0 sabotage, bit1 éclair, bit2 glitch, bit3 voix en cours, bit4 clavier bloqué, bit5 baie : câbles au repos demandés
  uint16_t timeLeft;    // s
  uint8_t battPct;
};
struct __attribute__((packed)) Touch { uint16_t x, y; uint8_t zone; uint8_t z; };   // zone : 1 = RÉÉCOUTER, 2 = INDICE
struct __attribute__((packed)) Bench { uint8_t on; };

// ---------------- v0.9 (docs/v09-firmware-protocol.md). The hub runs APP's engine (EntiteV09Engine.h) and sends what its view()
// says: Eye9 to CYD 1, Cyd2v9 to CYD 2. Enums: v09::EyeState, v09::EyeShape, v09::Col (EntiteV09.h)
// hub -> CYD 1, every 50 ms
enum Eye9Flag : uint8_t { EF_HEART = 1, EF_BLINK = 2, EF_TREMBLE = 4, EF_TWIN = 8, EF_APPROACH = 16, EF_ARROW = 32, EF_FUSED = 64, EF_PING = 128 };
struct __attribute__((packed)) Eye9 {
  uint8_t state, shape, flags, level;   // v09::EyeState, v09::EyeShape, Eye9Flag, voice level 0..255
  int8_t gazeX, gazeY;                  // -100..100 (J4: toward the hatch)
  char letter; uint8_t letterCol;       // J1 giant letter, colour (v09::Col)
  uint8_t col[5], colTarget[5];         // J6 columns 0..8 ; target 0..8, 0xFF = no target (noise)
  uint16_t crossPeriodMs, crossPhaseMs; // J8: half-cross rotation period ; ms since the last full cross (0xFFFF = not spinning)
  uint8_t sonarDots, sonarTotal;        // J3 dots found / total
};
// hub -> CYD 2, every 100 ms
enum Cyd2View : uint8_t { V_BLANK = 0, V_ARM, V_CALIB, V_LETTERS, V_RINGS, V_DOTS, V_MAZE, V_CODE, V_EYE2, V_TRACE, V_DIGITS, V_FRAG, V_END, V_LOSE, V_TEST };
enum Cyd2Flag : uint8_t { DF_HINT_ICON = 1, DF_LOCKED = 2, DF_ERR = 4, DF_OK = 8, DF_HOLDING = 16, DF_TRACE_CLEAR = 32, DF_PUPIL = 64, DF_SEAL = 128 };
struct __attribute__((packed)) Cyd2v9 {
  uint8_t view, phase, flags, eyeState;   // phase = v09e::Phase (idle, play, won, lost)
  char letters[6];                      // knob letters (V_CALIB / V_LETTERS)
  uint8_t marks[5];                     // per slot: 0 none, 1 good (green), 2 wrong (red) ; V_RINGS: colour+1 of the filled ring (0 = empty)
  uint8_t digit[5], digitCol[5];        // V_DIGITS: digit per slot, colour (v09::Col), 0xFF = gone ; V_FRAG: digit[0]/digitCol[0]
  char typed[5]; uint8_t nTyped;        // V_CODE (J5 digits) / V_DIGITS code step (J9: '*' per key, APP shows the count)
  uint8_t dots, dotsTotal;              // V_DOTS (J3 notes, J8 turns)
  uint8_t mazeN; int8_t px, py, gx, gy; uint8_t fog; uint8_t walls[49];   // V_MAZE: bits N1 E2 S4 W8 ; fog 1 = only the cells around
  uint8_t hints; uint16_t timeUsed;     // V_END: hints used, seconds used
  uint16_t timeLeft;                    // never drawn (spec: the clock is only on the TM1637), for the bench
};
enum TouchKind : uint8_t { T_TAP = 1, T_HOLD_START = 2, T_HOLD_END = 3, T_STROKE = 4, T_HINT = 5 };   // = v09::Gesture::Kind
// x, y = where the finger landed (tap, hold, stroke start) ; x1, y1 = where it lifted (stroke end). Logical 320x240 after CAL3.
struct __attribute__((packed)) Touch9 { uint8_t kind, seq, pad[2]; int16_t x, y, x1, y1; };
static_assert(sizeof(Eye9) <= 232 && sizeof(Cyd2v9) <= 232 && sizeof(Touch9) <= 232, "ESP-NOW payload max 232 bytes (Msg.data)");
struct __attribute__((packed)) LogLine { char txt[180]; };

struct Msg { Hdr h; uint8_t data[232]; int len; uint8_t mac[6]; int8_t rssi; };

class Link {
 public:
  uint8_t role = 0; uint16_t seq = 0; uint32_t rx = 0, tx = 0, txErr = 0;
  bool begin(uint8_t myRole) {
    role = myRole;
    WiFi.mode(WIFI_STA); WiFi.disconnect();
    esp_wifi_set_channel(LINK_CHANNEL, WIFI_SECOND_CHAN_NONE);
    if (esp_now_init() != ESP_OK) return false;
    esp_now_peer_info_t p = {}; memset(p.peer_addr, 0xFF, 6); p.channel = LINK_CHANNEL; p.encrypt = false;
    if (!esp_now_is_peer_exist(p.peer_addr)) esp_now_add_peer(&p);
    self() = this; q = xQueueCreate(16, sizeof(Msg));
    esp_now_register_recv_cb(onRecv);
    return true;
  }
  bool send(uint8_t dst, uint8_t type, const void *payload, size_t len) {
    uint8_t buf[250]; if (len > sizeof(buf) - sizeof(Hdr)) return false;
    Hdr h = {MAGIC, LINK_VER, role, dst, type, ++seq}; memcpy(buf, &h, sizeof h); if (len) memcpy(buf + sizeof h, payload, len);
    static const uint8_t bc[6] = {0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};
    esp_err_t e = esp_now_send(bc, buf, sizeof h + len); tx++; if (e != ESP_OK) txErr++;
    return e == ESP_OK;
  }
  bool poll(Msg &m) { return q && xQueueReceive(q, &m, 0) == pdTRUE; }
  String mac() { return WiFi.macAddress(); }
 private:
  QueueHandle_t q = nullptr;
  static Link *&self() { static Link *s = nullptr; return s; }
  static void onRecv(const esp_now_recv_info_t *info, const uint8_t *d, int len) {
    Link *L = self(); if (!L || len < (int)sizeof(Hdr)) return;
    Msg m; memcpy(&m.h, d, sizeof(Hdr));
    if (m.h.magic != MAGIC || m.h.ver != LINK_VER || m.h.src == L->role) return;
    if (m.h.dst != ALL && m.h.dst != L->role) return;
    m.len = len - sizeof(Hdr); if (m.len > (int)sizeof m.data) m.len = sizeof m.data;
    memcpy(m.data, d + sizeof(Hdr), m.len); memcpy(m.mac, info->src_addr, 6);
    m.rssi = info->rx_ctrl ? info->rx_ctrl->rssi : 0; L->rx++;
    xQueueSend(L->q, &m, 0);
  }
};

}  // namespace enl
