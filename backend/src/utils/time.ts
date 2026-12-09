// Pure date helpers (no dependencies). All timestamps are stored in UTC;
// "sessionDate" strings (YYYY-MM-DD) are calendar dates in the clinic's timezone.

export const DEFAULT_TZ = 'Asia/Kolkata';

/** YYYY-MM-DD of an instant as seen in the given timezone. */
export function ymdInTz(d: Date, tz: string = DEFAULT_TZ): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

export function isValidYmd(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function addDaysYmd(ymd: string, n: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Every date from `from` to `to`, inclusive. */
export function daysBetweenInclusive(from: string, to: string): string[] {
  const out: string[] = [];
  let cur = from;
  let guard = 0;
  while (cur <= to && guard < 800) {
    out.push(cur);
    cur = addDaysYmd(cur, 1);
    guard++;
  }
  return out;
}

export const MAX_RANGE_DAYS = 366;

/**
 * Turns a preset (or custom from/to) into an inclusive date range.
 * Returns null when the input is invalid.
 */
export function resolveRange(
  range: string,
  today: string,
  from?: string,
  to?: string
): { from: string; to: string } | null {
  switch (range) {
    case 'today':
      return { from: today, to: today };
    case 'yesterday': {
      const y = addDaysYmd(today, -1);
      return { from: y, to: y };
    }
    case 'last7':
      return { from: addDaysYmd(today, -6), to: today };
    case 'last30':
      return { from: addDaysYmd(today, -29), to: today };
    case 'month':
      return { from: today.slice(0, 8) + '01', to: today };
    case 'custom': {
      if (!from || !to || !isValidYmd(from) || !isValidYmd(to) || from > to) return null;
      if (daysBetweenInclusive(from, to).length > MAX_RANGE_DAYS) return null;
      return { from, to };
    }
    default:
      return null;
  }
}

export function fmtDate(d: Date, tz: string = DEFAULT_TZ): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function fmtTime(d: Date, tz: string = DEFAULT_TZ): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(d);
}

/** "mm:ss" style duration, e.g. 5m 20s */
export function fmtDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '';
  const totalSec = Math.round(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}
