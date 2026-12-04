const SAFE_PATH = /^\/(?!\/)[^\s\\]*$/;

// Decode up to twice so `%255c` cannot smuggle a backslash past a single pass.
function decodeForCheck(raw: string): string | null {
  let value = raw;
  for (let pass = 0; pass < 2; pass += 1) {
    let next: string;
    try {
      next = decodeURIComponent(value);
    } catch {
      return null;
    }
    if (next === value) break;
    value = next;
  }
  return value;
}

export function sanitizeNextPath(raw: string | null): string {
  if (!raw) return '/';
  const decoded = decodeForCheck(raw);
  if (decoded === null) return '/';
  // Reject protocol-relative, backslash (browser-normalized to slash), and
  // control-character paths that could escape to another host.
  if (!SAFE_PATH.test(decoded)) return '/';
  for (let i = 0; i < decoded.length; i += 1) {
    const code = decoded.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return '/';
  }
  if (decoded.includes('://') || decoded.includes('\\')) return '/';
  return raw;
}
