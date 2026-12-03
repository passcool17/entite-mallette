#pragma once
#include "Arduino.h"
enum { WIFI_STA = 1 }; struct WiFiStub { void mode(int) {} void disconnect() {} String macAddress() { return "00:00:00:00:00:00"; } }; extern WiFiStub WiFi;
