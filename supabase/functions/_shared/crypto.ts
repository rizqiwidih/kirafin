const AES_ALGO = 'AES-GCM';
const IV_BYTE_LENGTH = 12;
const TAG_BYTE_LENGTH = 16;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  return btoa(binary);
}

function base64ToBytes(encoded: string): Uint8Array<ArrayBuffer> {
  const binary = atob(encoded);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function importAesKey(secret: string): Promise<CryptoKey> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  return crypto.subtle.importKey('raw', digest, { name: AES_ALGO }, false, ['encrypt', 'decrypt']);
}

export interface EncryptedApiKeyRecord {
  readonly encrypted_api_key: string;
  readonly encryption_iv: string;
  readonly encryption_tag: string;
  readonly api_key_last4: string;
}

export async function encryptApiKey(
  plaintextApiKey: string,
  masterSecret: string,
): Promise<EncryptedApiKeyRecord> {
  const trimmed = plaintextApiKey.trim();
  if (!trimmed) {
    throw new Error('API key cannot be empty.');
  }

  const key = await importAesKey(masterSecret);
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTE_LENGTH));
  const encoded = new TextEncoder().encode(trimmed);

  const encryptedBuffer = await crypto.subtle.encrypt(
    { name: AES_ALGO, iv, tagLength: TAG_BYTE_LENGTH * 8 },
    key,
    encoded,
  );

  const combined = new Uint8Array(encryptedBuffer);
  const splitIndex = Math.max(0, combined.length - TAG_BYTE_LENGTH);
  const ciphertext = combined.slice(0, splitIndex);
  const tag = combined.slice(splitIndex);

  return {
    encrypted_api_key: bytesToBase64(ciphertext),
    encryption_iv: bytesToBase64(iv),
    encryption_tag: bytesToBase64(tag),
    api_key_last4: trimmed.slice(-4),
  };
}

export async function decryptApiKey(
  record: {
    readonly encrypted_api_key: string;
    readonly encryption_iv: string;
    readonly encryption_tag: string;
  },
  masterSecret: string,
): Promise<string> {
  const key = await importAesKey(masterSecret);
  const iv = base64ToBytes(record.encryption_iv);
  const ciphertext = base64ToBytes(record.encrypted_api_key);
  const tag = base64ToBytes(record.encryption_tag);

  const combined = new Uint8Array(ciphertext.length + tag.length);
  combined.set(ciphertext, 0);
  combined.set(tag, ciphertext.length);

  const decryptedBuffer = await crypto.subtle.decrypt(
    { name: AES_ALGO, iv, tagLength: TAG_BYTE_LENGTH * 8 },
    key,
    combined,
  );
  return new TextDecoder().decode(decryptedBuffer);
}
