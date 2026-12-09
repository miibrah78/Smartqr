'use client';

import { useRouter } from 'next/navigation';
import { ReactNode, createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { PageLoader } from '@/components/ui';
import { api } from '@/lib/api';
import { clearToken, getToken } from '@/lib/auth';
import { createSocket } from '@/lib/socket';
import type { Profile, QueueState } from '@/lib/types';

interface Toast {
  id: number;
  kind: 'success' | 'error';
  text: string;
}

interface Ctx {
  profile: Profile;
  setProfile: (p: Profile) => void;
  queue: QueueState | null;
  refreshQueue: () => Promise<void>;
  /** POST to a /queue endpoint and apply the fresh state from the response. Shows a toast on error. */
  perform: (path: string, body?: unknown, method?: 'POST' | 'PUT', successText?: string) => Promise<boolean>;
  busy: boolean;
  socketConnected: boolean;
  notify: (kind: Toast['kind'], text: string) => void;
  logout: () => void;
}

const DashboardContext = createContext<Ctx | null>(null);

export function useDashboard(): Ctx {
  const ctx = useContext(DashboardContext);
  if (!ctx) throw new Error('useDashboard must be used inside DashboardProvider');
  return ctx;
}

export function DashboardProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [queue, setQueue] = useState<QueueState | null>(null);
  const [fatal, setFatal] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [socketConnected, setSocketConnected] = useState(true);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const notify = useCallback((kind: Toast['kind'], text: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, kind, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);

  const refreshQueue = useCallback(async () => {
    try {
      setQueue(await api<QueueState>('/queue'));
    } catch (err) {
      // 401 is handled globally (redirect to login); other errors are shown but keep the last good data.
      notify('error', (err as Error).message);
    }
  }, [notify]);

  const logout = useCallback(() => {
    api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    clearToken();
    router.replace('/login');
  }, [router]);

  // Initial load
  useEffect(() => {
    if (!getToken()) {
      router.replace('/login');
      return;
    }
    (async () => {
      try {
        const [p, q] = await Promise.all([api<Profile>('/auth/me'), api<QueueState>('/queue')]);
        setProfile(p);
        setQueue(q);
      } catch (err) {
        setFatal((err as Error).message);
      }
    })();
  }, [router]);

  // Live updates: the server tells us "something changed", we refetch the private data over REST.
  useEffect(() => {
    const token = getToken();
    if (!token || !profile) return;
    const socket = createSocket(token);
    socket.on('connect', () => {
      setSocketConnected(true);
      refreshQueue(); // re-sync after every (re)connect
    });
    socket.on('disconnect', () => setSocketConnected(false));
    socket.on('connect_error', () => setSocketConnected(false));
    socket.on('queue:changed', refreshQueue);
    const poll = setInterval(refreshQueue, 45000); // safety net if sockets are blocked
    return () => {
      clearInterval(poll);
      socket.disconnect();
    };
  }, [profile, refreshQueue]);

  const perform: Ctx['perform'] = useCallback(
    async (path, body, method = 'POST', successText) => {
      if (busyRef.current) return false; // blocks accidental double clicks
      busyRef.current = true;
      setBusy(true);
      try {
        const res = await api<{ state?: QueueState }>(`/queue${path}`, { method, body });
        if (res.state) setQueue(res.state);
        if (successText) notify('success', successText);
        return true;
      } catch (err) {
        notify('error', (err as Error).message);
        refreshQueue();
        return false;
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [notify, refreshQueue]
  );

  if (fatal)
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-red-700">{fatal}</p>
        <button className="font-semibold text-primary underline" onClick={() => window.location.reload()}>
          Try again
        </button>
      </div>
    );
  if (!profile) return <PageLoader text="Opening your dashboard..." />;

  return (
    <DashboardContext.Provider value={{ profile, setProfile, queue, refreshQueue, perform, busy, socketConnected, notify, logout }}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2 px-4">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto max-w-md rounded-xl px-4 py-2.5 text-sm font-medium text-white shadow-lg ${
              t.kind === 'error' ? 'bg-red-600' : 'bg-secondary'
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>
    </DashboardContext.Provider>
  );
}
