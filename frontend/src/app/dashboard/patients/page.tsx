'use client';

import { Phone, Search, UserRound } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StatusBadge } from '@/components/dashboard/QueueList';
import { useDashboard } from '@/components/dashboard/DashboardProvider';
import { Alert, Button, Card, EmptyState, Input, Modal, PageLoader, Spinner } from '@/components/ui';
import { api } from '@/lib/api';
import { fmtDate, fmtDuration, fmtTime, fmtYmd } from '@/lib/format';
import type { PatientDetail, PatientRow } from '@/lib/types';

interface ListRes {
  page: number;
  pageSize: number;
  total: number;
  patients: PatientRow[];
}

export default function PatientsPage() {
  const { profile } = useDashboard();
  const tz = profile.clinic.timezone;
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ListRes | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<PatientDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  const load = useCallback(async (q: string, p: number) => {
    setLoading(true);
    try {
      setData(await api<ListRes>(`/patients?search=${encodeURIComponent(q)}&page=${p}`));
      setError('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  // Debounced search
  useEffect(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => load(search, page), search ? 300 : 0);
    return () => clearTimeout(timer.current);
  }, [search, page, load]);

  async function openDetail(id: string) {
    setDetailLoading(true);
    setDetail(null);
    try {
      setDetail(await api<PatientDetail>(`/patients/${id}`));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setDetailLoading(false);
    }
  }

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-secondary">Patients</h1>
        <p className="text-sm text-muted">Visit history for people who have taken a token at your clinic.</p>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
        <Input
          className="pl-10"
          placeholder="Search by name or mobile number"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
      </div>

      {error && <Alert>{error}</Alert>}

      <Card className="overflow-hidden">
        {loading && !data ? (
          <PageLoader />
        ) : !data || data.patients.length === 0 ? (
          <EmptyState icon={<UserRound className="h-6 w-6" />} title={search ? 'No patients match your search' : 'No patients yet'} text={search ? 'Try a different name or number.' : 'Patients appear here after their first token.'} />
        ) : (
          <ul className="divide-y divide-line">
            {data.patients.map((p) => (
              <li key={p.id}>
                <button onClick={() => openDetail(p.id)} className="flex w-full items-center justify-between gap-3 p-4 text-left hover:bg-slate-50">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-secondary">{p.patientName}</p>
                    <p className="flex items-center gap-1.5 text-sm text-muted">
                      <Phone className="h-3.5 w-3.5" aria-hidden /> {p.mobile}
                    </p>
                  </div>
                  <div className="shrink-0 text-right text-sm">
                    <p className="font-semibold text-secondary">
                      {p.totalVisits} visit{p.totalVisits === 1 ? '' : 's'}
                    </p>
                    <p className="text-xs text-muted">Last: {fmtDate(p.lastVisitAt, tz)}</p>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {data && totalPages > 1 && (
        <div className="flex items-center justify-between">
          <Button variant="outline" size="sm" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}>
            Previous
          </Button>
          <span className="text-sm text-muted">
            Page {page} of {totalPages}
          </span>
          <Button variant="outline" size="sm" disabled={page >= totalPages || loading} onClick={() => setPage((p) => p + 1)}>
            Next
          </Button>
        </div>
      )}

      <Modal open={detailLoading || !!detail} onClose={() => setDetail(null)} title={detail ? detail.patientName : 'Patient'}>
        {detailLoading && (
          <div className="flex justify-center py-8">
            <Spinner className="h-7 w-7" />
          </div>
        )}
        {detail && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-xl font-bold text-secondary">{detail.totalVisits}</p>
                <p className="text-xs text-muted">Visits</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-xl font-bold text-secondary">{detail.totalTokens}</p>
                <p className="text-xs text-muted">Tokens</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-sm font-bold text-secondary">{fmtDate(detail.lastVisitAt, tz)}</p>
                <p className="text-xs text-muted">Last visit</p>
              </div>
            </div>
            <a href={`tel:${detail.mobile}`} className="flex items-center gap-2 text-sm font-medium text-primary">
              <Phone className="h-4 w-4" aria-hidden /> {detail.mobile}
              {detail.age !== null && <span className="text-muted">- Age {detail.age}</span>}
            </a>
            <div>
              <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">Previous tokens</h3>
              <ul className="divide-y divide-line rounded-xl border border-line">
                {detail.bookings.map((b) => (
                  <li key={b.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
                    <div>
                      <p className="font-semibold text-secondary">
                        Token {b.tokenNumber} <span className="font-normal text-muted">- {fmtYmd(b.sessionDate)}</span>
                      </p>
                      <p className="text-xs text-muted">
                        Booked {fmtTime(b.bookingTime, tz)} ({b.bookingType === 'online' ? 'online' : 'walk-in'})
                        {b.bookingStatus === 'completed' && ` - ${fmtDuration(b.consultationStartTime, b.consultationEndTime)}`}
                      </p>
                    </div>
                    <StatusBadge status={b.bookingStatus} />
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
