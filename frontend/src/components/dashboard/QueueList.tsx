'use client';

import { Check, PhoneCall, RotateCcw, SkipForward, Users, X } from 'lucide-react';
import { useState } from 'react';
import { Badge, Button, ConfirmDialog, EmptyState } from '@/components/ui';
import { BOOKING_STATUS_CLASS, BOOKING_STATUS_LABEL, cn, fmtTime } from '@/lib/format';
import type { QueueBooking } from '@/lib/types';
import { useDashboard } from './DashboardProvider';

function Actions({ b }: { b: QueueBooking }) {
  const { perform, busy, queue } = useDashboard();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const blocked = busy || queue?.session.queueStatus === 'closed';
  const call = () => perform(`/bookings/${b.id}/call`, undefined, 'POST');
  const act = (a: string, ok?: string) => perform(`/bookings/${b.id}/${a}`, undefined, 'POST', ok);

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {b.bookingStatus === 'waiting' && (
        <Button size="sm" onClick={call} disabled={blocked || queue?.session.queueStatus === 'paused'}>
          <PhoneCall className="h-4 w-4" aria-hidden /> Call
        </Button>
      )}
      {b.bookingStatus === 'serving' && (
        <Button size="sm" variant="success" onClick={() => act('complete', `Token ${b.tokenNumber} completed`)} disabled={blocked}>
          <Check className="h-4 w-4" aria-hidden /> Complete
        </Button>
      )}
      {(b.bookingStatus === 'waiting' || b.bookingStatus === 'serving') && (
        <Button size="sm" variant="outline" onClick={() => act('skip', `Token ${b.tokenNumber} skipped`)} disabled={blocked}>
          <SkipForward className="h-4 w-4" aria-hidden /> Skip
        </Button>
      )}
      {b.bookingStatus === 'skipped' && (
        <>
          <Button size="sm" variant="outline" onClick={() => act('recall', `Token ${b.tokenNumber} is waiting again`)} disabled={blocked}>
            <RotateCcw className="h-4 w-4" aria-hidden /> Recall
          </Button>
          <Button size="sm" onClick={call} disabled={blocked || queue?.session.queueStatus === 'paused'}>
            <PhoneCall className="h-4 w-4" aria-hidden /> Call
          </Button>
        </>
      )}
      {['waiting', 'serving', 'skipped'].includes(b.bookingStatus) && (
        <Button size="sm" variant="ghost" className="text-red-600" onClick={() => setConfirmCancel(true)} disabled={blocked} aria-label={`Cancel token ${b.tokenNumber}`}>
          <X className="h-4 w-4" aria-hidden /> Cancel
        </Button>
      )}
      <ConfirmDialog
        open={confirmCancel}
        danger
        loading={busy}
        title={`Cancel token ${b.tokenNumber}?`}
        message={`${b.patientName}'s token will be cancelled and they will be notified on their tracking page.`}
        confirmLabel="Cancel token"
        onConfirm={async () => {
          await act('cancel', `Token ${b.tokenNumber} cancelled`);
          setConfirmCancel(false);
        }}
        onCancel={() => setConfirmCancel(false)}
      />
    </div>
  );
}

export function StatusBadge({ status }: { status: QueueBooking['bookingStatus'] }) {
  return <Badge className={BOOKING_STATUS_CLASS[status]}>{BOOKING_STATUS_LABEL[status]}</Badge>;
}

export function QueueList({ bookings, tz }: { bookings: QueueBooking[]; tz: string }) {
  if (bookings.length === 0) {
    return <EmptyState icon={<Users className="h-6 w-6" />} title="No patients in today's queue yet" text="Tokens will appear here as patients book from the QR code or you add walk-ins." />;
  }

  return (
    <>
      {/* Phones: cards */}
      <ul className="divide-y divide-line md:hidden">
        {bookings.map((b) => (
          <li key={b.id} className={cn('space-y-3 p-4', b.bookingStatus === 'serving' && 'bg-primary-soft/60')}>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-secondary text-lg font-bold text-white">{b.tokenNumber}</span>
                <div>
                  <p className="font-semibold text-secondary">{b.patientName}</p>
                  <a href={`tel:${b.patientMobile}`} className="text-sm text-primary">
                    {b.patientMobile}
                  </a>
                </div>
              </div>
              <StatusBadge status={b.bookingStatus} />
            </div>
            <p className="text-xs text-muted">
              Booked {fmtTime(b.bookingTime, tz)} - {b.bookingType === 'online' ? 'Online' : 'Walk-in'}
            </p>
            <Actions b={b} />
          </li>
        ))}
      </ul>

      {/* Tablets / desktop: table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-muted">
            <tr>
              <th className="px-4 py-3">Token</th>
              <th className="px-4 py-3">Patient</th>
              <th className="px-4 py-3">Mobile</th>
              <th className="px-4 py-3">Booked</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {bookings.map((b) => (
              <tr key={b.id} className={cn(b.bookingStatus === 'serving' && 'bg-primary-soft/60')}>
                <td className="px-4 py-3 text-base font-bold text-secondary">{b.tokenNumber}</td>
                <td className="px-4 py-3 font-medium">{b.patientName}</td>
                <td className="px-4 py-3">{b.patientMobile}</td>
                <td className="px-4 py-3 text-muted">
                  {fmtTime(b.bookingTime, tz)}
                  <span className="ml-1 text-xs">({b.bookingType === 'online' ? 'online' : 'walk-in'})</span>
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={b.bookingStatus} />
                </td>
                <td className="px-4 py-3">
                  <Actions b={b} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
