'use client';

import { Clock, MapPin, Stethoscope, Ticket } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Logo } from '@/components/Logo';
import { Alert, Badge, Button, Card, Field, Input, PageLoader } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { forgetTracking, recallTracking, rememberTracking } from '@/lib/auth';
import { QUEUE_STATUS_CLASS, QUEUE_STATUS_LABEL, fmtClock } from '@/lib/format';
import { createSocket } from '@/lib/socket';
import type { PublicDoctor, TrackingView } from '@/lib/types';

export default function BookingPage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;
  const router = useRouter();

  const [info, setInfo] = useState<PublicDoctor | null>(null);
  const [loadError, setLoadError] = useState('');
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [age, setAge] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [savedToken, setSavedToken] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setInfo(await api<PublicDoctor>(`/public/doctor/${slug}`, { auth: false }));
      setLoadError('');
    } catch (err) {
      setLoadError((err as Error).message);
    }
  }, [slug]);

  useEffect(() => {
    load();
  }, [load]);

  // Offer "view my token" if this phone already has one (and it is still for today and not finished).
  useEffect(() => {
    const t = recallTracking(slug);
    if (!t) return;
    api<TrackingView>(`/public/track/${t}`, { auth: false })
      .then((v) => {
        if (v.isToday && ['waiting', 'almost_your_turn', 'your_turn'].includes(v.status)) setSavedToken(t);
        else forgetTracking(slug);
      })
      .catch(() => forgetTracking(slug));
  }, [slug]);

  // Keep the queue status on this page live too.
  useEffect(() => {
    const socket = createSocket();
    socket.on('queue:update', load);
    socket.on('connect', load);
    return () => {
      socket.disconnect();
    };
  }, [load]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return; // no double submits
    setError('');
    setSubmitting(true);
    try {
      const res = await api<{ trackingToken: string }>(`/public/doctor/${slug}/book`, {
        method: 'POST',
        auth: false,
        body: { patientName: name, mobile, age: age ? Number(age) : undefined },
      });
      rememberTracking(slug, res.trackingToken);
      router.push(`/track/${res.trackingToken}?new=1`);
    } catch (err) {
      const e2 = err as ApiError;
      setError(e2.message);
      setSubmitting(false);
      if (e2.code === 'QUEUE_CLOSED' || e2.code === 'LIMIT_REACHED' || e2.code === 'BOOKING_DISABLED') load();
    }
  }

  if (loadError)
    return (
      <Shell>
        <Alert>{loadError}</Alert>
      </Shell>
    );
  if (!info)
    return (
      <Shell>
        <PageLoader />
      </Shell>
    );

  return (
    <Shell>
      <Card className="p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary-soft text-primary">
            <Stethoscope className="h-6 w-6" aria-hidden />
          </div>
          <div>
            <h1 className="text-xl font-bold text-secondary">{info.doctorName}</h1>
            <p className="text-sm text-muted">{info.specialization}</p>
          </div>
        </div>
        <div className="mt-4 space-y-2 text-sm">
          <p className="flex items-start gap-2">
            <span className="font-semibold">{info.clinicName}</span>
          </p>
          <p className="flex items-start gap-2 text-muted">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> {info.clinicAddress}
          </p>
          <p className="flex items-center gap-2 text-muted">
            <Clock className="h-4 w-4 shrink-0" aria-hidden /> {fmtClock(info.consultationStartTime)} - {fmtClock(info.consultationEndTime)}
          </p>
        </div>
      </Card>

      <Card className="mt-4 p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-secondary">Today&apos;s queue</h2>
          <Badge className={QUEUE_STATUS_CLASS[info.queue.status]}>{QUEUE_STATUS_LABEL[info.queue.status]}</Badge>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 text-center">
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-xs text-muted">Now serving</p>
            <p className="text-2xl font-bold text-secondary">{info.queue.currentToken || '-'}</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-xs text-muted">Waiting</p>
            <p className="text-2xl font-bold text-secondary">{info.queue.waitingPatients}</p>
          </div>
        </div>
      </Card>

      {savedToken && (
        <Link
          href={`/track/${savedToken}`}
          className="mt-4 flex items-center justify-between rounded-2xl border border-primary/30 bg-primary-soft px-4 py-3 text-sm font-semibold text-primary"
        >
          You already have a token today. View my token &rarr;
        </Link>
      )}

      <Card className="mt-4 p-5">
        <h2 className="font-semibold text-secondary">Get your token</h2>
        {!info.bookingAvailable ? (
          <div className="mt-3">
            <Alert kind="info">{info.reason || 'Online booking is not available right now.'}</Alert>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="mt-4 space-y-4">
            {error && <Alert>{error}</Alert>}
            <Field label="Patient full name">
              <Input required minLength={2} maxLength={100} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="Full name" />
            </Field>
            <Field label="Mobile number">
              <Input
                required
                type="tel"
                inputMode="numeric"
                autoComplete="tel"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="10-digit mobile number"
              />
            </Field>
            <Field label="Age (optional)">
              <Input type="number" inputMode="numeric" min={0} max={130} value={age} onChange={(e) => setAge(e.target.value)} placeholder="Age" />
            </Field>
            <Button type="submit" size="lg" className="w-full" loading={submitting}>
              <Ticket className="h-5 w-5" aria-hidden /> GET MY TOKEN
            </Button>
            <p className="text-center text-xs text-muted">Your details are used only for this clinic&apos;s queue.</p>
          </form>
        )}
      </Card>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-surface px-4 py-6">
      <div className="mx-auto max-w-md">
        <div className="mb-5 flex justify-center">
          <Logo />
        </div>
        {children}
      </div>
    </div>
  );
}
