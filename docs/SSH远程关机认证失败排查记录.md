# SSH 远程关机「认证失败」排查经验

> 记录一次手机端远程关机报「SSH 认证失败」的完整排查过程、根因、修复方法与可复用的判断经验。
> 配套密钥说明见 [`SSH远程关机密钥说明.md`](./SSH远程关机密钥说明.md)。

## 1. 事件概述

- **现象**：手机 App 点「关机」时弹出「SSH 认证失败」。
- **用户填写的凭据**：

  | 项 | 值 |
  | --- | --- |
  | IPv6 地址 | `2408:823c:a615:9454:ce28:aaff:fea7:b41f` |
  | SSH 端口 | `22` |
  | SSH 用户名 | `shutdownbot` |
  | 认证方式 | 私钥 |
  | 私钥路径 | `~/.ssh/awakeonlan_shutdown`（RSA 4096，带口令） |
  | 私口令 | 已填入「私口令」栏 |

- **关键确认**：用户已把**私钥整段原文粘进「SSH 私钥」框**（不是填路径）。因此「填成路径」这一种错误可以排除。

## 2. App 侧机制（先看代码再动手）

远程关机的 SSH 逻辑在 `mobile-app/android/app/src/main/java/com/powerpulse/ssh/SshModule.kt`，使用
`com.github.mwiede:jsch:2.28.9`（JCraft JSch 的维护分支）。两个必须知道的事实：

1. **App 不读文件、也不解析路径。** 「SSH 私钥」框里粘贴的那段文字会被**原样**当作密钥数据传给 JSch：

   ```kotlin
   jsch.addIdentity("device-$deviceId", credentials.secret.toByteArray(...), null, passphrase)
   ```

   → 字段里必须是**私钥全文**（`-----BEGIN OPENSSH PRIVATE KEY----- … -----END … -----`），填路径必失败。

2. **JSch 版本决定了支持哪些算法。** mwiede JSch 2.28.9 **支持 OpenSSH 新格式 + RSA 4096**，但**不支持 ed25519**。
   所以代码里把 `PubkeyAcceptedAlgorithms` / `server_host_key` 限定为 `rsa-sha2-*、ecdsa-sha2-*`（见第 8 节代码）。目标机服务端也提供了 `rsa-sha2-512/256`，算法协商没问题。

## 3. 排查链与实证证据

按「由内到外、先用真密钥实证」的顺序逐层定位：

### 3.1 私钥本身是否可用？——用 JSch 实测（排除格式 / 口令问题）

mwiede JSch 2.28.9 对**本仓库那把真密钥 + 用户给的口令**跑 `addIdentity`，结果：

| 用例 | 结果 |
| --- | --- |
| 真实内容 + **正确口令** | ✅ 成功解析并解密 |
| 真实内容 + **错误口令** | ❌ `Incorrect passphrase provided` |
| 把**路径字符串**当密钥 | ❌ `invalid privatekey` |

结论：这把 RSA-4096 OpenSSH 格式密钥本身没问题，口令也对；**只要粘贴的是正文，解析不是障碍**。

### 3.2 「认证失败」是哪一条提示？——三种报错根因完全不同

App 把认证相关问题翻译成三条不同的中文（见 `friendlyMessage()`），**先看屏幕上那条确切原文**再判断：

| 屏幕显示的确切文字 | JSch 触发时机 | 真实含义 |
| --- | --- | --- |
| **「SSH 认证失败：请检查用户名…」** | `session.connect()` 阶段，公钥被**服务端拒绝**（`Auth fail/cancel`） | 私钥解析通过，但目标机没接受这个公钥 → **多半是 `authorized_keys` 没部署 / 配错** |
| **「私口令错误或缺失。」** | `addIdentity` 阶段解不出密钥（含 `Passphrase`） | 口令不对或尾部被粘进换行/空格（App 对口令栏没 trim，见第 7 节） |
| **「私钥格式不受支持…」/ `invalid privatekey`** | `addIdentity` 阶段解析失败 | 私钥正文粘坏了 / 填成路径 / ed25519 |

本次是第一条「SSH 认证失败」→ 属于「服务端拒绝公钥」，不是口令问题。

### 3.3 用本私钥直连目标机——拿到第一手证据

用本机这把私钥 + 口令以 `shutdownbot` 登录（askpass 非交互输入口令）：

```
debug1: Offering public key: .../awakeonlan_shutdown RSA SHA256:x0H0hZCtmK3wP2kVS+dN3LzApsQhGt7S3GKKbfHGrpk
debug1: Authentications that can continue: publickey     ← 服务端没接受，继续要别的方式
shutdownbot@2408:...b41f: Permission denied (publickey).
```

解读：`SHA256:x0H0…Grpk` 正是本地私钥对应的公钥指纹（已用 `ssh-keygen -l` 核对一致），**服务端确实收到了这把公钥但拒绝它**。即目标机没有授权这把公钥。

### 3.4 定位到目标机 authorized_keys——根因

