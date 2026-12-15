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
/* 校验收到的数据是否为 Magic Packet（6×0xFF + 16×重复 MAC，尾部可带 SecureON），
 * 通过时把包内目标 MAC 写入 mac_out。 */
bool wol_parse_magic_packet(const uint8_t *buf, int len, uint8_t mac_out[6]);
/* 把收到的 Magic Packet 原样以 IPv4 广播（255.255.255.255:9）转发到局域网，
 * 保留包内目标 MAC 与可选 SecureON 密码，由目标电脑按自身 MAC 匹配唤醒。 */
int wol_broadcast_magic_packet(const uint8_t *packet, int len);
#ifdef __cplusplus
}
#endif
#endif
