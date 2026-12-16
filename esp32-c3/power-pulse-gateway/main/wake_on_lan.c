#include <string.h>
#include "esp_log.h"
#include "lwip/sockets.h"
#include "lwip/netdb.h"
#include "wake_on_lan.h"
static const char *TAG = "WOL";
#define WOL_PORT 9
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

/* 通过 IPv4 UDP 把 payload 发到局域网广播地址 255.255.255.255:9。 */
static int wol_send_broadcast(const uint8_t *payload, int len)
{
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
    inet_pton(AF_INET, "255.255.255.255", &addr.sin_addr);
    int ret = sendto(sock, (const char *)payload, len, 0,
                     (struct sockaddr *)&addr, sizeof(addr));
    close(sock);
    if (ret > 0) return 0;
    ESP_LOGE(TAG, "wol: 唤醒包广播失败 (%d)", ret);
    return -1;
}

int wol_broadcast_magic_packet(const uint8_t *packet, int len)
{
    return wol_send_broadcast(packet, len);
}