经核查，「目标机」就是本机：
- `shutdownbot` 是**本地用户**（uid 1001，家目录 `/home/shutdownbot`）；
- 该 IPv6 为 loopback 直连路由，`sshd` 监听 `[::]:22`；
- 主机指纹比对一致：本机 `ssh_host_ed25519_key.pub` = `SHA256:8REkiy4SlLKiMpjm…`，与登录时服务端 Reported 完全相同。

查看 `/home/shutdownbot/.ssh/authorized_keys`，发现里面存的是**另一把旧公钥**：

```
ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAACAQDBK6m9ncFQ…   awakeonlan-app-shutdown   ← 模数以 AAACAQDBK6m9nc… 开头
```

而手机用的是 **`power-pulse-awakeonlan-shutdown@local`**（模数以 `AAACAQCP18YLb4yM21+…` 开头），两把根本不是同一把密钥。
→ **根因：目标机 `authorized_keys` 部署的是旧公钥，没有当前这把；手机的新私钥自然认证失败。**

## 4. 解决方法（已执行并验证通过）

在**目标机**把当前公钥追加进 `authorized_keys`（保留原有那把，非破坏），修正权限后验证：

```bash
# 1) 追加本仓库的公钥（用 sudo 写入本地用户目录）
cat ~/.ssh/awakeonlan_shutdown.pub | sudo tee -a /home/shutdownbot/.ssh/authorized_keys >/dev/null

# 2) 规范权限与归属（OpenSSH 对权限敏感，过松会被忽略）
sudo chmod 700 /home/shutdownbot/.ssh
sudo chmod 600 /home/shutdownbot/.ssh/authorized_keys
sudo chown -R shutdownbot:shutdownbot /home/shutdownbot/.ssh

# 3) 用私钥+口令验证登录（非交互，askpass）
printf '%s\n' '你的口令' > /tmp/askpass.sh && chmod +x /tmp/askpass.sh
SSH_ASKPASS=/tmp/askpass.sh SSH_ASKPASS_REQUIRE=force \
  ssh -i ~/.ssh/awakeonlan_shutdown shutdownbot@2408:823c:a615:9454:ce28:aaff:fea7:b41f 'echo CONNECT_OK'
# 期望输出：CONNECT_OK
```

> ⚠️ IPv6 地址里的冒号别打成问号等字符（排查中踩过的坑）；`tee -a` 是追加，避免覆盖已有授权。

执行后 `authorized_keys` 同时存在两把公钥，手机用当前私钥即可登录（用户已手动验证通过）。

## 5. 复盘要点

1. **先分清是哪条报错。** 「SSH 认证失败 / 私口令错误 / 私钥格式不受支持」分别指向「服务端拒钥 / 口令错或尾随空白 / 内容损坏或填路径」。本次误把第一条当成口令问题，绕了弯；**以屏幕确切原文为第一线索**能直接收敛。
2. **别假设公钥已部署。** `authorized_keys` 里可能存的是另一把旧密钥（轮换、换机器、改过密钥都会造成「这里明明有密钥却登不上」）。部署/轮换后务必核对指纹是否对应当前私钥。
3. **App 不读文件，要贴全文。** 「SSH 私钥」字段必须粘贴私钥整段原文；填路径会报 `invalid privatekey`。
4. **目标机可能就在本机。** loopback 可达 + 本地用户 + 主机指纹一致，三者同时成立即可确认「手机连的就是这台」。部署时按真实目标机操作即可。

## 6. 附：顺带发现并修复的代码缺陷（口令未 trim）

排查中发现一个稳健性 bug：保存凭据时 **私钥内容在提交端做了 `trim()`，但口令 / sudo 口令没有**——用户复制粘贴口令时带入的末尾换行或空格会让 JSch 解不出密钥（实测：末尾加 `\n`/空格即失败）。

已修复（对称地 trim 私钥、口令、sudo 口令）：

- `mobile-app/android/app/src/main/java/com/powerpulse/ssh/SshModule.kt`
  - `SaveCredentials`：`secret = secret.trim()`、`passphrase = passphrase.trim()`、`sudoPassword.trim()…`（replaceSecret 分支与 else 分支都改）。
  - `runShutdown`：`credentials.passphrase.trim().ifEmpty { null }`——**已存坏的旧记录读取时也能当场修正**，无需重新保存。
- `mobile-app/src/components/SshShutdownForm.tsx`
  - 提交调用：`sshPassphrase.trim()`、`sshSudoPassword.trim()`（`sshSecret.trim()` 原本已有）。

> 这是「复制口令带尾随空白 → 认证失败」隐患的根因级修复。与本次服务端部署问题相互独立，建议一并纳入 Release 构建后再发版验证。

## 7. 未来验证清单

- [ ] `authorized_keys` 中的公钥指纹 == 当前私钥指纹（`ssh-keygen -l`）。
- [ ] `.ssh` 目录 `700`、`authorized_keys` `600`，归属正确。
- [ ] 私钥为 RSA/ECDSA（App 不支持 ed25519），且服务端提供 `rsa-sha2-*` / `ecdsa-sha2-*` 主机密钥。
- [ ] App「添加关机设备」粘贴私钥**全文**、口令无尾随空白。
- [ ] 直连验证：`ssh -i <私钥> user@host 'echo OK'` 通过后再让用户从手机操作。
