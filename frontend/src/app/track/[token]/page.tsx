'use client';

import { BellRing, CheckCircle2, Clock, MapPin, RefreshCw, WifiOff } from 'lucide-react';
import { useParams, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Logo } from '@/components/Logo';
import { AlertsCard } from '@/components/AlertsCard';
import { Alert, Badge, Card, ConfirmDialog, PageLoader } from '@/components/ui';
import { api } from '@/lib/api';
import { ringBell, startAlarm, stopAlarm, unlockAudio } from '@/lib/bell';
import { QUEUE_STATUS_CLASS, QUEUE_STATUS_LABEL, TRACKING_LABEL, cn, fmtTime, fmtYmd } from '@/lib/format';
import { createSocket } from '@/lib/socket';
import type { TrackingStatus, TrackingView } from '@/lib/types';

const STATUS_STYLE: Record<TrackingStatus, string> = {
  waiting: 'bg-amber-50 text-amber-700 ring-amber-200',
  almost_your_turn: 'bg-orange-100 text-orange-700 ring-orange-300',
  your_turn: 'bg-success text-white ring-green-600',
  completed: 'bg-success-soft text-success ring-green-200',
  skipped: 'bg-orange-50 text-orange-700 ring-orange-200',
  cancelled: 'bg-slate-100 text-slate-600 ring-slate-200',
};

