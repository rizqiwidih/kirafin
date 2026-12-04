import { describe, expect, it } from 'vitest';
import { avatarFrom } from '../src/profile/avatar';

describe('local avatar', () => {
  it('is deterministic per seed', () => {
    expect(avatarFrom('kirafin', 'animal', '#D4FF00')).toEqual(
      avatarFrom('kirafin', 'animal', '#D4FF00'),
    );
    expect(avatarFrom('a', 'food', '#D4FF00').emoji).not.toBe(
      avatarFrom('b', 'food', '#D4FF00').emoji,
    );
  });
});
