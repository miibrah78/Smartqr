// Only the doctor's session token is kept in the browser. ALL application data lives in MongoDB.
const KEY = 'smartq_token';

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string): void {
  try {
    window.localStorage.setItem(KEY, token);
  } catch {
    /* storage blocked (private mode) */
  }
}

export function clearToken(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/* Per-device convenience for patients: remember the tracking link of today's token
   so scanning the QR again can offer "View my token". Not a data store. */
const trackKey = (slug: string) => `smartq_track_${slug}`;

export function rememberTracking(slug: string, token: string): void {
  try {
    window.localStorage.setItem(trackKey(slug), token);
  } catch {
    /* ignore */
  }
}

export function recallTracking(slug: string): string | null {
  try {
    return window.localStorage.getItem(trackKey(slug));
  } catch {
    return null;
  }
}

export function forgetTracking(slug: string): void {
  try {
    window.localStorage.removeItem(trackKey(slug));
  } catch {
    /* ignore */
  }
}
