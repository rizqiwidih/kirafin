import * as ExpoCrypto from 'expo-crypto';
import { installCryptoPolyfillOn } from './cryptoHelper';

installCryptoPolyfillOn(
  globalThis as unknown as {
    crypto?: Partial<{
      getRandomValues: <T extends ArrayBufferView>(array: T) => T;
      randomUUID: () => string;
    }>;
  },
  {
    getRandomValues: <T extends ArrayBufferView>(array: T) =>
      ExpoCrypto.getRandomValues(
        array as unknown as Parameters<typeof ExpoCrypto.getRandomValues>[0],
      ) as unknown as T,
    randomUUID: () => ExpoCrypto.randomUUID(),
  },
);
