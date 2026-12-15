#include <stdio.h>
#include <stdint.h>
#include <string.h>
#include "esp_log.h"
#include "esp_system.h"
#include "esp_netif.h"
#include "esp_netif_types.h"
#include "esp_wifi.h"
#include "esp_timer.h"
#include "esp_event.h"
#include "nvs_flash.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/event_groups.h"
#include "lwip/sockets.h"
#include "lwip/netdb.h"
#include "lwip/inet.h"
#include "sdkconfig.h"
#include "app_config.h"
#include "wake_on_lan.h"

static const char *TAG = "WAKE-ON-LAN";
static EventGroupHandle_t s_wifi_event_group;
#define WIFI_CONNECTED_BIT BIT0
#define WIFI_FAIL_BIT      BIT1

/* ---- 断线重连：指数退避 + 上限，避免 AP 掉线时空转狂连（会一直高功耗、进不了轻睡眠） ---- */
static uint32_t s_recon_fail = 0;
#define WOL_RECON_MAX_DELAY_MS   (10 * 1000u)   /* 连续连不上时最长等 10s 再试，别空转狂连 */
static esp_timer_handle_t s_reconnect_timer = NULL;

/* ---- 链路看门狗：独立于事件链，周期性自检链路是否还在线；断线则全量重连（重启 WiFi）。
 *      解决"断线后事件链失效、永久掉线只能重启才能恢复"的问题，保证设备始终可被异地唤醒。 ---- */
#define CONN_WATCHDOG_INTERVAL_MS (20000u)   /* 每 20s 检测一次 */

/* 退避时间到了：只发一次重连指令。真正的退避由上面的计时器控制，这里不阻塞。 */
static void recon_timer_cb(void *arg) {
    (void)arg;
    esp_wifi_connect();
}

static uint32_t ip_to_u32(const char *s)
{
    unsigned a = 0, b = 0, c = 0, d = 0;
    sscanf(s, "%u.%u.%u.%u", &a, &b, &c, &d);
    uint8_t bytes[4] = { (uint8_t)a, (uint8_t)b, (uint8_t)c, (uint8_t)d };
    uint32_t v;
    memcpy(&v, bytes, sizeof(v));
    return v;
}

static void wifi_event_handler(void *arg, esp_event_base_t event_base,
                               int32_t event_id, void *event_data)
{
    (void)arg;
    if (event_base == WIFI_EVENT && event_id == WIFI_EVENT_STA_START) {
        esp_wifi_connect();
    } else if (event_base == WIFI_EVENT && event_id == WIFI_EVENT_STA_DISCONNECTED) {
        /* 断线自动重连，保持设备始终在线、可被异地唤醒 */
        /* 指数退避：失败越多等越久；超上限后最长等 10s 再试，避免狂连一直高功耗 */
        uint32_t delay_ms = (s_recon_fail < 4) ? (1000u << s_recon_fail) : WOL_RECON_MAX_DELAY_MS;
        if (s_reconnect_timer == NULL) {
            esp_timer_create_args_t t = {
                .callback = recon_timer_cb,
                .name       = "wol-reconnect",
            };
            ESP_ERROR_CHECK(esp_timer_create(&t, &s_reconnect_timer));
        }
        s_recon_fail++;
        esp_timer_start_once(s_reconnect_timer, delay_ms);
    } else if (event_base == IP_EVENT && event_id == IP_EVENT_STA_GOT_IP) {
        ip_event_got_ip_t *ev = (ip_event_got_ip_t *)event_data;
        ESP_LOGI(TAG, "获取到 IP: " IPSTR, IP2STR(&ev->ip_info.ip));
        xEventGroupSetBits(s_wifi_event_group, WIFI_CONNECTED_BIT);
        /* 已连上：重置重连退避，并开启轻睡眠省电（空闲时打盹，DTIM 周期醒来收包） */
        s_recon_fail = 0;
        esp_wifi_set_ps(WIFI_PS_MIN_MODEM);
    }
}

