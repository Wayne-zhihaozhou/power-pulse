package com.powerpulse.ssh

import com.powerpulse.specs.NativeSshSpec
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.annotations.ReactModule
import com.jcraft.jsch.ChannelExec
import com.jcraft.jsch.JSch
import com.jcraft.jsch.JSchChangedHostKeyException
import com.jcraft.jsch.Session
import com.jcraft.jsch.UIKeyboardInteractive
import com.jcraft.jsch.UserInfo
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.concurrent.Executors

@ReactModule(name = NativeSshSpec.NAME)
class SshModule(reactContext: ReactApplicationContext) : NativeSshSpec(reactContext) {

    private val executor = Executors.newSingleThreadExecutor()
    private val hostKeys =
        TofuHostKeyRepository(File(reactContext.filesDir, "ssh_known_hosts.tsv"))

    override fun invalidate() {
        executor.shutdownNow()
        super.invalidate()
    }

    override fun Shutdown(
        deviceId: String,
        host: String,
        port: String,
        username: String,
        authType: String,
        action: String,
        promise: Promise,
    ) {
        executor.execute {
            try {
                promise.resolve(runShutdown(deviceId, host, port, username, authType, action))
            } catch (e: Throwable) {
                promise.reject("SSH_ERROR", friendlyMessage(e), e)
            }
        }
    }

    override fun SaveCredentials(
        deviceId: String,
        secret: String,
        passphrase: String,
        sudoPassword: String,
        replaceSecret: Boolean,
        promise: Promise,
    ) {
        executor.execute {
            try {
                require(deviceId.isNotBlank()) { "设备 ID 为空" }
                val existing = SecretStore.load(reactApplicationContext, deviceId)
                val merged = when {
                    replaceSecret -> {
                        require(secret.isNotEmpty()) { "密码或私钥不能为空" }
                        SshCredentials(
                            secret = secret,
                            passphrase = passphrase,
                            sudoPassword = sudoPassword.ifEmpty {
                                existing?.sudoPassword.orEmpty()
                            },
                        )
                    }
                    existing == null ->
                        error("未找到已保存的 SSH 凭据，请重新输入密码或私钥")
                    else -> existing.copy(
                        passphrase = passphrase.ifEmpty { existing.passphrase },
                        sudoPassword = sudoPassword.ifEmpty { existing.sudoPassword },
                    )
                }
                SecretStore.save(reactApplicationContext, deviceId, merged)
                promise.resolve(null)
            } catch (e: Throwable) {
                promise.reject("SSH_STORE_ERROR", friendlyMessage(e), e)
            }
        }
    }

    override fun HasCredentials(deviceId: String, promise: Promise) {
        executor.execute {
            try {
                promise.resolve(SecretStore.load(reactApplicationContext, deviceId) != null)
            } catch (e: Throwable) {
                promise.reject("SSH_STORE_ERROR", friendlyMessage(e), e)
            }
        }
    }

    override fun DeleteCredentials(deviceId: String, promise: Promise) {
        try {
            SecretStore.delete(reactApplicationContext, deviceId)
            promise.resolve(null)
        } catch (e: Throwable) {
            promise.reject("SSH_STORE_ERROR", friendlyMessage(e), e)
        }
    }

    override fun ForgetHostKey(host: String, promise: Promise) {
        try {
            hostKeys.forget(host)
            promise.resolve(null)
        } catch (e: Throwable) {
            promise.reject("SSH_ERROR", friendlyMessage(e), e)
        }
    }

