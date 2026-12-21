// Date helpers. All dates are plain YYYY-MM-DD strings in the host's time zone
// (Settings.timezone, default Asia/Kolkata). Forge functions run in UTC, so never
// use `new Date().toISOString().slice(0, 10)` for "today".

export const DEFAULT_TZ = 'Asia/Kolkata';

export function todayIn(tz: string = DEFAULT_TZ): string {
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function isDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

/** Accepts YYYY-MM-DD, "today", "tomorrow", "yesterday" or empty. */
export function resolveDate(input: unknown, tz: string, fallbackOffset = 0): string {
  const today = todayIn(tz);
  if (isDate(input)) return input;
  const word = typeof input === 'string' ? input.trim().toLowerCase() : '';
  if (word === 'today') return today;
  if (word === 'tomorrow') return addDays(today, 1);
  if (word === 'yesterday') return addDays(today, -1);
  return addDays(today, fallbackOffset);
}

/** "Tue 15 Dec" */
export function prettyDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(dt);
}

/** Nights between two dates. */
export function nights(checkIn: string, checkOut: string): number {
  const a = Date.parse(`${checkIn}T00:00:00Z`);
  const b = Date.parse(`${checkOut}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

/** Minutes since midnight in the host's time zone. */
export function nowMinutesIn(tz: string = DEFAULT_TZ): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const h = Number(parts.find((p) => p.type === 'hour')?.value ?? '0') % 24;
  const m = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  return h * 60 + m;
}

/** Parses "14:00" into minutes since midnight. */
export function parseHHMM(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

/** Formats "14:00" as "2 PM" or "13:30" as "1:30 PM". */
export function formatTime12(hhmm: string): string {
  const [rawH, rawM] = hhmm.split(':').map(Number);
  if (!Number.isFinite(rawH)) return hhmm;
  const period = rawH >= 12 ? 'PM' : 'AM';
  const h12 = rawH % 12 || 12;
  return rawM ? `${h12}:${String(rawM).padStart(2, '0')} ${period}` : `${h12} ${period}`;
}

/** "YYYY-MM-DD HH:mm" for an ISO timestamp in the host's time zone (activity log). */
export function localStamp(iso: string, tz: string = DEFAULT_TZ): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso).slice(0, 16).replace('T', ' ');
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}`;
}
