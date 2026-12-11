#ifndef WAKE_ON_LAN_H
#define WAKE_ON_LAN_H
#include <stdbool.h>
#include <stdint.h>
#ifdef __cplusplus
extern "C" {
#endif
int wol_send_magic(const char *mac_str);
int wol_send_magic_to(const char *mac_str, const char *dst);
bool wol_parse_mac(const char *s, uint8_t mac[6]);
#ifdef __cplusplus
}
#endif
#endif
