---
name: release-build
description: 编译本项目的发布版并签名。覆盖两个目标——移动端 App（Android Release + V1/V2/V3 签名 APK）与 ESP32-C3 远程唤醒网关固件（Release 构建）。当用户说“编译”“打包”“build/release/签名/APK/固件”时加载此技能，只产出发布版；不要跑 dev、run-android、模拟器或 flash。
---

## 用途

把 `power-pulse` 的两个目标分别编译成**发布版**：

1. **mobile-app** — Android Release APK，用项目自带 keystore 签名（V1+V2+V3）。
2. **ESP32-C3 power-pulse-gateway** — ESP-IDF Release 固件二进制。

本技能**只做 release + 签名**。除非用户额外要求，不要执行 debug 构建、`react-native start`、`run-android`、`flash`/`monitor`、或编译成 AAB（那是单独动作）。

---

## 环境前置（两者共用）

- 工作目录：项目根 `/home/zhihao/0_CODE/power-pulse`。
- Node.js >= 18（本机 v22），npm/npx 可用。
- Android SDK：`mobile-app/android/local.properties` 里 `sdk.dir=/home/zhihao/Android/Sdk`。
- ESP-IDF v6.1.1，`IDF_PATH=/home/zhihao/esp/esp-idf`，入口脚本为 `export.sh`（注意不是标准的 `idf.sh`）。

---

## A. 移动端 App：Release + 签名 APK

### 步骤

1. **必须从 `android/` 目录启动**（`build-release.sh` 用相对路径找 keystore 与 settings.gradle，CWD 错会失败）：

   ```bash
   cd mobile-app/android && ./build-release.sh
   ```

2. 脚本会自动完成：
   - 读取 `app/.env` 里的签名凭据（gitignore，CI 用 GitHub secrets）。
   - 以 Gradle project property 转发给 `build.gradle`。
   - `./gradlew assembleRelease` 生成 release APK。
   - 若提供了 keystore，再用 SDK 的 `apksigner` 对每个已签名 APK **补签 V1(JAR)**（AGP 默认只留 V2/V3；部分安装器/商店要求 JAR 签名），保留 V1+V2+V3。

### 所需凭据（来自 `mobile-app/android/app/.env`，无需手动填）

- `RELEASE_STORE_FILE=release.keystore` → 实际文件在 `mobile-app/android/app/release.keystore`
- `RELEASE_KEY_ALIAS=power_release`
- `RELEASE_STORE_PASSWORD` / `RELEASE_KEY_PASSWORD`（脚本读取，不打印）

> 若 `app/.env` 不存在或没有 keystore，构建会**回退为未签名 APK**（仍成功，但不可安装上架）。

### 产物

分 ABI 的多个 Release APK，版本 `1.0.2`：

- `mobile-app/android/app/build/outputs/apk/release/powerpulse-arm64-v8a-1.0.2.apk`
- `mobile-app/android/app/build/outputs/apk/release/powerpulse-armeabi-v7a-1.0.2.apk`
- `mobile-app/android/app/build/outputs/apk/release/powerpulse-x86-1.0.2.apk`
- `mobile-app/android/app/build/outputs/apk/release/powerpulse-x86_64-1.0.2.apk`

### 校验（签名必须 v1/v2/v3 全为 true）

```bash
SDK=/home/zhihao/Android/Sdk   # 或从 local.properties 的 sdk.dir 读取
APK=mobile-app/android/app/build/outputs/apk/release/powerpulse-arm64-v8a-1.0.2.apk
"$SDK/build-tools/35.0.0/apksigner" verify --min-sdk-version 23 "$APK"   # 看 v1/v2/v3 = true
```

### 坑

- **CWD 必须是 `mobile-app/android`**，否则 `gradlew` / settings.gradle / keystore 相对路径全错。
- 这是**分 ABI 的旧版多 APK**。单台设备通常只需对应架构的一个；用 `adb install` 装全部需一并传入或用 `adb install-multiple`。要单一 universal APK/AAB 是另一动作，本技能不做。

---

## B. ESP32-C3 固件：Release 构建

### 步骤

1. **先 source 正确的 ESP-IDF 环境脚本**（本项目是非标准布局：入口是根目录的 `export.sh`，不是 `idf.sh`）：

   ```bash
   cd esp32-c3/power-pulse-gateway && bash -c 'source /home/zhihao/esp/esp-idf/export.sh; idf.py build'
   ```

2. **若报 “Build directory … configured for project ‘…ESP32-C3/…’ not ‘…esp32-c3/…’”**（项目路径大小写变化导致构建缓存失效），先清理再编：

   ```bash
   cd esp32-c3/power-pulse-gateway && bash -c 'source /home/zhihao/esp/esp-idf/export.sh; idf.py fullclean; idf.py build'
   ```

### 说明

- CMakeLists 设了 `MINIMAL_BUILD ON`，仅编最小组件 + main。
- ESP-IDF 默认 `build_type=release`，故此即发布版。
- **本项目未开启 secure boot**（`CONFIG_SECURE_BOOT=n`），固件没有单独的“签名”步骤；这里 “Release+签名” 的“签名”主要指 App APK。

### 产物

- `esp32-c3/power-pulse-gateway/build/power_pulse_gateway.bin`
- `esp32-c3/power-pulse-gateway/build/power_pulse_gateway.elf`

烧录目标：`CH=esp32c3`，`flash_freq=80m`，`flash_size=4MB`。

---

## 产出汇报

完成后向用户报告每个目标的产物路径、大小与校验结果（App 给出 v1/v2/v3 为 true；固件给出 .bin/.elf 路径）。构建成功标志是退出码 `0` / `BUILD SUCCESSFUL`，不要仅凭日志里 “Deprecated features” 或 Kotlin configuration-skipped 这类常规提示判断失败。
