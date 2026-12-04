import { describe, expect, it } from 'vitest';
import { canMergeCategories } from '../src/planning/categoryMerge';

describe('category merge', () => {
  it('rejects merging a category into itself', () => {
    expect(canMergeCategories('a', 'a')).toBe(false);
    expect(canMergeCategories('a', 'b')).toBe(true);
  });
});
