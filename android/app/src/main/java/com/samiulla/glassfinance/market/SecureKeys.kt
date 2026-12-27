package com.samiulla.glassfinance.market

import android.content.Context
import android.content.SharedPreferences
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Seals/opens small secrets. On the phone: AES-256-GCM with a non-exportable key in the Android Keystore. */
interface SecretBox {
    fun seal(plain: ByteArray): ByteArray
    fun open(sealed: ByteArray): ByteArray
}

class KeystoreBox(private val alias: String = "gf_market_api_keys") : SecretBox {
    private fun key(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getEntry(alias, null) as? KeyStore.SecretKeyEntry)?.let { return it.secretKey }
        val g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        g.init(KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256).build())
        return g.generateKey()
    }
    override fun seal(plain: ByteArray): ByteArray {
        val c = Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.ENCRYPT_MODE, key())
        return c.iv + c.doFinal(plain)
    }
    override fun open(sealed: ByteArray): ByteArray {
        val c = Cipher.getInstance("AES/GCM/NoPadding")
        c.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, sealed, 0, 12))
        return c.doFinal(sealed, 12, sealed.size - 12)
    }
}

/**
 * Market-data keys typed in Settings → Market data (Upstox token, EODHD key). Stored only as Keystore-sealed
 * bytes in the private prefs file gf_secure_keys, which backup_rules.xml / data_extraction_rules.xml exclude
 * from Android/Google backup and device transfer (the Keystore key itself never leaves the phone, so a restored
 * copy could not be opened anyway). Never returned to JavaScript, never logged, never in ledger backups.
 */
class SecureKeys(ctx: Context, private val box: SecretBox = KeystoreBox()) {
    private val prefs: SharedPreferences = ctx.applicationContext.getSharedPreferences(FILE, Context.MODE_PRIVATE)
    fun put(provider: String, key: String?) {
        if (key.isNullOrBlank()) { prefs.edit().remove("k.$provider").apply(); return }
        prefs.edit().putString("k.$provider", Base64.encodeToString(box.seal(key.trim().toByteArray(Charsets.UTF_8)), Base64.NO_WRAP)).apply()
    }
    fun get(provider: String): String? = prefs.getString("k.$provider", null)?.let {
        try { String(box.open(Base64.decode(it, Base64.NO_WRAP)), Charsets.UTF_8) } catch (_: Exception) { null }
    }
    fun has(provider: String) = get(provider) != null
    companion object { const val FILE = "gf_secure_keys" }
}
