package app.kirafin.nfcemoney

import android.content.Intent
import android.nfc.NfcAdapter
import android.nfc.Tag
import android.nfc.tech.IsoDep
import android.nfc.tech.NfcF
import android.provider.Settings
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.atomic.AtomicBoolean

class KirafinNfcEmoneyModule : Module() {
  private val activeScanFlag = AtomicBoolean(false)

  override fun definition() = ModuleDefinition {
    Name("KirafinNfcEmoney")

    AsyncFunction("isNfcSupported") {
      val context = appContext.reactContext ?: return@AsyncFunction false
      NfcAdapter.getDefaultAdapter(context) != null
    }

    AsyncFunction("isNfcEnabled") {
      val context = appContext.reactContext ?: return@AsyncFunction false
      NfcAdapter.getDefaultAdapter(context)?.isEnabled == true
    }

    AsyncFunction("openNfcSettings") {
      val context = appContext.reactContext ?: return@AsyncFunction false
      val intent = Intent(Settings.ACTION_NFC_SETTINGS).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      context.startActivity(intent)
      true
    }

    AsyncFunction("cancelScan") {
      val activity = appContext.currentActivity ?: return@AsyncFunction null
      val adapter = NfcAdapter.getDefaultAdapter(activity)
      activeScanFlag.set(false)
      activity.runOnUiThread {
        adapter?.disableReaderMode(activity)
      }
      null
    }

    AsyncFunction("scanSingleCard") { promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject("ERR_NO_ACTIVITY", "Active screen is required for NFC scanning.", null)
        return@AsyncFunction
      }
      val adapter = NfcAdapter.getDefaultAdapter(activity)
      if (adapter == null) {
        promise.reject("ERR_NFC_UNSUPPORTED", "This Android device has no NFC hardware.", null)
        return@AsyncFunction
      }
      if (!adapter.isEnabled) {
        promise.reject("ERR_NFC_DISABLED", "NFC is disabled in Android settings.", null)
        return@AsyncFunction
      }

      activeScanFlag.set(true)
      val flags =
        NfcAdapter.FLAG_READER_NFC_A or
          NfcAdapter.FLAG_READER_NFC_B or
          NfcAdapter.FLAG_READER_NFC_F or
          NfcAdapter.FLAG_READER_SKIP_NDEF_CHECK

      val callback = NfcAdapter.ReaderCallback { tag: Tag ->
        if (!activeScanFlag.compareAndSet(true, false)) {
          return@ReaderCallback
        }
        try {
          val result = readIndonesianCardTag(tag)
          activity.runOnUiThread { adapter.disableReaderMode(activity) }
          promise.resolve(result)
        } catch (err: Exception) {
          activity.runOnUiThread { adapter.disableReaderMode(activity) }
          promise.reject(
            "ERR_NFC_READ",
            err.message ?: "Hold the e-money card steady behind your phone and try again.",
            err
          )
        }
      }

      activity.runOnUiThread {
        adapter.enableReaderMode(activity, callback, flags, null)
      }
    }
  }

  private fun readIndonesianCardTag(tag: Tag): Map<String, Any?> {
    val uidHex = tag.id.joinToString("") { "%02X".format(it) }

    val felica = NfcF.get(tag)
    if (felica != null) {
      felica.connect()
      felica.use { nfcF ->
        val idm = tag.id
        // Read Block 0 from FeliCa Service 0x090F (KMT Commuter / standard FeliCa transit purse).
        val readCmd = byteArrayOf(
          16.toByte(),
          0x06.toByte(),
          idm[0], idm[1], idm[2], idm[3], idm[4], idm[5], idm[6], idm[7],
          0x01.toByte(),
          0x0F.toByte(), 0x09.toByte(),
          0x01.toByte(),
          0x80.toByte(), 0x00.toByte()
        )
        val resp = nfcF.transceive(readCmd)
        val blockHex = if (resp.size > 12) {
          resp.copyOfRange(12, resp.size).joinToString("") { "%02X".format(it) }
        } else {
          resp.joinToString("") { "%02X".format(it) }
        }
        return mapOf(
          "uidHex" to uidHex,
          "tech" to "felica",
          "issuerHint" to "kmt_commuter",
          "panHex" to null,
          "balanceResponseHex" to blockHex,
          "historyResponsesHex" to emptyList<String>()
        )
      }
    }

    val isoDep = IsoDep.get(tag)
      ?: throw IllegalStateException("Unsupported card technology. Use an ISO-DEP or FeliCa e-money card.")

    isoDep.timeout = 4000
    isoDep.connect()
    isoDep.use { dep ->
      // Probe Mandiri e-money AID 00000000000001
      val mandiriSelect = dep.transceive(hexToBytes("00A40400080000000000000001"))
      if (isSuccessSw(mandiriSelect)) {
        val panResp = safeTransceive(dep, hexToBytes("00B300003F"))
        val balResp = dep.transceive(hexToBytes("00B500000A"))
        return mapOf(
          "uidHex" to uidHex,
          "tech" to "isodep",
          "issuerHint" to "mandiri_emoney",
          "panHex" to bytesToHex(panResp),
          "balanceResponseHex" to bytesToHex(balResp),
          "historyResponsesHex" to emptyList<String>()
        )
      }

      // Probe BCA Flazz AID 666C617A7A636172643130 ("flazzcard10")
      val flazzSelect = dep.transceive(hexToBytes("00A404000B666C617A7A636172643130"))
      if (isSuccessSw(flazzSelect)) {
        val balResp = dep.transceive(hexToBytes("805C000004"))
        return mapOf(
          "uidHex" to uidHex,
          "tech" to "isodep",
          "issuerHint" to "bca_flazz",
          "panHex" to null,
          "balanceResponseHex" to bytesToHex(balResp),
          "historyResponsesHex" to emptyList<String>()
        )
      }

      // Probe BNI TapCash Purse AID A0000000000001
      val tapCashSelect = dep.transceive(hexToBytes("00A4040007A0000000000001"))
      if (isSuccessSw(tapCashSelect)) {
        val balResp = dep.transceive(hexToBytes("80320003040000000004"))
        return mapOf(
          "uidHex" to uidHex,
          "tech" to "isodep",
          "issuerHint" to "bni_tapcash",
          "panHex" to null,
          "balanceResponseHex" to bytesToHex(balResp),
          "historyResponsesHex" to emptyList<String>()
        )
      }

      // Fallback probe for JakCard / BRIZZI / MegaCash standard purse balance read
      val jakSelect = safeTransceive(dep, hexToBytes("00A4040005F000000001"))
      if (isSuccessSw(jakSelect)) {
        val balResp = dep.transceive(hexToBytes("805C000004"))
        return mapOf(
          "uidHex" to uidHex,
          "tech" to "isodep",
          "issuerHint" to "jakcard",
          "panHex" to null,
          "balanceResponseHex" to bytesToHex(balResp),
          "historyResponsesHex" to emptyList<String>()
        )
      }

      val genericDesfire = safeTransceive(dep, hexToBytes("906C000000"))
      if (genericDesfire.size >= 4) {
        return mapOf(
          "uidHex" to uidHex,
          "tech" to "isodep",
          "issuerHint" to "bri_brizzi",
          "panHex" to null,
          "balanceResponseHex" to bytesToHex(genericDesfire),
          "historyResponsesHex" to emptyList<String>()
        )
      }

      throw IllegalStateException("Unrecognized smartcard AID. Hold card closer and keep steady.")
    }
  }

  private fun safeTransceive(dep: IsoDep, cmd: ByteArray): ByteArray {
    return try {
      dep.transceive(cmd)
    } catch (_: Exception) {
      byteArrayOf()
    }
  }

  private fun isSuccessSw(bytes: ByteArray): Boolean {
    if (bytes.size < 2) return false
    val sw1 = bytes[bytes.size - 2].toInt() and 0xFF
    val sw2 = bytes[bytes.size - 1].toInt() and 0xFF
    return (sw1 == 0x90 && sw2 == 0x00) || sw1 == 0x91 || sw1 == 0x61
  }

  private fun hexToBytes(hex: String): ByteArray {
    val clean = hex.replace(" ", "")
    return ByteArray(clean.length / 2) { i ->
      clean.substring(i * 2, i * 2 + 2).toInt(16).toByte()
    }
  }

  private fun bytesToHex(bytes: ByteArray): String =
    bytes.joinToString("") { "%02X".format(it) }
}
