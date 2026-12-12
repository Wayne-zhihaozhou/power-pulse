#include "utils.h"
#include <cstring>
int DetermineIPVersion(const char *src)
{
    char buf[INET6_ADDRSTRLEN];
    if (inet_pton(AF_INET, src, buf))
    {
        return 4;
    }
    else if (inet_pton(AF_INET6, src, buf))
    {
        return 6;
    }
    return -1;
}
bool ValidateMACAddr(char *mac_addr_str)
{
    int i = 0;
    int s = 0;
    while (*mac_addr_str)
    {
        if (isxdigit(*mac_addr_str))
        {
            i++;
        }
        else if (*mac_addr_str == ':' || *mac_addr_str == '-')
        {
            if (i == 0 || (i / 2 - 1) != s)
            {
                break;
            }
            s++;
        }
        else
        {
            s--;
        }
        ++mac_addr_str;
    }
    return (i == 12 && ((s == 5) || (s == 0)));
}
void SanitizeMACAddr(char *mac_addr_str)
{
    mac_addr_str += 2;
    char *fast_ptr = mac_addr_str + 1;
    for (int j = 0; j < 5; j++)
    {
        *mac_addr_str++ = *fast_ptr++;
        *mac_addr_str++ = *fast_ptr++;
        fast_ptr++;
    }
    *mac_addr_str = '\0';
}
uint8_t HexDigitToUint8(char str)
{
    if (str <= '9' && str >= '0')
    {
        return str - '0';
    }
    if (str <= 'F' && str >= 'A')
    {
        return str - 'A' + 10;
    }
    if (str <= 'f' && str >= 'a')
    {
        return str - 'a' + 10;
    }
    throw std::invalid_argument("HexDigitToUint8: Invalid hex character\n");
}
void HexStringToBytesVec(std::string &ascii_string, std::vector<uint8_t> &bytes_vec)
{
    int num_bytes = static_cast<int>(ascii_string.length());
    for (int i = 0; i < num_bytes; i += 2)
    {
        uint8_t upper = HexDigitToUint8(ascii_string.at(i));
        uint8_t lower = HexDigitToUint8(ascii_string.at(i + 1));
        uint8_t byte = (upper << 4) | lower;
        bytes_vec.push_back(byte);
    }
}
#ifndef IFNAMSIZ
#define IFNAMSIZ 16
#endif
int IsWifiInterface(const char *ifname)
{
    const char *wifi_prefixes[] = {"wlan", "wifi", "p2p-wlan", "en0", "en"};
    for (size_t i = 0; i < sizeof(wifi_prefixes) / sizeof(wifi_prefixes[0]); i++)
    {
        if (strncmp(ifname, wifi_prefixes[i], strlen(wifi_prefixes[i])) == 0)
            return 1;
    }
    const char *cellular_prefixes[] = {"wwan", "rmnet", "ccmni", "pdp_ip"};
    for (size_t i = 0; i < sizeof(cellular_prefixes) / sizeof(cellular_prefixes[0]); i++)
    {
        if (strncmp(ifname, cellular_prefixes[i], strlen(cellular_prefixes[i])) == 0)
            return 0;
    }
    return 1;
}
int GetBroadcastAddr(char *broadcast_addr)
{
    struct ifaddrs *ifaddr = nullptr;
    int sock = -1;
    int result = -1;
    if (getifaddrs(&ifaddr) == -1)
        return -1;
    sock = socket(AF_INET, SOCK_DGRAM, 0);
    if (sock < 0)
    {
        freeifaddrs(ifaddr);
        return -1;
    }
    for (struct ifaddrs *ifa = ifaddr; ifa != NULL; ifa = ifa->ifa_next)
    {
        if (!ifa->ifa_addr || ifa->ifa_addr->sa_family != AF_INET)
            continue;
        if (!IsWifiInterface(ifa->ifa_name))
            continue;
        struct sockaddr_in *ipaddr = (struct sockaddr_in *)ifa->ifa_addr;
        struct sockaddr_in *netmask = (struct sockaddr_in *)ifa->ifa_netmask;
        if (!ipaddr || !netmask)
            continue;
        struct ifreq ifr;
        memset(&ifr, 0, sizeof(ifr));
        strncpy(ifr.ifr_name, ifa->ifa_name, IFNAMSIZ - 1);
        if (ioctl(sock, SIOCGIFFLAGS, &ifr) < 0)
            continue;
        if (!(ifr.ifr_flags & IFF_UP) || (ifr.ifr_flags & IFF_LOOPBACK) || !(ifr.ifr_flags & IFF_BROADCAST))
            continue;
        struct sockaddr_in broadcast;
        memset(&broadcast, 0, sizeof(broadcast));
        broadcast.sin_family = AF_INET;
        broadcast.sin_addr.s_addr = ipaddr->sin_addr.s_addr | ~netmask->sin_addr.s_addr;
        if (inet_ntop(AF_INET, &broadcast.sin_addr, broadcast_addr, INET_ADDRSTRLEN) != NULL)
            result = 0;
        break;
    }
    close(sock);
    freeifaddrs(ifaddr);
    return result;
}
int GetWifiIfName(char *ifname_out, size_t len)
{
    struct ifaddrs *ifaddr = nullptr;
    int sock = -1;
    int result = -1;
    if (getifaddrs(&ifaddr) == -1)
        return -1;
    sock = socket(AF_INET, SOCK_DGRAM, 0);
    if (sock < 0)
    {
        freeifaddrs(ifaddr);
        return -1;
    }
    for (struct ifaddrs *ifa = ifaddr; ifa != NULL; ifa = ifa->ifa_next)
    {
        if (!ifa->ifa_addr || ifa->ifa_addr->sa_family != AF_INET)
            continue;
        if (!IsWifiInterface(ifa->ifa_name))
            continue;
        struct ifreq ifr;
        memset(&ifr, 0, sizeof(ifr));
        strncpy(ifr.ifr_name, ifa->ifa_name, IFNAMSIZ - 1);
        if (ioctl(sock, SIOCGIFFLAGS, &ifr) < 0)
            continue;
        if (!(ifr.ifr_flags & IFF_UP) || (ifr.ifr_flags & IFF_LOOPBACK) || !(ifr.ifr_flags & IFF_BROADCAST))
            continue;
        strncpy(ifname_out, ifa->ifa_name, len - 1);
        ifname_out[len - 1] = '\0';
        result = 0;
        break;
    }
    close(sock);
    freeifaddrs(ifaddr);
    return result;
}
// 与 GetWifiIfName 类似，但按地址族（AF_INET / AF_INET6）筛选接口。
// 用于 IPv6 WOL：找到手机当前承载 IPv6 的无线接口，便于把包发往手机 IPv6 网络并设置 scope_id。
int GetWifiIfNameByFamily(char *ifname_out, size_t len, int af)
{
    if (af != AF_INET && af != AF_INET6)
        return -1;
    struct ifaddrs *ifaddr = nullptr;
    int sock = -1;
    int result = -1;
    if (getifaddrs(&ifaddr) == -1)
        return -1;
    // 接口标志与地址族无关，沿用 AF_INET 套接字即可查询 SIOCGIFFLAGS。
    sock = socket(AF_INET, SOCK_DGRAM, 0);
    if (sock < 0)
    {
        freeifaddrs(ifaddr);
        return -1;
    }
    for (struct ifaddrs *ifa = ifaddr; ifa != NULL; ifa = ifa->ifa_next)
    {
        if (!ifa->ifa_addr || ifa->ifa_addr->sa_family != af)
            continue;
        if (!IsWifiInterface(ifa->ifa_name))
            continue;
        struct ifreq ifr;
        memset(&ifr, 0, sizeof(ifr));
        strncpy(ifr.ifr_name, ifa->ifa_name, IFNAMSIZ - 1);
        if (ioctl(sock, SIOCGIFFLAGS, &ifr) < 0)
            continue;
        if (!(ifr.ifr_flags & IFF_UP) || (ifr.ifr_flags & IFF_LOOPBACK))
            continue;
        // IPv6 场景下接口不一定带广播标志，仅要求处于 UP 且非回环即可。
        strncpy(ifname_out, ifa->ifa_name, len - 1);
        ifname_out[len - 1] = '\0';
        result = 0;
        break;
    }
    close(sock);
    freeifaddrs(ifaddr);
    return result;
}
