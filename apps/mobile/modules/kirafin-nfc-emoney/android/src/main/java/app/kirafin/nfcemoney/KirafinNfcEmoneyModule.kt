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
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.atomic.AtomicBoolean

private class NfcUnsupportedCardException(message: String) : IllegalStateException(message)

private class NfcFlazzGen1EncryptedException(message: String) : IllegalStateException(message)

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
        } catch (err: NfcFlazzGen1EncryptedException) {
          promise.reject(
            "ERR_FLAZZ_GEN1_ENCRYPTED",
            "ERR_FLAZZ_GEN1_ENCRYPTED: ${err.message ?: "Legacy BCA Flazz Gen 1 card is encrypted."}",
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

      var flazzGen1Error: NfcFlazzGen1EncryptedException? = null
      try {
        probeBcaFlazz(dep, uidHex)?.let { return it }
      } catch (err: NfcFlazzGen1EncryptedException) {
        flazzGen1Error = err
      }

      probeBniTapCash(dep, uidHex)?.let { return it }
      probeBriBrizzi(dep, uidHex)?.let { return it }
      probeJakCardAndMegaCash(dep, uidHex)?.let { return it }

      if (flazzGen1Error != null) {
        throw flazzGen1Error
      }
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

  private fun extractPanDigits(bytes: ByteArray): String? {
    if (bytes.isEmpty()) return null
    val ascii = buildString(bytes.size) {
      for (b in bytes) {
        val v = b.toInt() and 0xFF
        append(if (v in 0x20..0x7E) v.toChar() else ' ')
      }
    }
    val track2Match = Regex(";(\\d{12,19})=").find(ascii)
    if (track2Match != null) {
      return track2Match.groupValues[1]
    }
    val digitsMatch = Regex("(\\d{16,19})").find(ascii)
    if (digitsMatch != null) {
      return digitsMatch.groupValues[1]
    }
    return bytesToHex(bytes)
  }

  private fun probeMandiriEmoney(dep: IsoDep, uidHex: String): Map<String, Any?>? {
    val selects = listOf(
      "00A40400080000000000000001",
      "00A4040008000000000000000100",
      "00A4040008A000000018300001",
      "00A4040008A00000001830000100",
    )
    for (selectCmd in selects) {
      val selResp = transceiveWithGetResponse(dep, hexToBytes(selectCmd))
      if (!isSuccessSw(selResp)) continue

      val panResp = safeTransceive(dep, hexToBytes("00B300003F"))
      val panExtracted = extractPanDigits(panResp)
      val balCmds = listOf("00B500000A", "00B5000000")
      for (balCmd in balCmds) {
        val balResp = safeTransceive(dep, hexToBytes(balCmd))
        if (isSuccessSw(balResp) && balResp.size >= 6) {
          val curBal = parseLittleEndianBalance(balResp)
          val (histRaw, histParsed) = readMandiriHistory(dep, curBal)
          return mapOf(
            "uidHex" to uidHex,
            "tech" to "isodep",
            "issuerHint" to "mandiri_emoney",
            "panHex" to panExtracted,
            "balanceResponseHex" to bytesToHex(balResp),
            "historyResponsesHex" to histRaw,
            "parsedHistoryItems" to histParsed,
          )
        }
      }

      // Mandiri alternate file record 00B2010400 stores 4-byte BE balance at [12..15].
      val recResp = safeTransceive(dep, hexToBytes("00B2010400"))
      if (isSuccessSw(recResp) && recResp.size >= 18) {
        val normalizedLe = "%02X%02X%02X%02X9000".format(
          recResp[15],
          recResp[14],
          recResp[13],
          recResp[12],
        )
        val curBal =
          ((recResp[12].toLong() and 0xFF) shl 24) or
            ((recResp[13].toLong() and 0xFF) shl 16) or
            ((recResp[14].toLong() and 0xFF) shl 8) or
            (recResp[15].toLong() and 0xFF)
        val (histRaw, histParsed) = readMandiriHistory(dep, curBal)
        return mapOf(
          "uidHex" to uidHex,
          "tech" to "isodep",
          "issuerHint" to "mandiri_emoney",
          "panHex" to panExtracted,
          "balanceResponseHex" to normalizedLe,
          "historyResponsesHex" to histRaw,
          "parsedHistoryItems" to histParsed,
        )
      }
    }
    return null
  }

  private fun probeBcaFlazz(dep: IsoDep, uidHex: String): Map<String, Any?>? {
    // Verified BCA Flazz Gen 2 AIDs (A0000000180F0000018001 + EF 0200 + 8032/805C).
    val flazzGen2Selects = listOf(
      "00A404000BA0000000180F0000018001",
      "00A404000BA0000000180F000001800100",
      "00A404000BA0000000180F0000018000",
      "00A404000B666C617A7A636172643130",
      "00A4040007A00000000101",
    )
    for (selectCmd in flazzGen2Selects) {
      val selResp = transceiveWithGetResponse(dep, hexToBytes(selectCmd))
      if (!isSuccessSw(selResp)) continue

      // Select EF 0200 and read Track 2 PAN info if exposed by the applet.
      safeTransceive(dep, hexToBytes("00A40100020200"))
      val infoResp = safeTransceive(dep, hexToBytes("00B081008E"))
      val panExtracted = extractPanDigits(infoResp)

      val bal8032 = safeTransceive(dep, hexToBytes("803200030400000000"))
      if (isSuccessSw(bal8032) && bal8032.size >= 6) {
        val normalizedBe = "00%02X%02X%02X9000".format(bal8032[1], bal8032[2], bal8032[3])
        val curBal =
          ((bal8032[1].toLong() and 0xFF) shl 16) or
            ((bal8032[2].toLong() and 0xFF) shl 8) or
            (bal8032[3].toLong() and 0xFF)
        val (histRaw, histParsed) = readFlazzHistory(dep, curBal)
        return mapOf(
          "uidHex" to uidHex,
          "tech" to "isodep",
          "issuerHint" to "bca_flazz",
          "panHex" to panExtracted,
          "balanceResponseHex" to normalizedBe,
          "historyResponsesHex" to histRaw,
          "parsedHistoryItems" to histParsed,
        )
      }

      for (balCmd in listOf("805C000204", "805C000004")) {
        val balResp = safeTransceive(dep, hexToBytes(balCmd))
        if (isSuccessSw(balResp) && balResp.size >= 5) {
          val normalized =
            if (balResp.size == 5) {
              "00%02X%02X%02X9000".format(balResp[0], balResp[1], balResp[2])
            } else {
              bytesToHex(balResp)
            }
          val curBal =
            if (balResp.size == 5) {
              ((balResp[0].toLong() and 0xFF) shl 16) or
                ((balResp[1].toLong() and 0xFF) shl 8) or
                (balResp[2].toLong() and 0xFF)
            } else {
              parseBigEndianBalance(balResp)
            }
          val (histRaw, histParsed) = readFlazzHistory(dep, curBal)
          return mapOf(
            "uidHex" to uidHex,
            "tech" to "isodep",
            "issuerHint" to "bca_flazz",
            "panHex" to panExtracted,
            "balanceResponseHex" to normalized,
            "historyResponsesHex" to histRaw,
            "parsedHistoryItems" to histParsed,
          )
        }
      }

      val desfireBal = safeTransceive(dep, hexToBytes("906C0000010000"))
      if (isSuccessSw(desfireBal) && desfireBal.size >= 6) {
        val curBal = parseLittleEndianBalance(desfireBal)
        val (histRaw, histParsed) = readFlazzHistory(dep, curBal)
        return mapOf(
          "uidHex" to uidHex,
          "tech" to "isodep",
          "issuerHint" to "bca_flazz",
          "panHex" to panExtracted,
          "balanceResponseHex" to bytesToHex(desfireBal),
          "historyResponsesHex" to histRaw,
          "parsedHistoryItems" to histParsed,
        )
      }
    }

    // Legacy BCA Flazz Gen 1 AID responds to SELECT but encrypts purse sectors with BCA private keys.
    for (gen1Select in listOf("00A4040009A00000000386980701", "00A4040009A0000000038698070100")) {
      val selResp = transceiveWithGetResponse(dep, hexToBytes(gen1Select))
      if (!isSuccessSw(selResp)) continue

      for (balCmd in listOf("803200030400000000", "805C000204", "805C000004")) {
        val balResp = safeTransceive(dep, hexToBytes(balCmd))
        if (isSuccessSw(balResp) && balResp.size >= 5) {
          val normalized =
            if (balResp.size >= 6 && balCmd.startsWith("8032")) {
              "00%02X%02X%02X9000".format(balResp[1], balResp[2], balResp[3])
            } else if (balResp.size == 5) {
              "00%02X%02X%02X9000".format(balResp[0], balResp[1], balResp[2])
            } else {
              bytesToHex(balResp)
            }
          return mapOf(
            "uidHex" to uidHex,
            "tech" to "isodep",
            "issuerHint" to "bca_flazz",
            "panHex" to null,
            "balanceResponseHex" to normalized,
            "historyResponsesHex" to emptyList<String>(),
          )
        }
      }

      throw NfcFlazzGen1EncryptedException("Legacy BCA Flazz Gen 1 uses encrypted MIFARE purse.")
    }

    return null
  }

  private fun probeBniTapCash(dep: IsoDep, uidHex: String): Map<String, Any?>? {
    val selects = listOf(
      "00A4040006112233445566",
      "00A4040008A000424E49100001",
      "00A4040007A0000000000001",
      "00A4040007A0000003410001",
      "00A4040007A0000000030001",
    )
    for (selectCmd in selects) {
      val selResp = transceiveWithGetResponse(dep, hexToBytes(selectCmd))
      if (!isSuccessSw(selResp)) continue

      for (balCmd in listOf("9032030000", "9032030004", "803200030400000000")) {
        val balResp = safeTransceive(dep, hexToBytes(balCmd))
        if (isSuccessSw(balResp) && balResp.size >= 5) {
          val normalized =
            if (balResp.size >= 18) {
              bytesToHex(balResp)
            } else if (balResp.size >= 6 && balCmd.startsWith("9032")) {
              "00%02X%02X%02X9000".format(balResp[2], balResp[3], balResp[4])
            } else if (balResp.size >= 6 && balCmd.startsWith("8032")) {
              "00%02X%02X%02X9000".format(balResp[1], balResp[2], balResp[3])
            } else {
              bytesToHex(balResp)
            }
          val curBal =
            if (balResp.size >= 6 && balCmd.startsWith("9032")) {
              ((balResp[2].toLong() and 0xFF) shl 16) or
                ((balResp[3].toLong() and 0xFF) shl 8) or
                (balResp[4].toLong() and 0xFF)
            } else if (balResp.size >= 6 && balCmd.startsWith("8032")) {
              ((balResp[1].toLong() and 0xFF) shl 16) or
                ((balResp[2].toLong() and 0xFF) shl 8) or
                (balResp[3].toLong() and 0xFF)
            } else {
              parseBigEndianBalance(balResp)
            }
          val (histRaw, histParsed) = readTapCashHistory(dep, curBal)
          return mapOf(
            "uidHex" to uidHex,
            "tech" to "isodep",
            "issuerHint" to "bni_tapcash",
            "panHex" to null,
            "balanceResponseHex" to normalized,
            "historyResponsesHex" to histRaw,
            "parsedHistoryItems" to histParsed,
          )
        }
      }
    }
    return null
  }

  private fun probeBriBrizzi(dep: IsoDep, uidHex: String): Map<String, Any?>? {
    val desfireApps = listOf(
      "905A00000301000000",
      "905A00000316000000",
      "905A00000300000100",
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
      Pair("00A404000E315449432E4943415348303101", "jakcard"),
      Pair("00A4040005F000000001", "jakcard"),
      Pair("00A4040005F000000003", "jakcard"),
      Pair("00A4040007A0000000030002", "megacash"),
      Pair("00A4040006F00000000001", "megacash"),
    )
    for ((selectCmd, issuer) in selects) {
      val selResp = transceiveWithGetResponse(dep, hexToBytes(selectCmd))
      if (!isSuccessSw(selResp)) continue

      val balCmds =
        if (issuer == "jakcard") {
          listOf("904C000004", "805C000004", "805C000204")
        } else {
          listOf("805C000004", "805C000204")
        }
      for (balCmd in balCmds) {
        val balResp = safeTransceive(dep, hexToBytes(balCmd))
        if (isSuccessSw(balResp) && balResp.size >= 5) {
          val normalized =
            if (balResp.size == 5) {
              "00%02X%02X%02X9000".format(balResp[0], balResp[1], balResp[2])
            } else {
              bytesToHex(balResp)
            }
          return mapOf(
            "uidHex" to uidHex,
            "tech" to "isodep",
            "issuerHint" to issuer,
            "panHex" to null,
            "balanceResponseHex" to normalized,
            "historyResponsesHex" to emptyList<String>(),
          )
        }
      }
    }
    return null
  }

  private data class ParsedHistoryEntry(
    val type: String,
    val amountMinor: Long,
    var balanceAfterMinor: Long,
    val occurredAtIso: String,
    val terminalId: String,
    val rawHex: String,
  )

  private fun parseLittleEndianBalance(bytes: ByteArray): Long {
    if (bytes.size < 4) return 0L
    return (bytes[0].toLong() and 0xFF) or
      ((bytes[1].toLong() and 0xFF) shl 8) or
      ((bytes[2].toLong() and 0xFF) shl 16) or
      ((bytes[3].toLong() and 0xFF) shl 24)
  }

  private fun parseBigEndianBalance(bytes: ByteArray): Long {
    if (bytes.size < 4) return 0L
    return ((bytes[0].toLong() and 0xFF) shl 24) or
      ((bytes[1].toLong() and 0xFF) shl 16) or
      ((bytes[2].toLong() and 0xFF) shl 8) or
      (bytes[3].toLong() and 0xFF)
  }

  private fun formatJakartaIso(cal: Calendar): String {
    val fmt = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'+07:00'", Locale.US)
    fmt.timeZone = TimeZone.getTimeZone("Asia/Jakarta")
    return fmt.format(cal.time)
  }

  private fun buildIsoJakartaFromEpoch(baseYear: Int, secs: Long): String {
    val cal = Calendar.getInstance(TimeZone.getTimeZone("Asia/Jakarta"))
    cal.set(baseYear, Calendar.JANUARY, 1, 0, 0, 0)
    cal.set(Calendar.MILLISECOND, 0)
    cal.add(Calendar.SECOND, secs.coerceIn(0L, 2_000_000_000L).toInt())
    return formatJakartaIso(cal)
  }

  private fun parseMandiriBcdTimestamp(dateHex: String, timeHex: String): String? {
    if (dateHex.length < 6 || timeHex.length < 6) return null
    val dd = dateHex.substring(0, 2).toIntOrNull() ?: return null
    val mm = dateHex.substring(2, 4).toIntOrNull() ?: return null
    val yy = dateHex.substring(4, 6).toIntOrNull() ?: return null
    val hh = timeHex.substring(0, 2).toIntOrNull() ?: return null
    val min = timeHex.substring(2, 4).toIntOrNull() ?: return null
    val ss = timeHex.substring(4, 6).toIntOrNull() ?: return null
    if (mm !in 1..12 || dd !in 1..31 || hh !in 0..23 || min !in 0..59 || ss !in 0..59) {
      return null
    }
    val cal = Calendar.getInstance(TimeZone.getTimeZone("Asia/Jakarta"))
    cal.set(2000 + yy, mm - 1, dd, hh, min, ss)
    cal.set(Calendar.MILLISECOND, 0)
    return formatJakartaIso(cal)
  }

  private fun extractAsciiOrHex(bytes: ByteArray, start: Int, end: Int): String {
    if (start >= bytes.size) return ""
    val safeEnd = end.coerceAtMost(bytes.size)
    val slice = bytes.copyOfRange(start, safeEnd)
    val ascii = buildString {
      for (b in slice) {
        val code = b.toInt() and 0xFF
        if (code in 32..126) append(code.toChar())
      }
    }.trim()
    return ascii.ifEmpty { bytesToHex(slice) }
  }

  private fun transceiveDesfireFull(dep: IsoDep, cmdHex: String): ByteArray {
    var resp = safeTransceive(dep, hexToBytes(cmdHex))
    if (resp.size < 2) return byteArrayOf()
    val buffer = mutableListOf<Byte>()
    while (true) {
      if (resp.size < 2) break
      val sw1 = resp[resp.size - 2].toInt() and 0xFF
      val sw2 = resp[resp.size - 1].toInt() and 0xFF
      for (i in 0 until resp.size - 2) buffer.add(resp[i])
      if (sw1 == 0x91 && sw2 == 0xAF) {
        resp = safeTransceive(dep, hexToBytes("90AF000000"))
      } else if (sw1 == 0x90 && sw2 == 0x00 || sw1 == 0x91 && sw2 == 0x00) {
        return buffer.toByteArray()
      } else {
        return byteArrayOf()
      }
    }
    return buffer.toByteArray()
  }

  private fun finalizeHistoryItems(
    entries: List<ParsedHistoryEntry>,
    currentBalance: Long,
  ): Pair<List<String>, List<Map<String, Any>>> {
    if (entries.isEmpty()) return Pair(emptyList(), emptyList())
    val deduped = LinkedHashMap<String, ParsedHistoryEntry>()
    for (entry in entries) {
      val key = "${entry.occurredAtIso}|${entry.type}|${entry.amountMinor}"
      if (!deduped.containsKey(key)) {
        deduped[key] = entry
      }
    }
    val sorted = deduped.values.sortedByDescending { it.occurredAtIso }
    if (currentBalance >= 0L && sorted.isNotEmpty()) {
      if (sorted[0].balanceAfterMinor <= 0L) {
        sorted[0].balanceAfterMinor = currentBalance
      }
      var runningAfter = sorted[0].balanceAfterMinor
      for (i in 1 until sorted.size) {
        val prevEntry = sorted[i - 1]
        val signedPrev = if (prevEntry.type == "income") prevEntry.amountMinor else -prevEntry.amountMinor
        val expectedBefore = (runningAfter - signedPrev).coerceAtLeast(0L)
        if (sorted[i].balanceAfterMinor <= 0L) {
          sorted[i].balanceAfterMinor = expectedBefore
        }
        runningAfter = sorted[i].balanceAfterMinor
      }
    }
    val rawList = sorted.map { it.rawHex }
    val mapList = sorted.map {
      mapOf(
        "type" to it.type,
        "amountMinor" to it.amountMinor,
        "balanceAfterMinor" to it.balanceAfterMinor,
        "occurredAtIso" to it.occurredAtIso,
        "terminalId" to it.terminalId,
        "rawHex" to it.rawHex,
      )
    }
    return Pair(rawList, mapList)
  }

  private fun readFlazzHistory(
    dep: IsoDep,
    currentBalance: Long,
  ): Pair<List<String>, List<Map<String, Any>>> {
    val parsed = mutableListOf<ParsedHistoryEntry>()
    safeTransceive(dep, hexToBytes("0000400B000004020000"))

    // Verified BCA Flazz Gen 2 SFI 0x84 & 0x85 60-byte transaction logs (epoch 1980-01-01 +07:00).
    for (sfi in listOf(0x84, 0x85)) {
      val fileBytes = mutableListOf<Byte>()
      for (chunkIdx in 0 until 16) {
        val offset = chunkIdx * 15
        val resp = safeTransceive(dep, hexToBytes("00B0%02X%02X0F".format(sfi, offset)))
        if (!isSuccessSw(resp) || resp.size <= 2) break
        for (i in 0 until resp.size - 2) fileBytes.add(resp[i])
      }
      val bytes = fileBytes.toByteArray()
      var pos = 0
      while (pos + 60 <= bytes.size) {
        val rec = bytes.copyOfRange(pos, pos + 60)
        pos += 60
        if (rec[0].toInt() == 0 && rec[1].toInt() == 0) continue
        val typeInt = ((rec[0].toInt() and 0xFF) shl 8) or (rec[1].toInt() and 0xFF)
        val isPayment = typeInt == 1024 || (rec[0].toInt() and 0xFF) == 0x04
        val amount =
          ((rec[6].toLong() and 0xFF) shl 16) or
            ((rec[7].toLong() and 0xFF) shl 8) or
            (rec[8].toLong() and 0xFF)
        if (amount <= 0L || amount > 50_000_000L) continue
        val balRaw =
          ((rec[1].toLong() and 0xFF) shl 24) or
            ((rec[2].toLong() and 0xFF) shl 16) or
            ((rec[3].toLong() and 0xFF) shl 8) or
            (rec[4].toLong() and 0xFF)
        val endBal = if (isPayment) balRaw else balRaw + amount
        val timeSecs =
          ((rec[38].toLong() and 0xFF) shl 24) or
            ((rec[39].toLong() and 0xFF) shl 16) or
            ((rec[40].toLong() and 0xFF) shl 8) or
            (rec[41].toLong() and 0xFF)
        if (timeSecs <= 0L) continue
        parsed.add(
          ParsedHistoryEntry(
            type = if (isPayment) "expense" else "income",
            amountMinor = amount,
            balanceAfterMinor = if (endBal in 0L..20_000_000L) endBal else 0L,
            occurredAtIso = buildIsoJakartaFromEpoch(1980, timeSecs),
            terminalId = extractAsciiOrHex(rec, 30, 38),
            rawHex = bytesToHex(rec),
          ),
        )
      }
    }

    // Fallback: DESFire circular record log on Flazz / TapCash variants.
    if (parsed.isEmpty()) {
      safeTransceive(dep, hexToBytes("9032030000"))
      for (recIdx in 0 until 10) {
        var data = transceiveDesfireFull(dep, "9032030001%02X20".format(recIdx))
        if (data.size < 25) {
          data = transceiveDesfireFull(dep, "90BB00000703%02X000001000000".format(recIdx))
        }
        if (data.size < 25) continue
        val typeByte = data[0].toInt() and 0xFF
        val isPayment = typeByte == 0x04 || typeByte == 0x01
        val isIncome = typeByte == 0x01 || typeByte == 0x03 || typeByte == 0x06
        if (!isPayment && !isIncome) continue
        val rawAmt =
          ((data[1].toLong() and 0xFF) shl 16) or
            ((data[2].toLong() and 0xFF) shl 8) or
            (data[3].toLong() and 0xFF)
        val amount = if (typeByte == 0x04 && rawAmt > 0x800000L) 16_777_216L - rawAmt else rawAmt
        if (amount <= 0L || amount > 50_000_000L) continue
        val sec =
          ((data[4].toLong() and 0xFF) shl 24) or
            ((data[5].toLong() and 0xFF) shl 16) or
            ((data[6].toLong() and 0xFF) shl 8) or
            (data[7].toLong() and 0xFF)
        if (sec <= 0L) continue
        val endBal =
          ((data[22].toLong() and 0xFF) shl 16) or
            ((data[23].toLong() and 0xFF) shl 8) or
            (data[24].toLong() and 0xFF)
        parsed.add(
          ParsedHistoryEntry(
            type = if (typeByte == 0x04) "expense" else "income",
            amountMinor = amount,
            balanceAfterMinor = if (endBal in 0L..20_000_000L) endBal else 0L,
            occurredAtIso = buildIsoJakartaFromEpoch(1980, sec),
            terminalId = extractAsciiOrHex(data, 14, 22),
            rawHex = bytesToHex(data),
          ),
        )
      }
    }

    return finalizeHistoryItems(parsed, currentBalance)
  }

  private fun readMandiriHistory(
    dep: IsoDep,
    currentBalance: Long,
  ): Pair<List<String>, List<Map<String, Any>>> {
    val parsed = mutableListOf<ParsedHistoryEntry>()
    val allHex = StringBuilder()
    for (recIdx in 0 until 16) {
      val resp = safeTransceive(dep, hexToBytes("00D1%02X0000".format(recIdx)))
      if (!isSuccessSw(resp) || resp.size <= 2) break
      val body = resp.copyOfRange(0, resp.size - 2)
      allHex.append(bytesToHex(body))
    }
    val hexStr = allHex.toString()
    var pos = 0
    while (pos + 48 <= hexStr.length) {
      val recHex = hexStr.substring(pos, pos + 48)
      pos += 48
      if (recHex.all { it == '0' }) continue
      val iso = parseMandiriBcdTimestamp(recHex.substring(0, 6), recHex.substring(6, 12)) ?: continue
      val recBytes = hexToBytes(recHex)
      val typeHex = recHex.substring(28, 32)
      val typeInt = typeHex.toIntOrNull() ?: typeHex.toIntOrNull(16) ?: 0
      val isIncome = typeInt == 100 || typeHex == "0100"
      val amount =
        (recBytes[16].toLong() and 0xFF) or
          ((recBytes[17].toLong() and 0xFF) shl 8) or
          ((recBytes[18].toLong() and 0xFF) shl 16) or
          ((recBytes[19].toLong() and 0xFF) shl 24)
      if (amount <= 0L || amount > 50_000_000L) continue
      val restBal =
        (recBytes[20].toLong() and 0xFF) or
          ((recBytes[21].toLong() and 0xFF) shl 8) or
          ((recBytes[22].toLong() and 0xFF) shl 16) or
          ((recBytes[23].toLong() and 0xFF) shl 24)
      parsed.add(
        ParsedHistoryEntry(
          type = if (isIncome) "income" else "expense",
          amountMinor = amount,
          balanceAfterMinor = if (restBal in 0L..20_000_000L) restBal else 0L,
          occurredAtIso = iso,
          terminalId = extractAsciiOrHex(recBytes, 7, 14),
          rawHex = recHex,
        ),
      )
    }
    return finalizeHistoryItems(parsed, currentBalance)
  }

  private fun readTapCashHistory(
    dep: IsoDep,
    currentBalance: Long,
  ): Pair<List<String>, List<Map<String, Any>>> {
    val parsed = mutableListOf<ParsedHistoryEntry>()
    val chunks = mutableListOf<ByteArray>()
    for (rec in 1..10) {
      val resp = safeTransceive(dep, hexToBytes("9032010001%02X00".format(rec)))
      if (!isSuccessSw(resp) || resp.size < 18) continue
      chunks.add(resp.copyOfRange(0, resp.size - 2))
    }
    if (chunks.isEmpty()) {
      val batch = transceiveDesfireFull(dep, "903203000200F0")
      var offset = 0
      while (offset + 16 <= batch.size) {
        chunks.add(batch.copyOfRange(offset, offset + 16))
        offset += 16
      }
    }
    for (rec in chunks) {
      if (rec.size < 8) continue
      val typeByte = rec[0].toInt() and 0xFF
      if (typeByte != 1 && typeByte != 3 && typeByte != 4 && typeByte != 6) continue
      val rawAmt =
        ((rec[1].toLong() and 0xFF) shl 16) or
          ((rec[2].toLong() and 0xFF) shl 8) or
          (rec[3].toLong() and 0xFF)
      val signedAmt = if ((rec[1].toInt() and 0x80) != 0) rawAmt - 16_777_216L else rawAmt
      val amount = kotlin.math.abs(signedAmt)
      if (amount <= 0L || amount > 50_000_000L) continue
      val sec =
        ((rec[4].toLong() and 0xFF) shl 24) or
          ((rec[5].toLong() and 0xFF) shl 16) or
          ((rec[6].toLong() and 0xFF) shl 8) or
          (rec[7].toLong() and 0xFF)
      if (sec <= 0L) continue
      parsed.add(
        ParsedHistoryEntry(
          type = if (typeByte == 1) "expense" else "income",
          amountMinor = amount,
          balanceAfterMinor = 0L,
          occurredAtIso = buildIsoJakartaFromEpoch(1995, sec),
          terminalId = if (rec.size >= 16) extractAsciiOrHex(rec, 8, 16) else "",
          rawHex = bytesToHex(rec),
        ),
      )
    }
    return finalizeHistoryItems(parsed, currentBalance)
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
