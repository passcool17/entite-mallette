// Host stub of entite_hub/hw.h (same API). Inputs are injected by the test; outputs are recorded.
#pragma once
#include "Arduino.h"
struct Btn { bool pressed = false; };
Btn btnEnc[5], btnJoy;
int encQ[5] = {0}; int joyQ = -1;
int encDelta(int i) { int d = encQ[i]; encQ[i] = 0; return d; }
bool btnTake(Btn &b) { bool p = b.pressed; b.pressed = false; return p; }
int joyEvent() { int d = joyQ; joyQ = -1; return d; }
void hwPollButtons() {}
uint8_t ledCap = 255; int ledsLit = 0; void ledSet(int, int, uint32_t, float lvl) { if (lvl > 0) ledsLit++; } void ledClear() { ledsLit = 0; } void ledShow() {}
int tmShown = -1; bool tmTime(int sec, bool, bool = false) { tmShown = sec; return true; }
std::vector<std::string> said; int tones = 0; volatile uint8_t voiceLevel = 0;
void audioTone(uint16_t, uint16_t, uint8_t = 3) { tones++; }
uint32_t voiceBusyUntil = 0;   // every line "plays" 400 ms (flow test, not real line lengths)
void say(const char *id, bool = false) { said.push_back(id); voiceBusyUntil = std::max(voiceBusyUntil, fakeNow) + 400; }
void sayClear() { voiceBusyUntil = 0; }
bool audioIdle() { return fakeNow >= voiceBusyUntil; }
