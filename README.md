# Power Pulse

这是由「移动端 App」与「ESP32-C3 远程唤醒网关固件」两部分组成的项目。请使用 AI 协助你部署本项目。GitHub Release 上也有编译好的文件，提供使用。

## 项目结构

| 目录 | 说明 |
| --- | --- |
| [`mobile-app/`](./mobile-app) | React Native 移动端源码（App）。Android/iOS 构建代码、TS/JS 业务逻辑、原生模块与配置均在其中。 |
| [`ESP32-C3/`](./ESP32-C3) | ESP32-C3 + ESP-IDF 固件：异地远程唤醒网关，监听 IPv6 UDP:9 并在家庭局域网内转发 WOL 广播包。 |

功能：
- 局域网开机：通过局域网唤醒设备
- 远程开机：通过 ESP32-C3 远程唤醒局域网内设备。
- 远程关机：通过 SSH 远程关闭 linux

<table style="border-collapse:collapse;width:100%;">
<tr>
<td style="text-align:center;font-weight:bold;padding:8px;">手机 App 界面</td>
<td style="text-align:center;font-weight:bold;padding:8px;">ESP32-C3 实物图</td>
</tr>
<tr>
<td style="text-align:center;padding:8px;"><img src="./APP_UI.jpg" width="40%"></td>
<td style="text-align:center;padding:8px;"><img src="./ESP32-C3.jpg" width="20%"></td>
</tr>
</table>


## License

本项目遵循 [GPLv3 License](./LICENSE)。
