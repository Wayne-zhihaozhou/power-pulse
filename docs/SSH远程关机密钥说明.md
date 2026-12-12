# SSH 远程关机密钥 —— 生成与使用说明

> 本文档记录 **power-pulse「远程关机」**功能所用的 SSH 密钥的**生成、部署与使用方法**，方便后人照做。

## 1. 这个密钥是做什么的

power-pulse 的三大功能：

| 功能 | 方式 |
| --- | --- |
| 局域网开机 | WOL 广播包 |
| 远程开机 | ESP32-C3 异地转发 WOL |
| **远程关机** | **通过 SSH 登录目标 Linux，执行 `shutdown`** |

「远程关机」需要一把 SSH 私钥：用它在目标机器上免密码（或带口令）登录并执行关机命令。本密钥即为此用途命名：

- **文件名 / 用途名**：`awakeonlan_shutdown`
- **算法与长度**：RSA **4096**
- **是否带口令**：**是**（生成时设置 passphrase，登录时校验）

## 2. 密钥存放位置

| 文件 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| 私钥 | `~/.ssh/awakeonlan_shutdown` | `600` | 绝不外泄、不提交 git |
| 公钥 | `~/.ssh/awakeonlan_shutdown.pub` | `644` | 部署到目标机 `authorized_keys` |

> 说明：本仓库 `.gitignore` 已约定「本地 SSH 测试密钥 / 秘密」放在 `.secrets/` 且**永不提交**。当前按惯例放在主机的 `~/.ssh/`。若希望归入仓库管理，请放到 `.secrets/awakeonlan_shutdown*`（同样不进 git）。

## 3. 生成密钥（照做即可）

在任意装了 OpenSSH 的 Linux/macOS 主机上运行以下命令。脚本会**随机生成高强度口令**并打印出来，请务必当场保存。

```bash
set -e

# 1) 生成高强度随机口令（openssl 优先；缺失时回退到 /dev/urandom）
if command -v openssl >/dev/null 2>&1; then
  P=$(openssl rand -base64 30 | tr -dc 'A-Za-z0-9' | head -c 28)
else
  P=$(head -c 40 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 28)
fi
echo "PASSPHRASE=$P"

# 2) 生成 RSA 4096 密钥对，非交互、口令由 -N 直接给出
ssh-keygen -t rsa -b 4096 \
  -f ~/.ssh/awakeonlan_shutdown \
  -N "$P" \
  -C "power-pulse-awakeonlan-shutdown@local"

# 3) 设置权限
chmod 700 ~/.ssh
chmod 600 ~/.ssh/awakeonlan_shutdown
chmod 644 ~/.ssh/awakeonlan_shutdown.pub

# 4) 查看指纹（记录留存）
ssh-keygen -l -f ~/.ssh/awakeonlan_shutdown
```

生成后验证口令是否可用：

```bash
ssh-keygen -y -P "$P" -f ~/.ssh/awakeonlan_shutdown >/dev/null && echo OK || echo FAIL
```

> 若需**自定义口令**，把上面 `-N "$P"` 换成你的真实口令（用单引号包住即可）：`-N '你的口令'`。
> 若 `~/.ssh/awakeonlan_shutdown` 已存在，先删除或换文件名再执行，避免被提示覆盖。

## 4. 部署公钥到目标机

让私钥能登录哪台机器，就把公钥加到哪台机器的授权列表里（在**目标机**上操作一次）：

```bash
# 方式 A：自动（推荐，需先有一次带口令/密码的 SSH 登录）
ssh-copy-id -i ~/.ssh/awakeonlan_shutdown user@target-host

# 方式 B：手动
cat ~/.ssh/awakeonlan_shutdown.pub   # 在目标机执行下面一行
echo 'ssh-rsa AAAA... power-pulse-awakeonlan-shutdown@local' >> ~/.ssh/authorized_keys
chmod 700 ~/.ssh && chmod 600 ~/.ssh/authorized_keys
```

## 5. 使用私钥远程关机

```bash
# 基本用法（会要求输入生成时的口令）
ssh -i ~/.ssh/awakeonlan_shutdown user@target-host 'sudo shutdown -h now'

# 立即重启
ssh -i ~/.ssh/awakeonlan_shutdown user@target-host 'sudo reboot'
```

**免重复输入口令**（可选，适合「开机即用 / 无人值守」场景）：把私钥加入 `ssh-agent`：

```bash
eval "$(ssh-agent -s)"
ssh-add ~/.ssh/awakeonlan_shutdown   # 在这里输一次口令，之后该会话免输
```

> ⚠️ 带口令意味着**纯自动化登录仍会要求输入一次 passphrase**。若要做到完全无交互开机，用上面的 `ssh-agent` 缓存，或改用无口令密钥（安全性降低，按需权衡）。

## 6. App 侧凭据填写（mobile-app）

移动端不是直接读取本文件，而是通过原生模块把**私钥全文 + 口令**存进设备加密存储：

- 入口组件：`mobile-app/src/components/SshShutdownForm.tsx`
- 保存接口：`NativeSsh.SaveCredentials(deviceId, secret, passphrase, sudoPassword, replaceSecret)`
  - `secret` = 私钥全文（含 `-----BEGIN RSA PRIVATE KEY-----` 等整段）
  - `passphrase` = 本文件的口令
  - `sudoPassword` = 目标机执行关机所需 sudo 密码

因此在 App「添加关机设备」表单中粘贴：**私钥完整内容** + **本文第 3 节的 passphrase**。

## 7. 安全注意事项

- 私钥为 `600`、`~/.ssh` 为 `700`；**绝不提交 git**。
- 口令务必单独妥善保存（随机生成时不会写入任何文件）。一旦丢失且未备份，该私钥将无法解锁。
- 建议为目标机用户加 **sudo 限制**（`/etc/sudoers.d/`），让该账号只能执行关机相关命令，缩小风险面。
- 定期轮换：删除旧密钥、在目标机 `authorized_keys` 中移除对应公钥，再按第 3 节生成新密钥。

## 8. 常见问题

| 现象 | 处理 |
| --- | --- |
| `Permission denied (publickey)` | 确认已部署公钥到目标机 `authorized_keys`；核对 `user`/`host`/端口（非 22 时用 `-p PORT`） |
| 一直提示输入口令 | 正常；首次会要。想免输请用第 5 节 `ssh-agent` |
| 提示密钥已存在 | 先 `rm ~/.ssh/awakeonlan_shutdown*` 再重新生成 |
| 想用不同长度/算法 | 改 `-b 4096`（如 3072）或 `-t ed25519`，但本项目约定为 RSA 4096 |
