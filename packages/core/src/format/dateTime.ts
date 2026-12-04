import type { Locale } from '../types/domain';

const MONTHS_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

const MONTHS_EN = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatTimeLabel(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '00:00';
  return `${pad2(parsed.getHours())}:${pad2(parsed.getMinutes())}`;
}

export function formatDateTimeLabel(
  iso: string,
  locale: Locale,
  options?: { readonly includeYear?: boolean },
): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  const day = pad2(parsed.getDate());
  const months = locale === 'id' ? MONTHS_ID : MONTHS_EN;
  const month = months[parsed.getMonth()] ?? 'Jan';
  const time = `${pad2(parsed.getHours())}:${pad2(parsed.getMinutes())}`;
  if (options?.includeYear === false) {
    return `${day} ${month} · ${time}`;
  }
  return `${day} ${month} ${parsed.getFullYear()} · ${time}`;
}

export function formatDateHeaderLabel(
  dayKey: string,
  locale: Locale,
  nowDate: Date = new Date(),
): string {
  const parts = dayKey.split('-');
  if (parts.length !== 3) return dayKey;
  const year = Number.parseInt(parts[0] ?? '', 10);
  const monthIdx = Number.parseInt(parts[1] ?? '', 10) - 1;
  const day = Number.parseInt(parts[2] ?? '', 10);
  if (Number.isNaN(year) || Number.isNaN(monthIdx) || Number.isNaN(day)) return dayKey;

  const todayKey = `${nowDate.getFullYear()}-${pad2(nowDate.getMonth() + 1)}-${pad2(nowDate.getDate())}`;
  if (dayKey === todayKey) {
    return locale === 'id' ? `Hari ini · ${dayKey}` : `Today · ${dayKey}`;
  }
  const yest = new Date(nowDate.getTime() - 86_400_000);
  const yestKey = `${yest.getFullYear()}-${pad2(yest.getMonth() + 1)}-${pad2(yest.getDate())}`;
  if (dayKey === yestKey) {
    return locale === 'id' ? `Kemarin · ${dayKey}` : `Yesterday · ${dayKey}`;
  }
  const months = locale === 'id' ? MONTHS_ID : MONTHS_EN;
  return `${pad2(day)} ${months[monthIdx] ?? ''} ${year}`;
}
