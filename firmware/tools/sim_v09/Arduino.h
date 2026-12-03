// Host stubs (tools/test_game09.sh): just enough Arduino / ESP-IDF to run entite_hub/game09.h on a PC. Fake clock.
#pragma once
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <cstdlib>
#include <cmath>
#include <string>
#include <vector>
#include <algorithm>
#include <new>
#include <functional>
extern uint32_t fakeNow; inline uint32_t millis() { return fakeNow; }
inline uint32_t esp_random() { static uint32_t s = 12345; s = s * 1664525u + 1013904223u; return s; }
struct String : std::string { String(const char *s = "") : std::string(s) {} const char *c_str() const { return std::string::c_str(); } };
struct SerialStub { bool quiet = true; template <class... A> void printf(const char *f, A... a) { if (!quiet) ::printf(f, a...); } void println(const char *s) { if (!quiet) puts(s); } };
extern SerialStub Serial;
using std::min; using std::max;
#define IRAM_ATTR
typedef int esp_err_t; static const int ESP_OK = 0;
