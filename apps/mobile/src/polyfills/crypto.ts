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
    getRandomValues: (array) =>
      ExpoCrypto.getRandomValues(
        array as Parameters<typeof ExpoCrypto.getRandomValues>[0],
      ) as unknown as typeof array,
    randomUUID: () => ExpoCrypto.randomUUID(),
  },
);
