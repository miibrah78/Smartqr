// Pure waiting-time logic (no dependencies) so it can be unit tested.

export const DEFAULT_CONSULT_MINUTES = 5;
export const ROLLING_WINDOW = 10;

/**
 * Rolling average of recent consultation durations (minutes).
 * Ignores obviously wrong values (< 30 seconds or > 60 minutes, e.g. doctor forgot to press Complete).
 * Falls back to a default when there is no usable data yet.
 */
export function rollingAverage(durationsMin: number[], fallback: number = DEFAULT_CONSULT_MINUTES): number {
  const valid = durationsMin.filter((m) => Number.isFinite(m) && m >= 0.5 && m <= 60);
  if (valid.length === 0) return fallback;
  return valid.reduce((a, b) => a + b, 0) / valid.length;
}

export interface EstimateInput {
  /** Waiting patients with a lower token than this patient (the one being served is NOT counted). */
  patientsAhead: number;
  avgMinutes: number;
  /** When the patient currently inside started; null when nobody is being served. */
  servingStartedAt?: Date | null;
  isPaused?: boolean;
  now?: Date;
}

export interface Estimate {
  minutes: number;
  label: string;
  paused: boolean;
}

export function formatWait(minutes: number): string {
  if (minutes <= 0) return 'Any moment now';
  if (minutes < 60) return `Approximately ${minutes} minute${minutes === 1 ? '' : 's'}`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `Approximately ${h} hr` : `Approximately ${h} hr ${m} min`;
}

export function estimateWait(input: EstimateInput): Estimate {
  const now = input.now ?? new Date();
  const paused = !!input.isPaused;
  let remainingCurrent = 0;

  if (input.servingStartedAt) {
    const elapsedMin = (now.getTime() - input.servingStartedAt.getTime()) / 60000;
    // Current consultation: expected remaining time, never less than 1 minute while someone is inside.
    remainingCurrent = Math.max(input.avgMinutes - elapsedMin, 1);
  }

  const raw = remainingCurrent + Math.max(0, input.patientsAhead) * input.avgMinutes;
  const minutes = Math.round(raw);
  const base = formatWait(minutes);
  const label = paused ? `${base} after the doctor resumes` : base;
  return { minutes, label, paused };
}