static void wifi_init_sta(void)
{
    s_wifi_event_group = xEventGroupCreate();
    ESP_ERROR_CHECK(esp_netif_init());
    ESP_ERROR_CHECK(esp_event_loop_create_default());
    esp_netif_t *netif = esp_netif_create_default_wifi_sta();
#ifdef USE_STATIC_IP
    /* 固定 IP：让 ESP32 地址确定，手机无需查找 */
    esp_netif_ip_info_t ipinfo;
    ipinfo.ip.addr      = ip_to_u32(ESP_STATIC_IP);   // 192.168.1.200
    ipinfo.netmask.addr = ip_to_u32("255.255.255.0"); // /24
    ipinfo.gw.addr      = ip_to_u32(ESP_GATEWAY);     // 192.168.1.1
    /* v6.1.1：必须先关闭 DHCP client，否则 set_ip_info 返回 ESP_ERR_ESP_NETIF_DHCP_NOT_STOPPED */
    ESP_ERROR_CHECK(esp_netif_dhcpc_stop(netif));
    ESP_ERROR_CHECK(esp_netif_set_ip_info(netif, &ipinfo));
#endif
    wifi_init_config_t cfg = WIFI_INIT_CONFIG_DEFAULT();
    ESP_ERROR_CHECK(esp_wifi_init(&cfg));
    esp_event_handler_instance_t inst_any_id, inst_got_ip;
    ESP_ERROR_CHECK(esp_event_handler_instance_register(WIFI_EVENT, ESP_EVENT_ANY_ID,
                                                        &wifi_event_handler, NULL, &inst_any_id));
    ESP_ERROR_CHECK(esp_event_handler_instance_register(IP_EVENT, IP_EVENT_STA_GOT_IP,
                                                        &wifi_event_handler, NULL, &inst_got_ip));
    wifi_config_t wifi_config = {};
    memcpy(wifi_config.sta.ssid, WIFI_SSID, strlen(WIFI_SSID));
    memcpy(wifi_config.sta.password, WIFI_PASSWORD, strlen(WIFI_PASSWORD));
    /* authmode 未设置时：密码长度>=8 自动按 WPA2，兼容性最佳 */
    ESP_ERROR_CHECK(esp_wifi_set_mode(WIFI_MODE_STA));
    ESP_ERROR_CHECK(esp_wifi_set_config(WIFI_IF_STA, &wifi_config));
    ESP_ERROR_CHECK(esp_wifi_start());
    ESP_LOGI(TAG, "WiFi STA 初始化完成，正在连接 %s", WIFI_SSID);
    xEventGroupWaitBits(s_wifi_event_group, WIFI_CONNECTED_BIT | WIFI_FAIL_BIT,
                        pdFALSE, pdFALSE, portMAX_DELAY);
}

static const char *mac_to_str(const uint8_t mac[6], char out[18])
{
    snprintf(out, 18, "%02X:%02X:%02X:%02X:%02X:%02X",
             mac[0], mac[1], mac[2], mac[3], mac[4], mac[5]);
    return out;
}

/* 异地远程唤醒：监听 IPv6 UDP 端口 9，收到外地发来的 Magic Packet 后，
 * 解析包内指定的目标 MAC（不再写死），再在家庭局域网内以 IPv4 广播原样转发，
 * 由目标电脑按自身 MAC 匹配后唤醒。 */
static void remote_wol_task(void *arg)
{
    (void)arg;
    int sock = socket(AF_INET6, SOCK_DGRAM, 0);
    if (sock < 0) {
        ESP_LOGE(TAG, "remote-wol: 创建 AF_INET6 套接字失败");
        vTaskDelete(NULL);
        return;
    }
    int optval = 1;
    setsockopt(sock, SOL_SOCKET, SO_REUSEADDR, &optval, sizeof(optval));
    struct sockaddr_in6 addr;
    memset(&addr, 0, sizeof(addr));
    addr.sin6_family = AF_INET6;
    addr.sin6_port   = htons(9);
    /* sin6_addr 已被 memset 清零为 ::（任意地址），可接收本机所有 IPv6 地址的包 */
    if (bind(sock, (struct sockaddr *)&addr, sizeof(addr)) != 0) {
        ESP_LOGE(TAG, "remote-wol: 绑定 IPv6 端口 9 失败");
        close(sock);
        vTaskDelete(NULL);
        return;
    }
    ESP_LOGI(TAG, "异地远程唤醒已监听 IPv6 UDP 端口 9（目标 MAC 取自唤醒包）");
    uint8_t buf[200];
    for (;;) {
        struct sockaddr_in6 src;
        socklen_t sl = sizeof(src);
        int n = recvfrom(sock, (char *)buf, sizeof(buf), 0,
                         (struct sockaddr *)&src, &sl);
        if (n <= 0) continue;

        uint8_t mac[6];
        if (!wol_parse_magic_packet(buf, n, mac)) {
            ESP_LOGW(TAG, "忽略非 Wake-on-LAN 数据包（%d 字节）", n);
            continue;
        }
        char from[48] = {0};
        inet_ntop(AF_INET6, &src.sin6_addr, from, sizeof(from));
        char mac_text[18];
        ESP_LOGI(TAG, "异地收到唤醒请求 from %s -> 目标 MAC %s",
                 from, mac_to_str(mac, mac_text));
        if (wol_broadcast_magic_packet(buf, n) == 0) {
            ESP_LOGI(TAG, "已在局域网广播唤醒包 -> %s", mac_to_str(mac, mac_text));
        } else {
            ESP_LOGE(TAG, "局域网广播唤醒包失败 -> %s", mac_to_str(mac, mac_text));
        }
    }
}

