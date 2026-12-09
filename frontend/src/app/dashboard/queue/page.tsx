'use client';

import { UserPlus } from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import { CallNextButton, QueueControls } from '@/components/dashboard/QueueControls';
import { QueueList } from '@/components/dashboard/QueueList';
import { useDashboard } from '@/components/dashboard/DashboardProvider';
import { Button, Card, Field, Input, Modal, PageLoader } from '@/components/ui';
import { cn } from '@/lib/format';
import type { BookingStatus } from '@/lib/types';

type Filter = 'all' | BookingStatus;
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'waiting', label: 'Waiting' },
  { key: 'serving', label: 'Inside' },
  { key: 'completed', label: 'Done' },
  { key: 'skipped', label: 'Skipped' },
  { key: 'cancelled', label: 'Cancelled' },
];

export default function QueuePage() {
  const { queue, perform, busy } = useDashboard();
  const [filter, setFilter] = useState<Filter>('all');
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [age, setAge] = useState('');

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: queue?.bookings.length ?? 0 };
    for (const b of queue?.bookings ?? []) c[b.bookingStatus] = (c[b.bookingStatus] || 0) + 1;
    return c;
  }, [queue]);

  if (!queue) return <PageLoader />;
  const list = filter === 'all' ? queue.bookings : queue.bookings.filter((b) => b.bookingStatus === filter);
  const closed = queue.session.queueStatus === 'closed';

  async function addWalkIn(e: FormEvent) {
    e.preventDefault();
    const ok = await perform('/walk-in', { patientName: name, mobile, age: age ? Number(age) : undefined }, 'POST', 'Walk-in patient added');
    if (ok) {
      setOpen(false);
      setName('');
      setMobile('');
      setAge('');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-secondary">Live queue</h1>
        <Button variant="outline" onClick={() => setOpen(true)} disabled={closed}>
          <UserPlus className="h-4 w-4" aria-hidden /> Add walk-in
        </Button>
      </div>

      <CallNextButton />
      <QueueControls />

      <Card className="overflow-hidden">
        <div className="flex gap-1.5 overflow-x-auto border-b border-line p-3">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className={cn(
                'shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium',
                filter === f.key ? 'bg-secondary text-white' : 'bg-slate-100 text-ink hover:bg-slate-200'
              )}
            >
              {f.label} <span className="opacity-70">{counts[f.key] || 0}</span>
            </button>
          ))}
        </div>
        <QueueList bookings={list} tz={queue.clinic.timezone} />
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="Add walk-in patient">
        <form onSubmit={addWalkIn} className="space-y-4">
          <Field label="Patient full name">
            <Input required minLength={2} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Mobile number" hint="Used to find this patient's earlier visits.">
            <Input required type="tel" inputMode="numeric" value={mobile} onChange={(e) => setMobile(e.target.value)} />
          </Field>
          <Field label="Age (optional)">
            <Input type="number" inputMode="numeric" min={0} max={130} value={age} onChange={(e) => setAge(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              Give token
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
