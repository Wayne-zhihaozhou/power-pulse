#ifndef UTILS_H
#define UTILS_H
#include <jni.h>
#include <arpa/inet.h>
#include <cstdint>
#include <ifaddrs.h>
#include <net/if.h>
#include <netinet/in.h>
#include <string>
#include <sys/ioctl.h>
#include <sys/socket.h>
#include <system_error>
#include <unistd.h>
#include <vector>
JavaVM *GetPowerPulseJavaVM();
int BindSocketToSuitableNetwork(int socket_fd, int domain);
int IsWifiInterface(const char *ifname);
int GetBroadcastAddr(char *broadcast_addr);
int GetWifiIfName(char *ifname_out, size_t len);
int GetWifiIfNameByFamily(char *ifname_out, size_t len, int af);
int DetermineIPVersion(const char *src);
bool ValidateMACAddr(char *mac_addr_str);
void SanitizeMACAddr(char *mac_addr_str);
uint8_t HexDigitToUint8(char str);
void HexStringToBytesVec(std::string &ascii_string, std::vector<uint8_t> &bytes_vec);
#endif
