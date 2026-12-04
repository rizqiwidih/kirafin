package app.kirafin.crypto

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec

class KirafinCryptoModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("KirafinCrypto")

    AsyncFunction("derivePbkdf2Sha256Hex") {
      password: String,
      saltHex: String,
      iterations: Int,
      keyLengthBytes: Int ->
      require(iterations >= 1) { "Iterations must be >= 1" }
      require(keyLengthBytes in 1..128) { "Key length out of range" }
      val saltBytes = hexToBytes(saltHex)
      val spec = PBEKeySpec(password.toCharArray(), saltBytes, iterations, keyLengthBytes * 8)
      return@AsyncFunction try {
        val factory = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
        val derived = factory.generateSecret(spec).encoded
        derived.joinToString("") { "%02x".format(it) }
      } finally {
        spec.clearPassword()
      }
    }
  }

  private fun hexToBytes(hex: String): ByteArray {
    val clean = hex.trim()
    require(clean.length % 2 == 0) { "Invalid hex length" }
    return ByteArray(clean.length / 2) { i ->
      clean.substring(i * 2, i * 2 + 2).toInt(16).toByte()
    }
  }
}
