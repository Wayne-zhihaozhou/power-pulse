package com.powerpulse.ssh

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import org.json.JSONObject
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Credentials used for the optional remote-shutdown feature.
 *
 * They deliberately live outside devices.json: a value is encrypted with an
 * AES-256-GCM key that is generated and kept inside the Android Keystore, so
 * the raw secret never touches the JSON file that react-native-fs writes.
 */
internal data class SshCredentials(
    val secret: String,
    val passphrase: String,
    val sudoPassword: String,
)

internal object SecretStore {
    private const val PREFS_NAME = "awakeonlan_ssh_credentials"
    private const val KEY_ALIAS = "awakeonlan_ssh_credentials_key"
    private const val TRANSFORMATION = "AES/GCM/NoPadding"
    private const val GCM_TAG_BITS = 128
    private const val GCM_IV_BYTES = 12

    private fun prefs(context: Context) =
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun save(context: Context, deviceId: String, credentials: SshCredentials) {
        val json = JSONObject()
            .put("secret", credentials.secret)
            .put("passphrase", credentials.passphrase)
            .put("sudoPassword", credentials.sudoPassword)
            .toString()
        prefs(context)
            .edit()
            .putString(deviceId, encrypt(json))
            .apply()
    }

    fun load(context: Context, deviceId: String): SshCredentials? {
        val stored = prefs(context).getString(deviceId, null) ?: return null
        return try {
            val json = JSONObject(decrypt(stored))
            SshCredentials(
                secret = json.optString("secret"),
                passphrase = json.optString("passphrase"),
                sudoPassword = json.optString("sudoPassword"),
            )
        } catch (_: Exception) {
            // Keystore key was invalidated or the encrypted blob cannot be
            // decrypted (e.g. app data restored on another device).
            delete(context, deviceId)
            null
        }
    }

    fun delete(context: Context, deviceId: String) {
        prefs(context).edit().remove(deviceId).apply()
    }

    private fun encrypt(plain: String): String {
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey())
        val iv = cipher.iv
        check(iv.size == GCM_IV_BYTES) { "Unexpected GCM IV length" }
        val ciphertext = cipher.doFinal(plain.toByteArray(Charsets.UTF_8))
        return Base64.encodeToString(iv + ciphertext, Base64.NO_WRAP)
    }

    private fun decrypt(encoded: String): String {
        val data = Base64.decode(encoded, Base64.NO_WRAP)
        check(data.size > GCM_IV_BYTES) { "Invalid encrypted credential" }
        val iv = data.copyOfRange(0, GCM_IV_BYTES)
        val ciphertext = data.copyOfRange(GCM_IV_BYTES, data.size)
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(
            Cipher.DECRYPT_MODE,
            getOrCreateKey(),
            GCMParameterSpec(GCM_TAG_BITS, iv),
        )
        return String(cipher.doFinal(ciphertext), Charsets.UTF_8)
    }

    private fun getOrCreateKey(): SecretKey {
        val keyStore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (keyStore.getKey(KEY_ALIAS, null) as? SecretKey)?.let { return it }

        val generator = KeyGenerator.getInstance(
            KeyProperties.KEY_ALGORITHM_AES,
            "AndroidKeyStore",
        )
        generator.init(
            KeyGenParameterSpec.Builder(
                KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build(),
        )
        return generator.generateKey()
    }
}
