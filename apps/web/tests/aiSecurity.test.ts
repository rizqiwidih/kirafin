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
    expect(isPrivateOrReservedIp('::1')).toBe(true);
    expect(isPrivateOrReservedIp('1.1.1.1')).toBe(false);

    await expect(assertSafeUpstreamBaseUrl('http://api.openai.com/v1')).rejects.toThrow();
    await expect(assertSafeUpstreamBaseUrl('https://127.0.0.1/v1')).rejects.toThrow();
    await expect(assertSafeUpstreamBaseUrl('https://169.254.169.254/latest')).rejects.toThrow();
    await expect(assertSafeUpstreamBaseUrl('https://openrouter.ai/api/v1/')).resolves.toBe(
      'https://openrouter.ai/api/v1',
    );
  });
});
