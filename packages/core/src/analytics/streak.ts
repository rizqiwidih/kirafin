export interface StreakResult {
  readonly current: number;
  readonly longest: number;
  readonly last: string | null;
}

function nextDay(day: string): string {
  const next = new Date(`${day}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

function previousDay(day: string): string {
  const previous = new Date(`${day}T00:00:00Z`);
  previous.setUTCDate(previous.getUTCDate() - 1);
  return previous.toISOString().slice(0, 10);
}

export function streakFromDays(days: readonly string[], today: string): StreakResult {
  const sorted = [...new Set(days)].sort();
  if (sorted.length === 0) {
    return { current: 0, longest: 0, last: null };
  }

  let longest = 1;
  let run = 1;
  for (let index = 1; index < sorted.length; index += 1) {
    const previous = sorted[index - 1];
    const day = sorted[index];
    run = previous && day && nextDay(previous) === day ? run + 1 : 1;
    longest = Math.max(longest, run);
  }

  const last = sorted[sorted.length - 1] ?? null;
  const current = last === today || last === previousDay(today) ? run : 0;
  return { current, longest, last };
}
