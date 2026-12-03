export function sanitizeNextPath(raw: string | null): string {
  if (!raw?.startsWith('/') || raw.startsWith('//')) {
    return '/';
  }
  return raw;
}
