interface NativeKirafinCryptoModule {
  derivePbkdf2Sha256Hex: (
    password: string,
    saltHex: string,
    iterations: number,
    keyLengthBytes: number,
  ) => Promise<string>;
}

function getNativeCryptoBridge(): NativeKirafinCryptoModule | null {
  const globalObj = globalThis as {
    expo?: { modules?: Record<string, NativeKirafinCryptoModule | undefined> };
  };
  return globalObj.expo?.modules?.KirafinCrypto ?? null;
}

export async function nativeDerivePbkdf2Sha256Hex(
  password: string,
  saltHex: string,
  iterations: number,
  keyLengthBytes: number,
): Promise<string | null> {
  const bridge = getNativeCryptoBridge();
  if (!bridge) return null;
  try {
    return await bridge.derivePbkdf2Sha256Hex(password, saltHex, iterations, keyLengthBytes);
  } catch {
    return null;
  }
}
