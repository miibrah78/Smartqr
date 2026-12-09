'use client';

import { BellRing, Smartphone, Volume2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Alert, Button, Card } from '@/components/ui';
import { isAudioUnlocked, ringBell, unlockAudio } from '@/lib/bell';
import { PushState, disablePush, enablePush, getPushState, isIos, isStandalone } from '@/lib/push';

/** Lets the patient switch on the bell (this page) and phone notifications (works with the screen off). */
export function AlertsCard({ token, onPushChange }: { token: string; onPushChange: (on: boolean) => void }) {
  const [sound, setSound] = useState(false);
  const [push, setPush] = useState<PushState | 'checking'>('checking');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setSound(isAudioUnlocked());
    getPushState().then((s) => {
      setPush(s);
      onPushChange(s === 'on');
    });
  }, [onPushChange]);

  async function turnOnBell() {
    setError('');
    const ok = await unlockAudio();
    setSound(ok);
    if (ok) ringBell(2);
    else setError('Your browser blocked the sound. Make sure the phone is not on silent, then tap again.');
  }

  async function turnOnPush() {
    setBusy(true);
    setError('');
    try {
      const s = await enablePush(token);
      setPush(s);
      onPushChange(s === 'on');
    } catch (err) {
      setError((err as Error).message || 'Could not turn on notifications. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function turnOffPush() {
    setBusy(true);
    const s = await disablePush(token);
    setPush(s);
    onPushChange(false);
    setBusy(false);
  }

  const needsHomeScreen = push === 'unsupported' && isIos() && !isStandalone();

  return (
    <Card className="mt-4 p-5">
      <h2 className="flex items-center gap-2 font-semibold text-secondary">
        <BellRing className="h-5 w-5 text-primary" aria-hidden /> Get alerted when your turn is near
      </h2>
      <p className="mt-1 text-xs text-muted">You will be alerted when you are 2 patients away, and again when it is your turn.</p>

      {error && (
        <div className="mt-3">
          <Alert>{error}</Alert>
        </div>
      )}

      <div className="mt-4 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="flex items-center gap-1.5 text-sm font-medium text-ink">
              <Volume2 className="h-4 w-4" aria-hidden /> Bell sound
            </p>
            <p className="text-xs text-muted">Rings on this page. Keep the page open and the volume up.</p>
          </div>
          <Button size="sm" variant={sound ? 'outline' : 'primary'} onClick={turnOnBell} className="shrink-0">
            {sound ? 'Test bell' : 'Turn on bell'}
          </Button>
        </div>

        <div className="border-t border-line pt-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="flex items-center gap-1.5 text-sm font-medium text-ink">
                <Smartphone className="h-4 w-4" aria-hidden /> Phone notifications
              </p>
              <p className="text-xs text-muted">A message with sound, even when the screen is off or this page is closed.</p>
            </div>
            {push === 'off' && (
              <Button size="sm" onClick={turnOnPush} loading={busy} className="shrink-0">
                Turn on
              </Button>
            )}
            {push === 'on' && (
              <Button size="sm" variant="outline" onClick={turnOffPush} loading={busy} className="shrink-0">
                Turn off
              </Button>
            )}
          </div>

          {push === 'on' && <p className="mt-2 text-sm font-medium text-success">Notifications are on for this token.</p>}
          {push === 'denied' && (
            <p className="mt-2 text-sm text-amber-700">
              Notifications are blocked for this site. Allow them in your browser settings (site settings), then reload this page.
            </p>
          )}
          {push === 'unavailable' && (
            <p className="mt-2 text-sm text-muted">Phone notifications are not set up for this clinic yet. The bell on this page still works.</p>
          )}
          {push === 'unsupported' && !needsHomeScreen && (
            <p className="mt-2 text-sm text-muted">This browser cannot show phone notifications. The bell on this page still works.</p>
          )}
          {needsHomeScreen && (
            <p className="mt-2 text-sm text-muted">
              On iPhone: open this page in Safari, tap Share, then &quot;Add to Home Screen&quot;. Open SmartQ from the home screen icon and
              come back to this token to turn notifications on.
            </p>
          )}
        </div>
      </div>
    </Card>
  );
}
