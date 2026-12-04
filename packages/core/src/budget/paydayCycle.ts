import { DEFAULT_TIMEZONE } from '../types/domain';

export type PaydayWeekendShift = 'none' | 'previous_friday' | 'next_monday';

export interface LocalDateParts {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly isoDate: string;
}

export interface PaydayCycleBounds {
  readonly cycleKey: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly totalDays: number;
  readonly daysElapsed: number;
  readonly daysRemaining: number;
}

function formatDateYmd(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function daysInMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

function parseYmdToUtcMidnight(isoDate: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) {
    throw new Error(`Invalid YYYY-MM-DD date: "${isoDate}"`);
  }
  const year = Number.parseInt(match[1] ?? '0', 10);
  const month = Number.parseInt(match[2] ?? '0', 10);
  const day = Number.parseInt(match[3] ?? '0', 10);
  return new Date(Date.UTC(year, month - 1, day));
}

function shiftUtcDays(date: Date, deltaDays: number): Date {
  return new Date(date.getTime() + deltaDays * 86_400_000);
}

function dateToYmd(date: Date): string {
  return formatDateYmd(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

const localDateFormatters = new Map<string, Intl.DateTimeFormat>();

function localDateFormatter(timeZone: string): Intl.DateTimeFormat {
  const cached = localDateFormatters.get(timeZone);
  if (cached) return cached;
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  localDateFormatters.set(timeZone, formatter);
  return formatter;
}

// Converts an ISO-8601 UTC timestamp to the workspace's local YYYY-MM-DD calendar date.
export function getLocalDateParts(
  isoUtc: string,
  timeZone: string = DEFAULT_TIMEZONE,
): LocalDateParts {
  const parsed = new Date(isoUtc);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid ISO timestamp: "${isoUtc}"`);
  }

  const formatted = localDateFormatter(timeZone).format(parsed);
  const [yStr, mStr, dStr] = formatted.split('-');
  const year = Number.parseInt(yStr ?? '0', 10);
  const month = Number.parseInt(mStr ?? '0', 10);
  const day = Number.parseInt(dStr ?? '0', 10);

  return {
    year,
    month,
    day,
    isoDate: formatDateYmd(year, month, day),
  };
}

export function resolvePaydayDateForMonth(
  year: number,
  month1Based: number,
  paydayDay: number,
  weekendShift: PaydayWeekendShift = 'none',
): string {
  if (!Number.isSafeInteger(paydayDay) || paydayDay < 1 || paydayDay > 31) {
    throw new RangeError(`paydayDay must be between 1 and 31, received ${paydayDay}`);
  }
  const clampedDay = Math.min(paydayDay, daysInMonth(year, month1Based));
  const baseDate = new Date(Date.UTC(year, month1Based - 1, clampedDay));
  const weekday = baseDate.getUTCDay();

  if (weekendShift === 'previous_friday') {
    if (weekday === 6) return dateToYmd(shiftUtcDays(baseDate, -1));
    if (weekday === 0) return dateToYmd(shiftUtcDays(baseDate, -2));
  } else if (weekendShift === 'next_monday') {
    if (weekday === 6) return dateToYmd(shiftUtcDays(baseDate, 2));
    if (weekday === 0) return dateToYmd(shiftUtcDays(baseDate, 1));
  }

  return dateToYmd(baseDate);
}

function addCalendarMonths(
  year: number,
  month1Based: number,
  delta: number,
): { year: number; month: number } {
  const idx = year * 12 + (month1Based - 1) + delta;
  return {
    year: Math.floor(idx / 12),
    month: (idx % 12) + 1,
  };
}

export function getPaydayCycleBounds(params: {
  referenceIsoUtc: string;
  paydayDay: number;
  weekendShift?: PaydayWeekendShift;
  timeZone?: string;
}): PaydayCycleBounds {
  const weekendShift = params.weekendShift ?? 'none';
  const timeZone = params.timeZone ?? DEFAULT_TIMEZONE;
  const local = getLocalDateParts(params.referenceIsoUtc, timeZone);

  const prevMonth = addCalendarMonths(local.year, local.month, -1);
  const nextMonth = addCalendarMonths(local.year, local.month, 1);

  const candidates = [
    {
      ...prevMonth,
      start: resolvePaydayDateForMonth(
        prevMonth.year,
        prevMonth.month,
        params.paydayDay,
        weekendShift,
      ),
    },
    {
      year: local.year,
      month: local.month,
      start: resolvePaydayDateForMonth(local.year, local.month, params.paydayDay, weekendShift),
    },
    {
      ...nextMonth,
      start: resolvePaydayDateForMonth(
        nextMonth.year,
        nextMonth.month,
        params.paydayDay,
        weekendShift,
      ),
    },
  ];

  // Pick the latest payday start <= local.isoDate so weekend shifts crossing month boundaries resolve cleanly.
  let activeIndex = 0;
  for (let i = 0; i < candidates.length - 1; i += 1) {
    const candidate = candidates[i];
    if (candidate && candidate.start <= local.isoDate) {
      activeIndex = i;
    }
  }

  const activeStartObj = candidates[activeIndex] ?? candidates[0];
  const followingStartObj = candidates[activeIndex + 1] ?? candidates[2];
  if (!activeStartObj || !followingStartObj) {
    throw new Error('Failed to resolve payday cycle boundaries');
  }

  const startDate = activeStartObj.start;
  const endUtc = shiftUtcDays(parseYmdToUtcMidnight(followingStartObj.start), -1);
  const endDate = dateToYmd(endUtc);

  const startMs = parseYmdToUtcMidnight(startDate).getTime();
  const endMs = endUtc.getTime();
  const currentMs = parseYmdToUtcMidnight(local.isoDate).getTime();

  const totalDays = Math.round((endMs - startMs) / 86_400_000) + 1;
  const daysElapsed = Math.max(1, Math.round((currentMs - startMs) / 86_400_000) + 1);
  const daysRemaining = Math.max(0, Math.round((endMs - currentMs) / 86_400_000) + 1);

  const cycleKey = `${String(activeStartObj.year).padStart(4, '0')}-${String(activeStartObj.month).padStart(2, '0')}`;

  return {
    cycleKey,
    startDate,
    endDate,
    totalDays,
    daysElapsed,
    daysRemaining,
  };
}
