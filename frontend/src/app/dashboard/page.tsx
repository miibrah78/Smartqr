'use client';

import { CheckCircle2, ClipboardList, Hourglass, Stethoscope, Timer, Users } from 'lucide-react';
import { ReactNode } from 'react';
import { CallNextButton, QueueControls } from '@/components/dashboard/QueueControls';
import { useDashboard } from '@/components/dashboard/DashboardProvider';
import { Badge, Button, Card, PageLoader } from '@/components/ui';
import { QUEUE_STATUS_CLASS, QUEUE_STATUS_LABEL, fmtYmd } from '@/lib/format';

function Stat({ icon, label, value, tone }: { icon: ReactNode; label: string; value: ReactNode; tone: string }) {
  return (
    <Card className="p-4">
      <div className={`mb-3 flex h-9 w-9 items-center justify-center rounded-xl ${tone}`}>{icon}</div>
      <p className="text-3xl font-bold text-secondary">{value}</p>
      <p className="text-sm text-muted">{label}</p>
    </Card>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between py-2.5 text-sm">
      <span className="text-muted">{label}</span>
      <span className="font-semibold text-secondary">{children}</span>
    </div>
  );
}

export default function OverviewPage() {
  const { profile, queue, perform, busy } = useDashboard();
  if (!queue) return <PageLoader />;
  const s = queue.session;
  const serving = queue.bookings.find((b) => b.bookingStatus === 'serving');

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-secondary">Good day, {profile.doctor.fullName.split(' ').slice(0, 2).join(' ')}</h1>
        <p className="text-sm text-muted">Today, {fmtYmd(s.sessionDate)}</p>
      </div>

      <CallNextButton />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={<Users className="h-5 w-5" />} label="Today's total patients" value={s.totalPatients} tone="bg-primary-soft text-primary" />
        <Stat icon={<Stethoscope className="h-5 w-5" />} label="Currently serving" value={s.currentToken || '-'} tone="bg-blue-50 text-blue-700" />
        <Stat icon={<Hourglass className="h-5 w-5" />} label="Waiting patients" value={s.waitingPatients} tone="bg-amber-50 text-amber-700" />
        <Stat icon={<CheckCircle2 className="h-5 w-5" />} label="Completed patients" value={s.completedPatients} tone="bg-success-soft text-success" />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-4">
          <h2 className="mb-1 text-sm font-semibold uppercase tracking-wide text-muted">Queue snapshot</h2>
          <div className="divide-y divide-line">
            <Row label="Current token">{s.currentToken || '-'}</Row>
            <Row label="Next patient token">{queue.nextToken ?? '-'}</Row>
            <Row label="Queue status">
              <Badge className={QUEUE_STATUS_CLASS[s.queueStatus]}>{QUEUE_STATUS_LABEL[s.queueStatus]}</Badge>
            </Row>
            <Row label="Avg consultation time">
              <span className="inline-flex items-center gap-1.5">
                <Timer className="h-4 w-4 text-muted" aria-hidden /> {queue.avgConsultMinutes} min
              </span>
            </Row>
            <Row label="Online booking today">
              <Badge className={queue.clinic.homeBookingEnabled ? 'bg-success-soft text-success ring-green-200' : 'bg-slate-100 text-slate-600 ring-slate-200'}>
                {queue.clinic.homeBookingEnabled ? 'Enabled' : 'Disabled'}
              </Badge>
            </Row>
            <Row label="Tokens issued / limit">
              {s.lastIssuedToken} / {queue.clinic.maxDailyTokens}
            </Row>
          </div>
          <div className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3">
            <div>
              <p className="text-sm font-semibold text-secondary">Home booking</p>
              <p className="text-xs text-muted">Let patients take tokens from the QR / link</p>
            </div>
            <Button
              size="sm"
              variant={queue.clinic.homeBookingEnabled ? 'outline' : 'primary'}
              disabled={busy}
              onClick={() =>
                perform('/settings', { homeBookingEnabled: !queue.clinic.homeBookingEnabled }, 'PUT', queue.clinic.homeBookingEnabled ? 'Home booking disabled' : 'Home booking enabled')
              }
            >
              {queue.clinic.homeBookingEnabled ? 'Disable' : 'Enable'}
            </Button>
          </div>
        </Card>

        <div className="space-y-5">
          <Card className="p-4">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">In consultation</h2>
            {serving ? (
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-14 w-14 items-center justify-center rounded-xl bg-primary text-2xl font-bold text-white">{serving.tokenNumber}</span>
                  <div>
                    <p className="font-semibold text-secondary">{serving.patientName}</p>
                    <p className="text-sm text-muted">{serving.patientMobile}</p>
                  </div>
                </div>
                <Button variant="success" disabled={busy} onClick={() => perform(`/bookings/${serving.id}/complete`, undefined, 'POST', `Token ${serving.tokenNumber} completed`)}>
                  Complete
                </Button>
              </div>
            ) : (
              <p className="flex items-center gap-2 text-sm text-muted">
                <ClipboardList className="h-4 w-4" aria-hidden /> Nobody is inside right now.
              </p>
            )}
          </Card>
          <QueueControls />
        </div>
      </div>
    </div>
  );
}
