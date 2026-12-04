export interface ParsedAuthCallbackParams {
  readonly code: string | null;
  readonly tokenHash: string | null;
  readonly type: string | null;
  readonly accessToken: string | null;
  readonly refreshToken: string | null;
  readonly errorCode: string | null;
  readonly errorDescription: string | null;
}

export function parseAuthCallbackParams(rawUrl: string): ParsedAuthCallbackParams {
  const empty: ParsedAuthCallbackParams = {
    code: null,
    tokenHash: null,
    type: null,
    accessToken: null,
    refreshToken: null,
    errorCode: null,
    errorDescription: null,
  };
  if (!rawUrl || typeof rawUrl !== 'string') {
    return empty;
  }

  const hashIdx = rawUrl.indexOf('#');
  const queryIdx = rawUrl.indexOf('?');
  const queryEnd = hashIdx >= 0 ? hashIdx : rawUrl.length;
  const queryStr = queryIdx >= 0 && queryIdx < queryEnd ? rawUrl.slice(queryIdx + 1, queryEnd) : '';
  const hashStr = hashIdx >= 0 ? rawUrl.slice(hashIdx + 1) : '';

  const queryParams = new URLSearchParams(queryStr);
  const hashParams = new URLSearchParams(hashStr);
  const get = (key: string): string | null => queryParams.get(key) ?? hashParams.get(key);

  return {
    code: get('code'),
    tokenHash: get('token_hash'),
    type: get('type'),
    accessToken: get('access_token'),
    refreshToken: get('refresh_token'),
    errorCode: get('error_code') ?? get('error'),
    errorDescription: get('error_description') ?? get('msg'),
  };
}

// Only the app's own redirect target may carry an auth payload. Accept both
// `kirafin://auth/callback` and `kirafin:///auth/callback` shapes.
export function isConfiguredAuthCallbackUrl(rawUrl: string, scheme = 'kirafin'): boolean {
  const expectedScheme = scheme.replace(/:$/, '').toLowerCase();
  const match = /^([a-z][a-z0-9+.-]*):\/\/([^/?#]*)(\/[^?#]*)?/i.exec(rawUrl.trim());
  if (!match) return false;
  if ((match[1] ?? '').toLowerCase() !== expectedScheme) return false;

  const authority = match[2] ?? '';
  // Reject userinfo and explicit ports; the app redirect never carries them.
  if (authority.includes('@') || authority.includes(':')) return false;

  const host = authority.toLowerCase();
  const path = (match[3] ?? '').replace(/\/+$/, '');
  return (host === 'auth' && path === '/callback') || (host === '' && path === '/auth/callback');
}

export function hasAuthCallbackPayload(parsed: ParsedAuthCallbackParams): boolean {
  return Boolean(
    parsed.code ||
      (parsed.tokenHash && parsed.type) ||
      (parsed.accessToken && parsed.refreshToken) ||
      parsed.errorCode ||
      parsed.errorDescription,
  );
}

export function formatFriendlyAuthError(rawMessage: string, locale: 'id' | 'en'): string {
  const lower = rawMessage.toLowerCase();
  if (lower.includes('provider is not enabled') || lower.includes('unsupported provider')) {
    return locale === 'id'
      ? 'Masuk Google belum diaktifkan di Supabase Dashboard (Authentication -> Providers -> Google). Gunakan masuk Email atau Mode Lokal dulu.'
      : 'Google Sign-In is not enabled in Supabase Dashboard (Authentication -> Providers -> Google). Use Email Sign-In or Local Mode for now.';
  }
  if (lower.includes('email not confirmed')) {
    return locale === 'id'
      ? 'Email belum terverifikasi. Buka tautan konfirmasi di kotak masuk atau masukkan kode OTP 6-digit.'
      : 'Email not confirmed yet. Open the confirmation link in your inbox or enter your 6-digit OTP code.';
  }
  if (lower.includes('invalid login credentials')) {
    return locale === 'id'
      ? 'Email atau kata sandi salah. Periksa kembali lalu coba lagi.'
      : 'Invalid email or password. Please check and try again.';
  }
  if (lower.includes('already registered') || lower.includes('already been registered')) {
    return locale === 'id'
      ? 'Email ini sudah terdaftar. Silakan masuk menggunakan email dan kata sandi Anda.'
      : 'This email is already registered. Please sign in instead.';
  }
  return rawMessage;
}
