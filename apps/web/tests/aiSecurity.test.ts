import { describe, expect, it } from 'vitest';
import { decryptApiKey, encryptApiKey } from '../../../supabase/functions/_shared/crypto';
import {
  assertSafeUpstreamBaseUrl,
  isPrivateOrReservedIp,
} from '../../../supabase/functions/_shared/ssrf';

describe('Supabase Edge security primitives (AES-256-GCM + SSRF)', () => {
  it('encrypts and decrypts workspace AI API keys with unique random IV per write', async () => {
    const secret = 'test-master-encryption-secret-32chars!';
    const first = await encryptApiKey('sk-or-v1-secret-9921', secret);
    const second = await encryptApiKey('sk-or-v1-secret-9921', secret);

    expect(first.api_key_last4).toBe('9921');
    expect(first.encryption_iv).not.toBe(second.encryption_iv);
    expect(first.encrypted_api_key).not.toBe(second.encrypted_api_key);

    const decrypted = await decryptApiKey(first, secret);
    expect(decrypted).toBe('sk-or-v1-secret-9921');
  });

  it('blocks private IPv4/IPv6 ranges, metadata endpoints, and insecure http URLs', async () => {
    expect(isPrivateOrReservedIp('127.0.0.1')).toBe(true);
    expect(isPrivateOrReservedIp('169.254.169.254')).toBe(true);
    expect(isPrivateOrReservedIp('10.0.0.5')).toBe(true);
    expect(isPrivateOrReservedIp('192.168.1.5')).toBe(true);
    expect(isPrivateOrReservedIp('192.0.2.10')).toBe(true);
    expect(isPrivateOrReservedIp('198.18.0.1')).toBe(true);
    expect(isPrivateOrReservedIp('::1')).toBe(true);
    expect(isPrivateOrReservedIp('[::1]')).toBe(true);
    expect(isPrivateOrReservedIp('::ffff:127.0.0.1')).toBe(true);
    expect(isPrivateOrReservedIp('[::ffff:10.0.0.1]')).toBe(true);
    expect(isPrivateOrReservedIp('2001:db8::1')).toBe(true);
    expect(isPrivateOrReservedIp('1.1.1.1')).toBe(false);
    expect(isPrivateOrReservedIp('[2606:4700:4700::1111]')).toBe(false);

    await expect(assertSafeUpstreamBaseUrl('http://api.openai.com/v1')).rejects.toThrow();
    await expect(assertSafeUpstreamBaseUrl('https://127.0.0.1/v1')).rejects.toThrow();
    await expect(assertSafeUpstreamBaseUrl('https://169.254.169.254/latest')).rejects.toThrow();
    await expect(assertSafeUpstreamBaseUrl('https://openrouter.ai/api/v1/')).resolves.toBe(
      'https://openrouter.ai/api/v1',
    );
  });

  it('fails closed when DNS resolution errors or returns a private address', async () => {
    const globals = globalThis as unknown as {
      Deno?:
        | {
            env: { get: (key: string) => string | undefined };
            resolveDns: (hostname: string, recordType: 'A' | 'AAAA') => Promise<string[]>;
          }
        | undefined;
    };
    const previousDeno = globals.Deno;

    try {
      globals.Deno = {
        env: { get: () => undefined },
        resolveDns: () => Promise.reject(new Error('dns down')),
      };
      await expect(assertSafeUpstreamBaseUrl('https://example.com/v1')).rejects.toThrow(
        /fail-closed/,
      );

      globals.Deno = {
        env: { get: () => undefined },
        resolveDns: (_hostname, recordType) =>
          Promise.resolve(recordType === 'A' ? ['10.0.0.5'] : []),
      };
      await expect(assertSafeUpstreamBaseUrl('https://example.com/v1')).rejects.toThrow(
        /private or reserved/,
      );

      globals.Deno = {
        env: { get: () => undefined },
        resolveDns: (_hostname, recordType) =>
          Promise.resolve(recordType === 'A' ? ['1.1.1.1'] : []),
      };
      await expect(assertSafeUpstreamBaseUrl('https://example.com/v1/')).resolves.toBe(
        'https://example.com/v1',
      );
    } finally {
      if (previousDeno === undefined) {
        delete globals.Deno;
      } else {
        globals.Deno = previousDeno;
      }
    }
  });
});