    private fun runShutdown(
        deviceId: String,
        host: String,
        port: String,
        username: String,
        authType: String,
        action: String,
    ): String {
        require(deviceId.isNotBlank()) { "设备 ID 为空" }
        require(host.isNotBlank()) { "设备未填写 IP 地址或主机名" }
        require(username.isNotBlank()) { "请填写 SSH 用户名" }
        require(authType == "password" || authType == "key") { "不支持的认证方式: $authType" }

        val actionCommand = when (action) {
            "poweroff" -> "poweroff"
            "reboot" -> "reboot"
            "suspend" -> "suspend"
            else -> throw IllegalArgumentException("不支持的操作: $action")
        }
        val portNumber = if (port.isBlank()) 22 else {
            port.toIntOrNull()?.takeIf { it in 1..65535 }
                ?: throw IllegalArgumentException("SSH 端口无效: $port")
        }

        val credentials = SecretStore.load(reactApplicationContext, deviceId)
            ?: error("未保存 SSH 凭据，请先编辑设备并填写密码或私钥")
        require(credentials.secret.isNotEmpty()) { "SSH 凭据为空，请重新编辑设备" }

        val jsch = JSch()
        jsch.hostKeyRepository = hostKeys
        if (authType == "key") {
            val passphrase = credentials.passphrase.ifEmpty { null }?.toByteArray(Charsets.UTF_8)
            jsch.addIdentity(
                "device-$deviceId",
                credentials.secret.toByteArray(Charsets.UTF_8),
                null,
                passphrase,
            )
        }

        val session = jsch.getSession(username, host, portNumber)
        if (authType == "password") {
            session.setPassword(credentials.secret.toByteArray(Charsets.UTF_8))
            session.setConfig("PreferredAuthentications", "password,keyboard-interactive")
        } else {
            session.setConfig("PreferredAuthentications", "publickey")
            // Ed25519 needs Java 15+/BouncyCastle and is unreliable on Android,
            // so stick to algorithms that the Android JCE provides.
            session.setConfig(
                "PubkeyAcceptedAlgorithms",
                "rsa-sha2-512,rsa-sha2-256,ecdsa-sha2-nistp256," +
                    "ecdsa-sha2-nistp384,ecdsa-sha2-nistp521",
            )
        }
        // Same reasoning for the server host key: avoid negotiating ed25519,
        // which JSch cannot verify with the Android JCE.
        session.setConfig(
            "server_host_key",
            "rsa-sha2-512,rsa-sha2-256,ecdsa-sha2-nistp256," +
                "ecdsa-sha2-nistp384,ecdsa-sha2-nistp521",
        )
        // Skip JSch's optional ed25519/ed448 signature probes: they would try
        // to load BouncyCastle classes that are not bundled on Android.
        session.setConfig("CheckSignatures", "")
        session.setConfig("StrictHostKeyChecking", "ask")
        session.userInfo =
            CredentialUserInfo(
                password = if (authType == "password") credentials.secret else "",
                passphrase = credentials.passphrase,
            )

        try {
            session.connect(CONNECT_TIMEOUT_MS)

            val sudoPassword = credentials.sudoPassword
            val sudoFlags = if (sudoPassword.isNotEmpty()) "-S -p ''" else "-n"
            val command = "sudo $sudoFlags systemctl $actionCommand"

            val result = runCommand(session, command, sudoPassword)
            if (result.timedOut) {
                if (result.stderr.isNotBlank()) {
                    throw CommandFailed(commandDetail(result))
                }
                // The command was accepted; the host went offline before the
                // channel reported an exit status.
                return successMessage(action)
            }
            if (result.exitStatus != 0 && result.exitStatus != -1) {
                throw CommandFailed(commandDetail(result))
            }
            if (result.exitStatus == -1 && result.stderr.isNotBlank()) {
                throw CommandFailed(commandDetail(result))
            }
            return successMessage(action)
        } finally {
            session.disconnect()
        }
    }

    private fun runCommand(
        session: Session,
        command: String,
        sudoPassword: String,
    ): CommandResult {
        val channel = session.openChannel("exec") as ChannelExec
        val stdout = ByteArrayOutputStream()
        val stderr = ByteArrayOutputStream()
        try {
            channel.setCommand(command)
            channel.setPty(false)
            channel.setOutputStream(stdout)
            channel.setErrStream(stderr)
            val stdin = channel.getOutputStream()

            channel.connect(CHANNEL_CONNECT_TIMEOUT_MS)
            if (sudoPassword.isNotEmpty()) {
                // sudo -S reads the password from stdin, not from a TTY.
                stdin.write((sudoPassword + "\n").toByteArray(Charsets.UTF_8))
                stdin.flush()
            }

            val deadline = System.currentTimeMillis() + COMMAND_TIMEOUT_MS
            while (!channel.isClosed && System.currentTimeMillis() < deadline) {
                Thread.sleep(50)
            }
            val timedOut = !channel.isClosed
            val exitStatus = if (channel.isClosed) channel.exitStatus else -1
            return CommandResult(
                exitStatus = exitStatus,
                stdout = stdout.toString(Charsets.UTF_8.name()),
                stderr = stderr.toString(Charsets.UTF_8.name()),
                timedOut = timedOut,
            )
        } finally {
            channel.disconnect()
        }
    }

    private fun successMessage(action: String): String = when (action) {
        "reboot" -> "重启命令已发送"
        "suspend" -> "挂起命令已发送"
        else -> "关机命令已发送"
    }

    private fun commandDetail(result: CommandResult): String {
        val detail = result.stderr.trim().ifEmpty { result.stdout.trim() }
        return detail.ifEmpty {
            "命令执行失败（退出码 ${result.exitStatus}）"
        }
    }

