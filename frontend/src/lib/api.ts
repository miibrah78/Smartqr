import { clearToken, getToken } from './auth';

const BASE = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/+$/, '');

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

interface Options {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  /** Send the doctor's JWT. Default true. Public (patient) calls pass false. */
  auth?: boolean;
  signal?: AbortSignal;
}

async function request(path: string, opts: Options): Promise<Response> {
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts.auth !== false) {
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${BASE}/api${path}`, {
      method: opts.method || 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: opts.signal,
      cache: 'no-store',
    });
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    throw new ApiError('Cannot reach the server. Check your internet connection and try again.', 0, 'NETWORK');
  }

  if (!res.ok) {
    let message = 'Something went wrong. Please try again.';
    let code: string | undefined;
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
      code = data?.code;
    } catch {
      /* non-JSON error body */
    }
    // An expired / invalid doctor session: forget it and go to login.
    if (res.status === 401 && opts.auth !== false && typeof window !== 'undefined') {
      clearToken();
      if (!window.location.pathname.startsWith('/login')) window.location.href = '/login';
    }
    throw new ApiError(message, res.status, code);
  }
  return res;
}

export async function api<T>(path: string, opts: Options = {}): Promise<T> {
  const res = await request(path, opts);
  return (await res.json()) as T;
}

/** Downloads a binary response (Excel export) through an authenticated fetch. */
export async function downloadFile(path: string, fallbackName: string): Promise<void> {
  const res = await request(path, {});
  const blob = await res.blob();
  const cd = res.headers.get('Content-Disposition') || '';
  const match = /filename="?([^";]+)"?/.exec(cd);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = match?.[1] || fallbackName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