function Tracker() {
  const { token } = useParams<{ token: string }>();
  const isNew = useSearchParams().get('new') === '1';

  const [view, setView] = useState<TrackingView | null>(null);
  const [error, setError] = useState('');
  const [connected, setConnected] = useState(true);
  const [alertText, setAlertText] = useState('');
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const pushOnRef = useRef(false);
  const prevStatus = useRef<TrackingStatus | null>(null);
  const onPushChange = useCallback((on: boolean) => {
    pushOnRef.current = on;
  }, []);

  const refresh = useCallback(async () => {
    try {
      const v = await api<TrackingView>(`/public/track/${token}`, { auth: false });
      setView(v);
      setError('');
    } catch (err) {
      setError((err as Error).message);
    }
  }, [token]);

  // Any tap on the page lets the browser play the bell later (browsers block sound before a tap).
  useEffect(() => {
    const unlock = () => void unlockAudio();
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      stopAlarm();
    };
  }, []);

  // Alert when the turn gets close: banner + vibration + bell. A browser notification is shown here only when
  // phone notifications (push) are not on - otherwise the push message already appears.
  useEffect(() => {
    if (!view) return;
    const prev = prevStatus.current;
    prevStatus.current = view.status;
    if (view.status !== 'your_turn') stopAlarm();
    if (prev === view.status) return;
    const text =
      view.status === 'your_turn'
        ? `It's your turn! Please go in to the doctor (token ${view.tokenNumber}).`
        : view.status === 'almost_your_turn' && prev === 'waiting'
          ? `Almost your turn - ${view.patientsAhead} patient${view.patientsAhead === 1 ? '' : 's'} ahead. Please reach the clinic now.`
          : '';
    if (!text) return;
    setAlertText(text);
    try {
      navigator.vibrate?.([200, 100, 200, 100, 400]);
      if (view.status === 'your_turn') startAlarm();
      else ringBell(3);
      if (!pushOnRef.current && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        new Notification('SmartQ', { body: text });
      }
    } catch {
      /* notifications are best effort */
    }
  }, [view]);

  useEffect(() => {
    refresh();
    const socket = createSocket();
    const join = () => {
      setConnected(true);
      socket.emit('track:join', token);
      refresh(); // after every (re)connect, fetch the latest state
    };
    socket.on('connect', join);
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', () => setConnected(false));
    socket.on('queue:update', refresh);
    // Safety net: even if sockets are blocked on this network, the page still refreshes.
    const poll = setInterval(refresh, 30000);
    const onVisible = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(poll);
      document.removeEventListener('visibilitychange', onVisible);
      socket.disconnect();
    };
  }, [token, refresh]);

  async function cancelToken() {
    setCancelling(true);
    try {
      setView(await api<TrackingView>(`/public/track/${token}/cancel`, { method: 'POST', auth: false }));
      setConfirmCancel(false);
    } catch (err) {
      setError((err as Error).message);
      setConfirmCancel(false);
    } finally {
      setCancelling(false);
    }
  }

  if (!view && error) return <Alert>{error}</Alert>;
  if (!view) return <PageLoader text="Loading your token..." />;

  const active = ['waiting', 'almost_your_turn', 'your_turn'].includes(view.status);

  return (
    <>
      {isNew && (
        <div className="mb-4">
          <Alert kind="success">Your token has been successfully generated. You can now track your position in the queue from your mobile.</Alert>
        </div>
      )}
      {alertText && active && (
        <div className="mb-4 flex items-start gap-2.5 rounded-2xl bg-orange-500 px-4 py-3 text-sm font-semibold text-white" role="alert">
          <BellRing className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
          <span className="flex-1">{alertText}</span>
          <button
            onClick={() => {
              stopAlarm();
              setAlertText('');
            }}
            className="text-white/80 underline"
          >
            Dismiss
          </button>
        </div>
      )}
      {!connected && (
        <div className="mb-4 flex items-center gap-2 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
          <WifiOff className="h-4 w-4" aria-hidden /> Reconnecting... the page will update by itself.
        </div>
      )}
      {error && (
        <div className="mb-4">
          <Alert>{error}</Alert>
        </div>
      )}
      {!view.isToday && (
        <div className="mb-4">
          <Alert kind="info">This token was for {fmtYmd(view.sessionDate)}.</Alert>
        </div>
      )}

      <Card className="overflow-hidden">
        <div className="bg-secondary px-5 py-6 text-center text-white">
          <p className="text-sm text-slate-300">Your token number</p>
          <p className="mt-1 text-7xl font-extrabold leading-none tracking-tight">{view.tokenNumber}</p>
          <Badge className={cn('mt-4 px-3 py-1 text-sm', STATUS_STYLE[view.status])}>{TRACKING_LABEL[view.status]}</Badge>
        </div>

        {active && (
          <div className="grid grid-cols-2 divide-x divide-line border-b border-line text-center">
            <div className="p-4">
              <p className="text-xs text-muted">Currently serving</p>
              <p className="text-3xl font-bold text-secondary">{view.currentToken || '-'}</p>
            </div>
            <div className="p-4">
              <p className="text-xs text-muted">Patients ahead</p>
              <p className="text-3xl font-bold text-secondary">{view.status === 'your_turn' ? 0 : view.patientsAhead}</p>
            </div>
          </div>
        )}

        <div className="space-y-3 p-5">
          {view.status === 'your_turn' && (
            <p className="flex items-center gap-2 font-semibold text-success">
              <CheckCircle2 className="h-5 w-5" aria-hidden /> Please go in to the doctor now.
            </p>
          )}
          {view.status === 'completed' && <p className="text-sm text-muted">Your consultation is complete. Thank you!</p>}
          {view.status === 'skipped' && (
            <Alert kind="info">Your token was skipped. Please speak to the clinic staff if you are still here.</Alert>
          )}
          {view.status === 'cancelled' && <p className="text-sm text-muted">This token has been cancelled.</p>}

          {view.estimate && (
            <div className="rounded-xl bg-primary-soft p-3.5">
              <p className="flex items-center gap-2 text-sm font-semibold text-primary">
                <Clock className="h-4 w-4" aria-hidden /> Estimated waiting time
              </p>
              <p className="mt-1 text-lg font-bold text-secondary">{view.estimate.label}</p>
              <p className="mt-1 text-xs text-muted">
                This is only an estimate based on recent consultations, not a guaranteed appointment time.
              </p>
            </div>
          )}

          {active && (
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted">Queue</span>
              <Badge className={QUEUE_STATUS_CLASS[view.queueStatus]}>{QUEUE_STATUS_LABEL[view.queueStatus]}</Badge>
            </div>
          )}

          <p className="flex items-center gap-1.5 text-xs text-muted">
            <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Last updated {fmtTime(view.updatedAt)} - updates automatically
          </p>
        </div>
      </Card>

      {active && view.isToday && <AlertsCard token={token} onPushChange={onPushChange} />}

      <Card className="mt-4 p-5 text-sm">
        <p className="font-semibold text-secondary">{view.clinic.doctorName}</p>
        <p className="text-muted">{view.clinic.specialization}</p>
        <p className="mt-2 font-medium">{view.clinic.clinicName}</p>
        <p className="mt-0.5 flex items-start gap-1.5 text-muted">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> {view.clinic.clinicAddress}
        </p>
      </Card>

      {view.canCancel && (
        <button onClick={() => setConfirmCancel(true)} className="mt-4 w-full py-2 text-center text-sm font-medium text-red-600 hover:underline">
          I can&apos;t come - cancel my token
        </button>
      )}
      <p className="mt-4 text-center text-xs text-muted">Keep this page bookmarked. Do not share this link - it belongs to you.</p>

      <ConfirmDialog
        open={confirmCancel}
        danger
        loading={cancelling}
        title="Cancel your token?"
        message="You will lose your place in the queue. You can take a new token afterwards, but it will be at the end of the line."
        confirmLabel="Yes, cancel"
        onConfirm={cancelToken}
        onCancel={() => setConfirmCancel(false)}
      />
    </>
  );
}

export default function TrackPage() {
  return (
    <div className="min-h-screen bg-surface px-4 py-6">
      <div className="mx-auto max-w-md">
        <div className="mb-5 flex justify-center">
          <Logo />
        </div>
        <Suspense fallback={<PageLoader />}>
          <Tracker />
        </Suspense>
      </div>
    </div>
  );
}
