package com.powerpulse.ssh

import android.util.Base64
import android.util.Log
import com.jcraft.jsch.HostKey
import com.jcraft.jsch.HostKeyRepository
import com.jcraft.jsch.UserInfo
import java.io.File

/**
 * Trust-on-first-use host key repository.
 *
 * The first key seen for a host is remembered; later connections must present
 * the same key. This blocks a silent man-in-the-middle on the LAN while still
 * requiring zero configuration for a brand new device. A changed key is a hard
 * failure and can only be cleared explicitly from the device edit screen.
 */
internal class TofuHostKeyRepository(private val file: File) : HostKeyRepository {

    private val entries = LinkedHashMap<String, HostKey>()

    init {
        load()
    }

    @Synchronized
    override fun check(host: String, key: ByteArray): Int {
        val stored = entries[host] ?: return HostKeyRepository.NOT_INCLUDED
        return if (keyBytes(stored).contentEquals(key)) {
            HostKeyRepository.OK
        } else {
            HostKeyRepository.CHANGED
        }
    }

    @Synchronized
    override fun add(hostkey: HostKey, userinfo: UserInfo?) {
        entries[hostkey.getHost()] = hostkey
        persist()
    }

    @Synchronized
    override fun remove(host: String, type: String?) {
        remove(host, type, null)
    }

    @Synchronized
    override fun remove(host: String, type: String?, key: ByteArray?) {
        val victims = entries.filterValues { stored ->
            stored.getHost() == host &&
                (type == null || stored.getType() == type) &&
                (key == null || keyBytes(stored).contentEquals(key))
        }.keys
        entries.keys.removeAll(victims)
        persist()
    }

    @Synchronized
    override fun getKnownHostsRepositoryID(): String = "awakeonlan-tofu"

    @Synchronized
    override fun getHostKey(): Array<HostKey> = entries.values.toTypedArray()

    @Synchronized
    override fun getHostKey(host: String, type: String?): Array<HostKey> =
        entries.values
            .filter { it.getHost() == host && (type == null || it.getType() == type) }
            .toTypedArray()

    @Synchronized
    fun forget(host: String) {
        val victims = entries.keys.filter { storedHost ->
            storedHost == host ||
                storedHost == "[$host]" ||
                storedHost.startsWith("[$host]:")
        }
        entries.keys.removeAll(victims.toSet())
        persist()
    }

    private fun keyBytes(hostKey: HostKey): ByteArray =
        Base64.decode(hostKey.getKey(), Base64.NO_WRAP)

    private fun load() {
        if (!file.exists()) {
            return
        }
        try {
            file.forEachLine { line ->
                val parts = line.split('\t')
                if (parts.size >= 3 && parts[0].isNotBlank()) {
                    try {
                        val key = Base64.decode(parts[2], Base64.NO_WRAP)
                        entries[parts[0]] = HostKey(parts[0], key)
                    } catch (_: Exception) {
                        // Ignore malformed entries instead of failing every connection.
                    }
                }
            }
        } catch (e: Exception) {
            Log.w(TAG, "Unable to read saved SSH host keys", e)
        }
    }

    private fun persist() {
        val text = entries.values.joinToString("\n") { hostKey ->
            val key = Base64.encodeToString(keyBytes(hostKey), Base64.NO_WRAP)
            "${hostKey.getHost()}\t${hostKey.getType()}\t$key"
        }
        try {
            file.parentFile?.mkdirs()
            file.writeText(text)
        } catch (e: Exception) {
            // Keep the in-memory pin; failing to persist should not break the
            // current connection.
            Log.w(TAG, "Unable to persist SSH host keys", e)
        }
    }

    private companion object {
        const val TAG = "TofuHostKeyRepository"
    }
}
