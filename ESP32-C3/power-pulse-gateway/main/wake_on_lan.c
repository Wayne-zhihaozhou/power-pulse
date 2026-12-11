#include <stdlib.h>
#include <string.h>
#include "esp_log.h"
#include "lwip/sockets.h"
#include "lwip/netdb.h"
#include "wake_on_lan.h"
static const char *TAG = "WOL";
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
int wol_send_magic_to(const char *mac_str, const char *dst)
{
    uint8_t mac[6];
    if (!wol_parse_mac(mac_str, mac)) {
        ESP_LOGE(TAG, "MAC 格式错误: %s", mac_str ? mac_str : "(null)");
        return -1;
    }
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
    addr.sin_port   = htons(9);
    if (inet_pton(AF_INET, dst_ip, &addr.sin_addr) != 1) {
        ESP_LOGE(TAG, "wol: 目的地址非法 %s", dst_ip);
        close(sock);
        return -1;
    }
    uint8_t pkt[108];
    memset(pkt, 0, sizeof(pkt));
    for (int i = 0; i < 6; i++) {
        pkt[i] = 0xFF;
    }
    for (int r = 0; r < 16; r++) {
        int base = 6 + r * 6;
        for (int j = 0; j < 6; j++) {
            pkt[base + j] = mac[j];
        }
    }
    int ret = sendto(sock, (const char *)pkt, sizeof(pkt), 0,
                     (struct sockaddr *)&addr, sizeof(addr));
    close(sock);
    if (ret > 0) {
        ESP_LOGI(TAG, "已发送 Wake-on-LAN 唤醒包 -> %s via %s", mac_str, dst_ip);
        return 0;
    }
    ESP_LOGE(TAG, "唤醒包发送失败 (%d) -> %s via %s", ret, mac_str, dst_ip);
    return -1;
}
int wol_send_magic(const char *mac_str)
{
    return wol_send_magic_to(mac_str, NULL);
}
