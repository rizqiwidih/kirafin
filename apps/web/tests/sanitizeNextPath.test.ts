import { describe, expect, it } from 'vitest';
import { sanitizeNextPath } from '../src/lib/sanitizeNextPath';

describe('@kirafin/web sanitizeNextPath', () => {
  it('keeps same-origin paths and rejects host-escape variants', () => {
    expect(sanitizeNextPath('/settings/ai')).toBe('/settings/ai');
    expect(sanitizeNextPath('/reports?tab=health')).toBe('/reports?tab=health');

    expect(sanitizeNextPath(null)).toBe('/');
    expect(sanitizeNextPath('')).toBe('/');
    expect(sanitizeNextPath('https://evil.example')).toBe('/');
    expect(sanitizeNextPath('//evil.example')).toBe('/');
    expect(sanitizeNextPath('/\\evil.example')).toBe('/');
    expect(sanitizeNextPath('/%5Cevil.example')).toBe('/');
    expect(sanitizeNextPath('/%2F%2Fevil.example')).toBe('/');
    expect(sanitizeNextPath('/%252F%252Fevil.example')).toBe('/');
    expect(sanitizeNextPath('/%0d%0aLocation:%20https://evil.example')).toBe('/');
    expect(sanitizeNextPath('/bad%escape')).toBe('/');
  });
});
