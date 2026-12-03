export interface MutableCryptoShape {
  getRandomValues?: <T extends ArrayBufferView>(array: T) => T;
  randomUUID?: () => string;
}

export interface CryptoPolyfillProvider {
  readonly getRandomValues: <T extends ArrayBufferView>(array: T) => T;
  readonly randomUUID: () => string;
}

export function installCryptoPolyfillOn(
  target: { crypto?: MutableCryptoShape },
  provider: CryptoPolyfillProvider,
): void {
  // Hermes on Android omits Web Crypto globals unless attached before ledger UUID or auth calls.
  if (!target.crypto) {
    target.crypto = {};
  }
  if (typeof target.crypto.getRandomValues !== 'function') {
    target.crypto.getRandomValues = <T extends ArrayBufferView>(array: T) =>
      provider.getRandomValues(array);
  }
  if (typeof target.crypto.randomUUID !== 'function') {
    target.crypto.randomUUID = () => provider.randomUUID();
  }
}
