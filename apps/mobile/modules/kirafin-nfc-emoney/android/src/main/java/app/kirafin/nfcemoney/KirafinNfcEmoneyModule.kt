package app.kirafin.nfcemoney

import android.content.Intent
import android.nfc.NfcAdapter
import android.nfc.Tag
import android.nfc.TagLostException
import android.nfc.tech.IsoDep
import android.nfc.tech.NfcF
import android.os.Bundle
import android.provider.Settings
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.IOException
import java.util.concurrent.atomic.AtomicBoolean

private class NfcUnsupportedCardException(message: String) : IllegalStateException(message)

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

      // Delay presence checks so brief hand tremor does not disconnect IsoDep mid-APDU.
      val extras = Bundle().apply {
        putInt(NfcAdapter.EXTRA_READER_PRESENCE_CHECK_DELAY, 5000)
      }

      val callback = NfcAdapter.ReaderCallback { tag: Tag ->
        if (!activeScanFlag.compareAndSet(true, false)) {
          return@ReaderCallback
        }
        try {
          val result = readWithStabilizationRetry(tag)
          promise.resolve(result)
        } catch (err: TagLostException) {
          promise.reject(
            "ERR_TAG_LOST",
            "ERR_TAG_LOST: Card moved away too quickly.",
            err
          )
        } catch (err: NfcUnsupportedCardException) {
          promise.reject(
            "ERR_UNSUPPORTED_CARD",
            "ERR_UNSUPPORTED_CARD: ${err.message ?: "Card type not supported."}",
            err
          )
        } catch (err: Exception) {
          val msg = err.message ?: "Could not read NFC chip."
          val code = if (msg.contains("Tag", ignoreCase = true)) "ERR_TAG_LOST" else "ERR_NFC_READ"
          promise.reject(code, "$code: $msg", err)
        } finally {
          activity.runOnUiThread {
            try {
              adapter.disableReaderMode(activity)
            } catch (_: Exception) {
            }
          }
        }
      }

      activity.runOnUiThread {
        adapter.enableReaderMode(activity, callback, flags, extras)
      }
    }
  }

  private fun readWithStabilizationRetry(tag: Tag): Map<String, Any?> {
    var lastError: Exception? = null
    for (attempt in 0..1) {
      try {
        if (attempt > 0) {
          Thread.sleep(90)
        }
        return readIndonesianCardTag(tag)
      } catch (err: TagLostException) {
        lastError = err
      } catch (err: IOException) {
        lastError = err
      }
    }
    throw (lastError ?: TagLostException())
  }

  private fun readIndonesianCardTag(tag: Tag): Map<String, Any?> {
    val uidHex = tag.id.joinToString("") { "%02X".format(it) }

    val felica = NfcF.get(tag)
    if (felica != null) {
      return readFelicaCard(felica, tag.id, uidHex)
    }

    val isoDep = IsoDep.get(tag)
      ?: throw NfcUnsupportedCardException("Unsupported card technology.")

    isoDep.timeout = 5000
    if (!isoDep.isConnected) {
      isoDep.connect()
    }

    isoDep.use { dep ->
      probeMandiriEmoney(dep, uidHex)?.let { return it }
      probeBcaFlazz(dep, uidHex)?.let { return it }
      probeBniTapCash(dep, uidHex)?.let { return it }
      probeBriBrizzi(dep, uidHex)?.let { return it }
      probeJakCardAndMegaCash(dep, uidHex)?.let { return it }

      throw NfcUnsupportedCardException("Card AID did not match supported Indonesian e-money issuers.")
    }
  }

  private fun readFelicaCard(felica: NfcF, idm: ByteArray, uidHex: String): Map<String, Any?> {
    if (idm.size < 8) {
      throw NfcUnsupportedCardException("Invalid FeliCa IDm length.")
    }
    felica.timeout = 4000
    if (!felica.isConnected) {
      felica.connect()
    }
    felica.use { nfcF ->
      val serviceCodes = listOf(
        Pair(0x0F.toByte(), 0x09.toByte()),
        Pair(0x0B.toByte(), 0x10.toByte()),
        Pair(0x08.toByte(), 0x10.toByte()),
      )
      for ((low, high) in serviceCodes) {
        val readCmd = byteArrayOf(
          16.toByte(),
          0x06.toByte(),
          idm[0], idm[1], idm[2], idm[3], idm[4], idm[5], idm[6], idm[7],
          0x01.toByte(),
          low, high,
          0x01.toByte(),
          0x80.toByte(), 0x00.toByte(),
        )
        val resp = nfcF.transceive(readCmd)
        if (resp.size >= 13 && resp[10].toInt() == 0x00) {
          val blockHex = resp.copyOfRange(13, resp.size).joinToString("") { "%02X".format(it) }
          return mapOf(
            "uidHex" to uidHex,
            "tech" to "felica",
            "issuerHint" to "kmt_commuter",
            "panHex" to null,
            "balanceResponseHex" to blockHex,
            "historyResponsesHex" to emptyList<String>(),
          )
        }
      }
      throw NfcUnsupportedCardException("Unsupported FeliCa transit purse.")
    }
  }

  private fun probeMandiriEmoney(dep: IsoDep, uidHex: String): Map<String, Any?>? {
    val selects = listOf("00A40400080000000000000001", "00A4040008000000000000000100")
    for (selectCmd in selects) {
      val selResp = transceiveWithGetResponse(dep, hexToBytes(selectCmd))
      if (!isSuccessSw(selResp)) continue

      val panResp = safeTransceive(dep, hexToBytes("00B300003F"))
      val balCmds = listOf("00B500000A", "00B5000000")
      for (balCmd in balCmds) {
        val balResp = safeTransceive(dep, hexToBytes(balCmd))
        if (isSuccessSw(balResp) && balResp.size >= 6) {
          return mapOf(
            "uidHex" to uidHex,
            "tech" to "isodep",
            "issuerHint" to "mandiri_emoney",
            "panHex" to bytesToHex(panResp),
            "balanceResponseHex" to bytesToHex(balResp),
            "historyResponsesHex" to emptyList<String>(),
          )
        }
      }
    }
    return null
  }

  private fun probeBcaFlazz(dep: IsoDep, uidHex: String): Map<String, Any?>? {
    val flazzSelects = listOf(
      "00A404000B666C617A7A636172643130",
      "00A404000B666C617A7A63617264313000",
      "00A4040007A00000000101",
      "00A4040005B000000001",
    )
    for (selectCmd in flazzSelects) {
      val selResp = transceiveWithGetResponse(dep, hexToBytes(selectCmd))
      if (!isSuccessSw(selResp)) continue

      for (balCmd in listOf("805C000004", "805C000204", "906C0000010000")) {
        val balResp = safeTransceive(dep, hexToBytes(balCmd))
        if (isSuccessSw(balResp) && balResp.size >= 5) {
          return mapOf(
            "uidHex" to uidHex,
            "tech" to "isodep",
            "issuerHint" to "bca_flazz",
            "panHex" to null,
            "balanceResponseHex" to bytesToHex(balResp),
            "historyResponsesHex" to emptyList<String>(),
          )
        }
      }
    }

    // DESFire EV1/EV2 native select fallback for Flazz Gen 2 cards
    for (appCmd in listOf("905A00000301000000", "905A00000300000100")) {
      val selResp = safeTransceive(dep, hexToBytes(appCmd))
      if (isSuccessSw(selResp)) {
        for (valCmd in listOf("906C0000010000", "906C0000010100", "805C000004")) {
          val balResp = safeTransceive(dep, hexToBytes(valCmd))
          if (isSuccessSw(balResp) && balResp.size >= 6) {
            return mapOf(
              "uidHex" to uidHex,
              "tech" to "isodep",
              "issuerHint" to "bca_flazz",
              "panHex" to null,
              "balanceResponseHex" to bytesToHex(balResp),
              "historyResponsesHex" to emptyList<String>(),
            )
          }
        }
      }
    }
    return null
  }

  private fun probeBniTapCash(dep: IsoDep, uidHex: String): Map<String, Any?>? {
    val selects = listOf(
      "00A4040007A0000000000001",
      "00A4040007A0000003410001",
      "00A4040007A0000000030001",
    )
    for (selectCmd in selects) {
      val selResp = transceiveWithGetResponse(dep, hexToBytes(selectCmd))
      if (!isSuccessSw(selResp)) continue

      for (balCmd in listOf("80320003040000000004", "9032030000", "9032030004")) {
        val balResp = safeTransceive(dep, hexToBytes(balCmd))
        if (isSuccessSw(balResp) && balResp.size >= 5) {
          return mapOf(
            "uidHex" to uidHex,
            "tech" to "isodep",
            "issuerHint" to "bni_tapcash",
            "panHex" to null,
            "balanceResponseHex" to bytesToHex(balResp),
            "historyResponsesHex" to emptyList<String>(),
          )
        }
      }
    }
    return null
  }

  private fun probeBriBrizzi(dep: IsoDep, uidHex: String): Map<String, Any?>? {
    val desfireApps = listOf(
      "905A00000300000100",
      "905A00000301000000",
      "905A00000300000000",
      "00A4040006F40000000001",
    )
    for (appCmd in desfireApps) {
      val selResp = safeTransceive(dep, hexToBytes(appCmd))
      if (!isSuccessSw(selResp)) continue

      for (balCmd in listOf("906C0000010000", "906C000000", "805C000004")) {
        val balResp = safeTransceive(dep, hexToBytes(balCmd))
        if (isSuccessSw(balResp) && balResp.size >= 6) {
          return mapOf(
            "uidHex" to uidHex,
            "tech" to "isodep",
            "issuerHint" to "bri_brizzi",
            "panHex" to null,
            "balanceResponseHex" to bytesToHex(balResp),
            "historyResponsesHex" to emptyList<String>(),
          )
        }
      }
    }
    return null
  }

  private fun probeJakCardAndMegaCash(dep: IsoDep, uidHex: String): Map<String, Any?>? {
    val selects = listOf(
      Pair("00A4040005F000000001", "jakcard"),
      Pair("00A4040005F000000003", "jakcard"),
      Pair("00A4040006F00000000001", "megacash"),
    )
    for ((selectCmd, issuer) in selects) {
      val selResp = transceiveWithGetResponse(dep, hexToBytes(selectCmd))
      if (!isSuccessSw(selResp)) continue

      for (balCmd in listOf("805C000004", "805C000204")) {
        val balResp = safeTransceive(dep, hexToBytes(balCmd))
        if (isSuccessSw(balResp) && balResp.size >= 5) {
          return mapOf(
            "uidHex" to uidHex,
            "tech" to "isodep",
            "issuerHint" to issuer,
            "panHex" to null,
            "balanceResponseHex" to bytesToHex(balResp),
            "historyResponsesHex" to emptyList<String>(),
          )
        }
      }
    }
    return null
  }

  private fun transceiveWithGetResponse(dep: IsoDep, cmd: ByteArray): ByteArray {
    val resp = safeTransceive(dep, cmd)
    if (resp.size >= 2 && (resp[resp.size - 2].toInt() and 0xFF) == 0x61) {
      val le = resp[resp.size - 1]
      val getResp = byteArrayOf(0x00, 0xC0.toByte(), 0x00, 0x00, le)
      val tail = safeTransceive(dep, getResp)
      if (tail.isNotEmpty()) {
        return resp.copyOfRange(0, resp.size - 2) + tail
      }
    }
    return resp
  }

  private fun safeTransceive(dep: IsoDep, cmd: ByteArray): ByteArray {
    return try {
      dep.transceive(cmd)
    } catch (err: TagLostException) {
      throw err
    } catch (err: IOException) {
      if (!dep.isConnected) throw TagLostException()
      byteArrayOf()
    } catch (_: Exception) {
      byteArrayOf()
    }
  }

  private fun isSuccessSw(bytes: ByteArray): Boolean {
    if (bytes.size < 2) return false
    val sw1 = bytes[bytes.size - 2].toInt() and 0xFF
    val sw2 = bytes[bytes.size - 1].toInt() and 0xFF
    return (sw1 == 0x90 && sw2 == 0x00) ||
      (sw1 == 0x91 && (sw2 == 0x00 || sw2 == 0xAF)) ||
      sw1 == 0x61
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
