#pragma once
#include "Arduino.h"
struct wifi_pkt_rx_ctrl_t { int rssi; };
struct esp_now_recv_info_t { uint8_t src_addr[6]; wifi_pkt_rx_ctrl_t *rx_ctrl; };
struct esp_now_peer_info_t { uint8_t peer_addr[6]; int channel; bool encrypt; };
inline int esp_now_init() { return 0; } inline bool esp_now_is_peer_exist(const uint8_t *) { return true; } inline int esp_now_add_peer(esp_now_peer_info_t *) { return 0; }
inline int esp_now_register_recv_cb(void (*)(const esp_now_recv_info_t *, const uint8_t *, int)) { return 0; }
// every packet the hub sends is recorded: (type, payload)
struct SentPkt { uint8_t type; std::vector<uint8_t> data; }; extern std::vector<SentPkt> sent;
inline int esp_now_send(const uint8_t *, const uint8_t *buf, int len) { SentPkt p; p.type = buf[7]; p.data.assign(buf + 10, buf + len); sent.push_back(p); return 0; }
typedef void *QueueHandle_t; static const int pdTRUE = 1;
inline QueueHandle_t xQueueCreate(int, int) { return nullptr; } inline int xQueueReceive(QueueHandle_t, void *, int) { return 0; } inline int xQueueSend(QueueHandle_t, const void *, int) { return 0; }
