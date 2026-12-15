#include <stdlib.h>
#include <string.h>
#include "esp_log.h"
#include "lwip/sockets.h"
#include "lwip/netdb.h"
#include "wake_on_lan.h"
static const char *TAG = "WOL";
#define WOL_PORT 9
bool wol_parse_mac(const char *s, uint8_t mac[6])
{
    if (s == NULL) return false;
    const char *p = s;
    for (int i = 0; i < 6; i++) {
        while (*p == '-' || *p == ':' || *p == '.' || *p == ' ') p++;
        if (!*p) return false;
        char *end;
        long val = strtol(p, &end, 16);
        if (end == p) return false;
        p = end;
        if (val < 0 || val > 255) return false;
        mac[i] = (uint8_t)val;
        while (*p == '-' || *p == ':' || *p == '.' || *p == ' ') p++;
    }
    return true;
}

/* 校验一段数据是不是标准 Wake-on-LAN Magic Packet：
 * 6 字节 0xFF + 16 次重复的 6 字节目标 MAC（尾部可附带 SecureON 6 字节密码）。
 * 校验通过时把包内目标 MAC 写入 mac_out。 */
bool wol_parse_magic_packet(const uint8_t *buf, int len, uint8_t mac_out[6])
{
    if (buf == NULL || len < 102) return false;
    for (int i = 0; i < 6; i++) {
        if (buf[i] != 0xFF) return false;
    }
    const uint8_t *mac = buf + 6;
    for (int r = 1; r < 16; r++) {
        if (memcmp(mac, buf + 6 + r * 6, 6) != 0) return false;
    }
    if (mac_out != NULL) memcpy(mac_out, mac, 6);
    return true;
}

/* 通过 IPv4 UDP 把 payload 发到 dst 的 9 端口；dst 为空时发广播 255.255.255.255。 */
static int wol_send_udp(const uint8_t *payload, int len, const char *dst)
{
    const char *dst_ip = (dst && *dst) ? dst : "255.255.255.255";
    int sock = socket(AF_INET, SOCK_DGRAM, 0);
    if (sock < 0) {
        ESP_LOGE(TAG, "wol: 创建套接字失败");
        return -1;
    }
    int optval = 1;
    setsockopt(sock, SOL_SOCKET, SO_BROADCAST, &optval, sizeof(optval));
    struct sockaddr_in addr;
    memset(&addr, 0, sizeof(addr));
    addr.sin_family = AF_INET;
    addr.sin_port   = htons(WOL_PORT);
    if (inet_pton(AF_INET, dst_ip, &addr.sin_addr) != 1) {
        ESP_LOGE(TAG, "wol: 目的地址非法 %s", dst_ip);
        close(sock);
        return -1;
    }
    int ret = sendto(sock, (const char *)payload, len, 0,
                     (struct sockaddr *)&addr, sizeof(addr));
    close(sock);
    if (ret > 0) return 0;
    ESP_LOGE(TAG, "wol: 唤醒包发送失败 (%d) -> %s", ret, dst_ip);
    return -1;
}

int wol_send_magic_to(const char *mac_str, const char *dst)
{
    uint8_t mac[6];
    if (!wol_parse_mac(mac_str, mac)) {
        ESP_LOGE(TAG, "MAC 格式错误: %s", mac_str ? mac_str : "(null)");
        return -1;
    }
    uint8_t pkt[108];
    memset(pkt, 0, sizeof(pkt));
    for (int i = 0; i < 6; i++) {
        pkt[i] = 0xFF;
    }
    for (int r = 0; r < 16; r++) {
        memcpy(pkt + 6 + r * 6, mac, 6);
    }
    int rc = wol_send_udp(pkt, sizeof(pkt), dst);
    if (rc == 0) {
        ESP_LOGI(TAG, "已发送 Wake-on-LAN 唤醒包 -> %s via %s", mac_str,
                 (dst && *dst) ? dst : "255.255.255.255");
    }
    return rc;
}
int wol_send_magic(const char *mac_str)
{
    return wol_send_magic_to(mac_str, NULL);
}
int wol_broadcast_magic_packet(const uint8_t *packet, int len)
{
    return wol_send_udp(packet, len, NULL);
}
