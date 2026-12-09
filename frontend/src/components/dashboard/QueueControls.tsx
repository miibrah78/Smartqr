'use client';

import { Lock, Pause, Play, PlayCircle, PhoneCall } from 'lucide-react';
import { useState } from 'react';
import { Button, Card, ConfirmDialog } from '@/components/ui';
import { useDashboard } from './DashboardProvider';

export function CallNextButton({ className }: { className?: string }) {
  const { queue, perform, busy } = useDashboard();
  if (!queue) return null;
  const { queueStatus, waitingPatients, servingNow } = queue.session;

  const disabled = busy || queueStatus === 'closed' || queueStatus === 'paused' || (waitingPatients === 0 && !servingNow);
  const label = waitingPatients === 0 && servingNow ? 'FINISH CURRENT PATIENT' : 'CALL NEXT PATIENT';

  return (
    <div className={className}>
      <Button
        size="lg"
        variant="primary"
        className="h-16 w-full text-lg tracking-wide"
        disabled={disabled}
        loading={busy}
        onClick={() => perform('/call-next', undefined, 'POST')}
      >
        <PhoneCall className="h-6 w-6" aria-hidden /> {label}
      </Button>
      {queueStatus === 'paused' && <p className="mt-2 text-center text-sm text-amber-700">Queue is paused - resume it to call patients.</p>}
      {queueStatus === 'closed' && <p className="mt-2 text-center text-sm text-red-700">Today&apos;s queue is closed.</p>}
      {queueStatus !== 'paused' && queueStatus !== 'closed' && waitingPatients === 0 && !servingNow && (
        <p className="mt-2 text-center text-sm text-muted">No patients waiting right now.</p>
      )}
    </div>
  );
}

export function QueueControls() {
  const { queue, perform, busy } = useDashboard();
  const [confirmClose, setConfirmClose] = useState(false);
  if (!queue) return null;
  const s = queue.session.queueStatus;

  return (
    <Card className="p-4">
      <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">Queue controls</h3>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {(s === 'not_started' || s === 'closed') && (
          <Button variant="success" disabled={busy} onClick={() => perform('/control/start', undefined, 'POST', s === 'closed' ? 'Queue reopened' : 'Queue started')}>
            <PlayCircle className="h-4 w-4" aria-hidden /> {s === 'closed' ? 'Reopen Queue' : 'Start Queue'}
          </Button>
        )}
        {s === 'active' && (
          <Button variant="outline" disabled={busy} onClick={() => perform('/control/pause', undefined, 'POST', 'Queue paused')}>
            <Pause className="h-4 w-4" aria-hidden /> Pause Queue
          </Button>
        )}
        {s === 'paused' && (
          <Button variant="success" disabled={busy} onClick={() => perform('/control/resume', undefined, 'POST', 'Queue resumed')}>
            <Play className="h-4 w-4" aria-hidden /> Resume Queue
          </Button>
        )}
        {s !== 'closed' && (
          <Button variant="outline" className="text-red-600" disabled={busy} onClick={() => setConfirmClose(true)}>
            <Lock className="h-4 w-4" aria-hidden /> Close Today
          </Button>
        )}
      </div>
      <ConfirmDialog
        open={confirmClose}
        danger
        loading={busy}
        title="Close today's queue?"
        message="Nobody will be able to book a token. The patient inside will be marked completed and everyone still waiting will be marked skipped. You can reopen the queue later today if needed."
        confirmLabel="Close queue"
        onConfirm={async () => {
          await perform('/control/close', undefined, 'POST', "Today's queue closed");
          setConfirmClose(false);
        }}
        onCancel={() => setConfirmClose(false)}
      />
    </Card>
  );
}