/* 独立于 WiFi 事件，直接查网段状态判断链路是否还在线。
 * 断线后 ESP-IDF 会释放 IP，get_ip_info 返回 0.0.0.0 / 错误，故用"是否有有效 IPv4"作为在线判据。 */
static bool conn_link_online(void)
{
    esp_netif_t *netif = esp_netif_get_default_netif();
    if (netif == NULL) return false;
    esp_netif_ip_info_t ipinfo;
    if (esp_netif_get_ip_info(netif, &ipinfo) != ESP_OK) return false;
    return (ipinfo.ip.addr != 0);
}

/* 全量重连：停再启 WiFi，触发 WIFI_EVENT_STA_START -> esp_wifi_connect()。
 * 与开机初始化行为一致（也是"重启后就好"的原因），可恢复裸 esp_wifi_connect() 恢复不了的僵死状态。 */
static void force_reconnect(void)
{
    ESP_LOGW(TAG, "检测到网络离线，执行全量重连（重启 WiFi）");
    esp_wifi_stop();
    esp_wifi_start();
}

/* 链路看门狗任务：周期性自检，掉线即强制重连。不依赖断线事件/计时器链，确保设备始终在线、可被异地唤醒。 */
static void conn_watchdog_task(void *arg)
{
    (void)arg;
    for (;;) {
        vTaskDelay(pdMS_TO_TICKS(CONN_WATCHDOG_INTERVAL_MS));
        if (!conn_link_online()) {
            force_reconnect();
        }
    }
}

esp_err_t remote_wol_listen_start(void)
{
    if (xTaskCreate(remote_wol_task, "remote-wol", 4096, NULL, 5, NULL) != pdTRUE) {
        ESP_LOGE(TAG, "启动远程唤醒任务失败");
        return ESP_FAIL;
    }
    return ESP_OK;
}

void app_main(void)
{
    nvs_flash_init();
    ESP_LOGI(TAG, "=== power-pulse-gateway 启动（仅远程唤醒） ===");
    ESP_LOGI(TAG, "唤醒目标 MAC 由手机 App 的唤醒包指定");
    wifi_init_sta();

    esp_netif_create_ip6_linklocal(esp_netif_get_default_netif());
#ifdef USE_STATIC_IPV6
    /* 绑定固定全局 IPv6（与路由 RA 下发的 /64 同前缀），让异地唤醒目标地址永久不变。 */
    esp_ip6_addr_t static6;
    if (esp_netif_str_to_ip6(ESP_STATIC_IPV6, &static6) == ESP_OK &&
        esp_netif_add_ip6_address(esp_netif_get_default_netif(), static6, true) == ESP_OK) {
        ESP_LOGI(TAG, "已绑定静态全局 IPv6（异地唤醒目标以此为准）: %s", ESP_STATIC_IPV6);
    } else {
        ESP_LOGE(TAG, "绑定静态全局 IPv6 失败，仅保留链接本地地址");
    }
#endif
    /* 链路看门狗：断线时不依赖事件链也能自动重连，保证设备始终在线、可被异地唤醒 */
    if (xTaskCreate(conn_watchdog_task, "conn-watchdog", 3072, NULL, 4, NULL) != pdTRUE) {
        ESP_LOGE(TAG, "启动链路看门狗任务失败");
    }
    remote_wol_listen_start();
    ESP_LOGI(TAG, "就绪：外地手机向 [ESP32公网IPv6]:9 发唤醒包即可唤醒包内指定的 MAC");
}