    private fun friendlyMessage(error: Throwable): String {
        val raw = error.message?.trim().orEmpty()
        return when {
            error is JSchChangedHostKeyException ||
                raw.contains("HostKey has been changed", ignoreCase = true) ->
                "目标机 SSH 主机指纹已变化，已阻止连接以防中间人攻击。确认是重装系统后，请在设备编辑页点击“重置主机指纹”。"

            raw.contains("Auth fail", ignoreCase = true) ||
                raw.contains("Auth cancel", ignoreCase = true) ->
                "SSH 认证失败：请检查用户名、密码/私钥或密钥口令。Android 上请使用 RSA 或 ECDSA 私钥，不支持 ed25519 私钥。"

            raw.contains("Passphrase", ignoreCase = true) ->
                "私钥口令错误或缺失。"

            raw.contains("invalid key", ignoreCase = true) ||
                raw.contains("Unsupported", ignoreCase = true) ->
                "私钥格式不受支持。请使用 RSA（推荐）或 ECDSA 私钥；Android 上不支持 ed25519 私钥。"

            raw.contains("Connection refused", ignoreCase = true) ->
                "连接被拒绝：请确认目标机已开启 SSH 服务且端口正确。"

            raw.contains("Algorithm negotiation fail", ignoreCase = true) ||
                raw.contains("no matching", ignoreCase = true) ->
                "SSH 算法协商失败：目标机可能只提供 ed25519 主机密钥或过旧的算法。请确认目标机保留 RSA/ECDSA 主机密钥。"

            raw.contains("timeout", ignoreCase = true) ||
                raw.contains("timed out", ignoreCase = true) ->
                "连接超时：请检查 IP、端口、防火墙，以及手机与目标机是否在同一网络。"

            raw.contains("must have a tty", ignoreCase = true) ||
                raw.contains("no tty present", ignoreCase = true) ||
                raw.contains("a terminal is required", ignoreCase = true) ->
                "目标机 sudo 要求 TTY（常见于旧版 RHEL/CentOS 的 requiretty）。请配置 NOPASSWD，并在 sudoers 中移除 requiretty。"

            raw.contains("a password is required", ignoreCase = true) ->
                "目标机 sudo 需要密码。请填写 sudo 密码，或在目标机配置 NOPASSWD。"

            raw.contains("Sorry, try again", ignoreCase = true) ||
                raw.contains("incorrect password", ignoreCase = true) ->
                "sudo 密码错误，请检查后重试。"

            raw.contains("systemctl", ignoreCase = true) &&
                raw.contains("not found", ignoreCase = true) ->
                "目标机没有 systemctl（可能不是 systemd 系统）。"

            raw.isEmpty() -> error.javaClass.simpleName
            else -> raw
        }
    }

    private class CommandFailed(message: String) : Exception(message)

    private data class CommandResult(
        val exitStatus: Int,
        val stdout: String,
        val stderr: String,
        val timedOut: Boolean,
    )

    private class CredentialUserInfo(
        private val password: String,
        private val passphrase: String,
    ) : UserInfo, UIKeyboardInteractive {

        override fun getPassword(): String? = password.ifEmpty { null }

        override fun getPassphrase(): String? = passphrase.ifEmpty { null }

        override fun promptPassword(message: String?): Boolean = password.isNotEmpty()

        override fun promptPassphrase(message: String?): Boolean = passphrase.isNotEmpty()

        override fun promptYesNo(message: String?): Boolean {
            val text = message ?: return false
            // Unknown host: trust on first use. A changed host key must never
            // be accepted silently.
            return !text.contains("REMOTE HOST IDENTIFICATION HAS CHANGED", ignoreCase = true) &&
                !text.contains("delete the old key", ignoreCase = true)
        }

        override fun showMessage(message: String?) = Unit

        override fun promptKeyboardInteractive(
            destination: String?,
            name: String?,
            instruction: String?,
            prompt: Array<out String>?,
            echo: BooleanArray?,
        ): Array<String> {
            val asksForPassword =
                prompt?.any { it.contains("password", ignoreCase = true) } == true
            return if (asksForPassword && password.isNotEmpty()) {
                arrayOf(password)
            } else {
                emptyArray()
            }
        }
    }

    private companion object {
        const val CONNECT_TIMEOUT_MS = 15_000
        const val CHANNEL_CONNECT_TIMEOUT_MS = 5_000
        const val COMMAND_TIMEOUT_MS = 15_000L
    }
}
