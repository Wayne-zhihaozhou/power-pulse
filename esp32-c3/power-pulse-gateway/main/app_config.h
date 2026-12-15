#ifndef APP_CONFIG_H
#define APP_CONFIG_H
#define WIFI_SSID         "CMCC-DP2Q"
#define WIFI_PASSWORD     "DN7ADYUY"
/* 唤醒目标 MAC 不再写死在固件：手机 App 的唤醒包里带目标 MAC，
 * 固件校验后按包内 MAC 在局域网广播转发，因此一台网关可唤醒任意多台电脑。 */
#define USE_STATIC_IP
#define ESP_STATIC_IP   "192.168.1.200"
#define ESP_GATEWAY     "192.168.1.1"
#define USE_STATIC_IPV6
#define ESP_STATIC_IPV6   "2408:823c:a615:9454:3e84:27ff:fec1:5404"
#endif
