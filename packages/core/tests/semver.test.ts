import { describe, expect, it } from 'vitest';
import { compareSemver, isUpdateAvailable, parseSemver } from '../src';

describe('semantic version update comparator', () => {
  it('parses versions with or without v prefix', () => {
    expect(parseSemver('v1.2.3')).toEqual({
      major: 1,
      minor: 2,
      patch: 3,
      prerelease: null,
    });
    expect(parseSemver('1.0.0-rc.1')).toEqual({
      major: 1,
      minor: 0,
      patch: 0,
      prerelease: 'rc.1',
    });
    expect(parseSemver('latest-debug')).toBeNull();
  });

  it('compares release tags accurately including prerelease vs stable', () => {
    expect(compareSemver('1.0.0', 'v1.0.1')).toBe(-1);
    expect(compareSemver('1.0.0-rc.1', 'v1.0.0')).toBe(-1);
    expect(compareSemver('1.2.0', 'v1.2.0')).toBe(0);
    expect(compareSemver('2.0.0', 'v1.9.9')).toBe(1);
  });

  it('guards invalid, empty, or same-version update checks safely', () => {
    expect(isUpdateAvailable('1.0.0', 'v1.0.1')).toBe(true);
    expect(isUpdateAvailable('1.0.0', 'v1.0.0')).toBe(false);
    expect(isUpdateAvailable('1.1.0', 'v1.0.5')).toBe(false);
    expect(isUpdateAvailable(null, 'v1.0.1')).toBe(false);
    expect(isUpdateAvailable('1.0.0', 'latest-debug')).toBe(false);
  });
});
