import clsx, { ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { BookingStatus, QueueStatus, TrackingStatus } from './types';

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

export function fmtTime(iso: string | null | undefined, tz = 'Asia/Kolkata'): string {
  if (!iso) return '-';
  return new Intl.DateTimeFormat('en-IN', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: true }).format(new Date(iso));
}

export function fmtDate(iso: string | null | undefined, tz = 'Asia/Kolkata'): string {
  if (!iso) return '-';
  return new Intl.DateTimeFormat('en-IN', { timeZone: tz, day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(iso));
}

/** "2026-12-07" (clinic-local calendar date) -> "07 Dec 2026" */
export function fmtYmd(ymd: string): string {
  return fmtDate(`${ymd}T12:00:00Z`, 'UTC');
}

export function shortYmd(ymd: string): string {
  return new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', day: '2-digit', month: 'short' }).format(new Date(`${ymd}T12:00:00Z`));
}

/** "09:30" -> "9:30 AM" */
export function fmtClock(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(Date.UTC(2000, 0, 1, h, m));
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', hour: 'numeric', minute: '2-digit', hour12: true }).format(d);
}

export function fmtDuration(startIso: string | null, endIso: string | null): string {
  if (!startIso || !endIso) return '-';
  const sec = Math.max(0, Math.round((new Date(endIso).getTime() - new Date(startIso).getTime()) / 1000));
  return `${Math.floor(sec / 60)}m ${String(sec % 60).padStart(2, '0')}s`;
}

export const QUEUE_STATUS_LABEL: Record<QueueStatus, string> = {
  not_started: 'Not started',
  active: 'Running',
  paused: 'Paused',
  closed: 'Closed',
};

export const BOOKING_STATUS_LABEL: Record<BookingStatus, string> = {
  waiting: 'Waiting',
  serving: 'In consultation',
  completed: 'Completed',
  skipped: 'Skipped',
  cancelled: 'Cancelled',
};

export const BOOKING_STATUS_CLASS: Record<BookingStatus, string> = {
  waiting: 'bg-amber-50 text-amber-700 ring-amber-200',
  serving: 'bg-primary-soft text-primary ring-blue-200',
  completed: 'bg-success-soft text-success ring-green-200',
  skipped: 'bg-orange-50 text-orange-700 ring-orange-200',
  cancelled: 'bg-slate-100 text-slate-600 ring-slate-200',
};

export const QUEUE_STATUS_CLASS: Record<QueueStatus, string> = {
  not_started: 'bg-slate-100 text-slate-600 ring-slate-200',
  active: 'bg-success-soft text-success ring-green-200',
  paused: 'bg-amber-50 text-amber-700 ring-amber-200',
  closed: 'bg-red-50 text-red-700 ring-red-200',
};

export const TRACKING_LABEL: Record<TrackingStatus, string> = {
  waiting: 'Waiting',
  almost_your_turn: 'Almost your turn',
  your_turn: "It's your turn",
  completed: 'Completed',
  skipped: 'Skipped',
  cancelled: 'Cancelled',
};
