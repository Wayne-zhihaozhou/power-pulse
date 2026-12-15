# power-pulse-gateway

基于 **ESP32-C3 + ESP-IDF v6.1.1** 的**异地远程唤醒**（Wake-on-LAN）设备。

固件只有一个功能：

1. **远程唤醒**：监听 IPv6 UDP 端口 9，手机在外地经 IPv6 互联网发来的 Magic Packet 到达后，解析包内指定的目标 MAC，再在家庭局域网内以 IPv4 广播原样转发唤醒包（不再写死 MAC，一台网关可唤醒任意多台电脑）。

---

## 工作原理

```
手机 ──(IPv6 互联网)──►  ESP32-C3 (监听 IPv6 UDP :9)  ──(局域网 IPv4 广播)──►  目标电脑网卡
                                                                  (WOL, MAC=唤醒包内指定目标 MAC)
```

- Magic Packet 是 UDP **广播**（`255.255.255.255:9`），只能在家里局域网内传播，跨不了网段。
- ESP32 在家庭局域网内，能把唤醒包广播到目标电脑；异地手机只需把信号送到 ESP32。
- 固件已监听 **IPv6 UDP 端口 9**（`CONFIG_LWIP_IPV6=y`，ESP32 经 SLAAC 自动获取全局 IPv6），**免 DDNS、免端口转发**。

---

## 实现路线讲解（手机 → IPv6 → 唤醒电脑）

> **核心一句话**：手机并不是直接把电脑唤醒，而是把"唤醒信号"发到家里 ESP32-C3 的公网 IPv6 地址；由 ESP32 在局域网内代为发出真正的 WOL 广播包。ESP32 是 WAN(IPv6) 与家庭局域网(IPv4 广播)之间的桥接者。

| 步骤 | 谁在做 | 做什么 | 代码 / 依据 |
| --- | --- | --- | --- |
| 1 | 手机（移动数据） | 构造 102 字节 Magic Packet，UDP 发到 `[ESP32公网IPv6]:9` | App：iWOL / Wake On Lan |
| 2 | IPv6 互联网 + 家庭路由器 | 路由该包到 ESP32 全局 IPv6（SLAAC/EUI-64），端口 9 | — |
| 3 | ESP32 `remote_wol_task` | 监听 IPv6 UDP :9，`recvfrom` 收包 → `wol_parse_magic_packet()` 校验并取出**包内目标 MAC** → 打印 `异地收到唤醒请求` | `main.c` |
| 4 | ESP32 `wol_broadcast_magic_packet()` | 把收到的 Magic Packet 原样（含目标 MAC、可选 SecureON）用 AF_INET socket 以 IPv4 广播 `255.255.255.255:9` 发出 | `wake_on_lan.c` |
| 5 | 家庭局域网 | 广播包在二层网段内传播，被目标 Realtek 网卡收到 | — |
| 6 | 目标电脑网卡 | 校验 Magic Packet 匹配自身 MAC → 触发 WOL，从 S5/软关机唤醒 | BIOS/驱动已开 WOL |

> App 侧规则：**填了 ESP32 网关地址（IPv6）→ 只把唤醒包单播发给网关（固定 UDP 9），绝不走手机本地广播；留空 → 才由手机在当前局域网直接广播唤醒指定 MAC。**

**为什么必须这样设计（三个难点）：**

1. **WOL 广播包跨不了网段。** `255.255.255.255:9` 是二层广播，路由器不转发，只能在同一局域网内传播。手机在外地不可能直接在家里发广播——所以必须有**常驻家里局域网的设备（ESP32）**代为广播。
2. **为什么用 IPv6。** 家用宽带多为运营商内网 IPv4（CGNAT），无公网 IPv4，异地手机找不到家里的 ESP32；IPv6 下 ESP32 经 SLAAC 直接拿全局地址，手机可直接路由——**免 DDNS、免端口转发**。
3. **为什么是 UDP :9。** WOL/Daytime 惯例端口；ESP32 用 `AF_INET6 + SOCK_DGRAM` 绑定 `:::9`（`main.c:160-176`），手机往该端口发 UDP 即可，无需建连。

**必须成立的隐含条件（否则唤醒无效）：**

| 前提 | 说明 |
| --- | --- |
| ESP32 拿到**全局 IPv6** | 开机日志 `GOT_IP6 idx=1` 须为 `2408:…` 而非 `fe80::`；固件靠 `esp_netif_create_ip6_linklocal()` 建 `fe80::` 作 SLAAC 前置（删了就拿不到公网 IPv6） |
| 路由器放行 IPv6 入站 UDP :9 | 否则包到不了 ESP32，串口不会打印 `异地收到唤醒请求` |
| 目标电脑网卡开启 WOL | BIOS/驱动要开；关机后电源未断、ATX 待命供电正常（网卡得活着才能收广播） |
| MAC 写对 | App 的 MAC 字段填的是**目标电脑** MAC（固件按唤醒包内的 MAC 广播），不是 ESP32 的 MAC |

---

## IPv6 实现要点与可达性确认

> **已实测确认可达**：ESP32 开机后由路由器经 SLAAC 分配到全局 IPv6 `2408:823c:a615:9454:3e84:27ff:fec1:5404`（= WiFi MAC `3c:84:27:c1:54:04` 经 EUI-64 自分配）。从本机向该地址 `:9` 发 Magic Packet，ESP32 串口明确打印 `异地收到唤醒请求 from …` 并广播 WOL——**IPv6 L3/L4 可达、远程唤醒功能正常**。

- **SLAAC 的前置条件（易踩坑）**：esp-idf 初始化默认**不会自动创建 IPv6 链接本地地址（`fe80::`）**，而 SLAAC/DHCPv6 必须先有 `fe80::`。固件在 `app_main()` 里 `wifi_init_sta()` 返回后显式调用
  `esp_netif_create_ip6_linklocal(esp_netif_get_default_netif())`（此时网段已 up，静态 IP / DHCP 两种配置都兼容）。**删掉这行会导致 ESP32 拿不到全局 IPv6**。
- 开机日志会打印真实拨号地址：`GOT_IP6 idx=1: 2408:…:5404`（`idx=0` 是 `fe80::` 链接本地，不算公网）。以该日志为准。
- 未抓到局域网广播回传通常是路由器 **WiFi→有线 AP 隔离**（无线广播到不了有线网卡），不影响 IPv6 可达性；以串口 `异地收到唤醒请求` 日志为确证。

---

## 相关文档

| 文档 | 职责 |
| --- | --- |
| `BUILD_FLASH.md` | 配置 / 编译 / 烧录 / 远程唤醒操作 / 排障（**操作层**） |
| `doc/cleanup-2025.md` | 临时文件与脚本清理记录 |
| `CLAUDE.md` | 环境事实与构建约定（本地工作约定，不入库） |

## 许可证

Public Domain / CC0
