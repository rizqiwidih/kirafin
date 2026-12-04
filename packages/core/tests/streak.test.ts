import { describe, expect, it } from 'vitest';
import { streakFromDays } from '../src/analytics/streak';

describe('streakFromDays', () => {
  it('counts the trailing run and the longest run', () => {
    const result = streakFromDays(
      ['2026-12-01', '2026-12-02', '2026-12-04', '2026-12-05'],
      '2026-12-05',
    );
    expect(result.current).toBe(2);
    expect(result.longest).toBe(2);
    expect(result.last).toBe('2026-12-05');
  });

  it('keeps a streak alive when the last log was yesterday', () => {
    expect(streakFromDays(['2026-12-03', '2026-12-04'], '2026-12-05').current).toBe(2);
  });

  it('resets the current run after a gap', () => {
    expect(streakFromDays(['2026-12-01'], '2026-12-05').current).toBe(0);
    expect(streakFromDays([], '2026-12-05')).toEqual({ current: 0, longest: 0, last: null });
  });
});
