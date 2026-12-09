'use client';

import { Download } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useDashboard } from '@/components/dashboard/DashboardProvider';
import { Alert, Button, Card, EmptyState, Field, Input, PageLoader } from '@/components/ui';
import { api, downloadFile } from '@/lib/api';
import { cn, fmtYmd, shortYmd } from '@/lib/format';
import type { ReportSummary } from '@/lib/types';

const PRESETS = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'last7', label: 'Last 7 days' },
  { key: 'last30', label: 'Last 30 days' },
  { key: 'month', label: 'This month' },
  { key: 'custom', label: 'Custom range' },
] as const;

const C = { completed: '#16A34A', skipped: '#F59E0B', cancelled: '#94A3B8', total: '#2563EB', walkIn: '#0F172A' };

function Stat({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return (
    <Card className="p-4">
      <p className="text-2xl font-bold text-secondary">{value}</p>
      <p className="text-sm text-muted">{label}</p>
      {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
    </Card>
  );
}

export default function ReportsPage() {
  const { notify } = useDashboard();
  const [preset, setPreset] = useState<(typeof PRESETS)[number]['key']>('last7');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [data, setData] = useState<ReportSummary | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const query = preset === 'custom' ? `range=custom&from=${from}&to=${to}` : `range=${preset}`;
  const customReady = preset !== 'custom' || (!!from && !!to && from <= to);

  const load = useCallback(async () => {
    if (!customReady) return;
    setLoading(true);
    try {
      setData(await api<ReportSummary>(`/reports/summary?${query}`));
      setError('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [query, customReady]);

  useEffect(() => {
    load();
  }, [load]);

  async function exportExcel() {
    setExporting(true);
    try {
      await downloadFile(`/reports/export?${query}`, 'smartq-report.xlsx');
      notify('success', 'Excel report downloaded');
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setExporting(false);
    }
  }

  const chartData = data?.daily.map((d) => ({ ...d, label: shortYmd(d.date) })) ?? [];
  const pie = data
    ? [
        { name: 'Online', value: data.totals.online, color: C.total },
        { name: 'Walk-in', value: data.totals.walkIn, color: C.walkIn },
      ].filter((p) => p.value > 0)
    : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-secondary">Reports</h1>
          {data && (
            <p className="text-sm text-muted">
              {data.range.from === data.range.to ? fmtYmd(data.range.from) : `${fmtYmd(data.range.from)} - ${fmtYmd(data.range.to)}`}
            </p>
          )}
        </div>
        <Button onClick={exportExcel} loading={exporting} disabled={!customReady}>
          <Download className="h-4 w-4" aria-hidden /> Export Excel
        </Button>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {PRESETS.map((p) => (
          <button
            key={p.key}
            onClick={() => setPreset(p.key)}
            className={cn('shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium', preset === p.key ? 'bg-secondary text-white' : 'bg-white text-ink ring-1 ring-line hover:bg-slate-50')}
          >
            {p.label}
          </button>
        ))}
      </div>

      {preset === 'custom' && (
        <Card className="grid gap-3 p-4 sm:grid-cols-2">
          <Field label="From">
            <Input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label="To">
            <Input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
          </Field>
          {!customReady && <p className="text-sm text-muted sm:col-span-2">Pick both dates to see the report (up to 366 days).</p>}
        </Card>
      )}

      {error && <Alert>{error}</Alert>}
      {loading && !data && <PageLoader />}

      {data && (
        <div className={cn('space-y-5', loading && 'opacity-60')}>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Total patients" value={data.totals.total} />
            <Stat label="Completed" value={data.totals.completed} />
            <Stat label="Skipped" value={data.totals.skipped} />
            <Stat label="Cancelled" value={data.totals.cancelled} />
            <Stat label="Online bookings" value={data.totals.online} />
            <Stat label="Walk-in bookings" value={data.totals.walkIn} />
            <Stat label="Avg consultation" value={data.avgConsultMinutes !== null ? `${data.avgConsultMinutes} min` : '-'} />
            <Stat
              label="Busiest day"
              value={data.busiestDay ? shortYmd(data.busiestDay.date) : '-'}
              sub={data.busiestDay ? `${data.busiestDay.total} patients - avg ${data.avgDailyPatients}/day` : `avg ${data.avgDailyPatients}/day`}
            />
          </div>

          {data.totals.total === 0 ? (
            <Card>
              <EmptyState title="No patients in this period" text="Pick another date range to see data." />
            </Card>
          ) : (
            <>
              <Card className="p-4">
                <h2 className="mb-3 font-semibold text-secondary">Daily patients (completed, skipped, cancelled)</h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748B' }} interval="preserveStartEnd" />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="completed" name="Completed" stackId="a" fill={C.completed} />
                      <Bar dataKey="skipped" name="Skipped" stackId="a" fill={C.skipped} />
                      <Bar dataKey="cancelled" name="Cancelled" stackId="a" fill={C.cancelled} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>

              <div className="grid gap-5 lg:grid-cols-3">
                <Card className="p-4 lg:col-span-2">
                  <h2 className="mb-3 font-semibold text-secondary">Patient trend</h2>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={chartData} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748B' }} interval="preserveStartEnd" />
                        <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} />
                        <Tooltip />
                        <Line type="monotone" dataKey="total" name="Total patients" stroke={C.total} strokeWidth={2.5} dot={chartData.length <= 14} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </Card>
                <Card className="p-4">
                  <h2 className="mb-3 font-semibold text-secondary">Online vs walk-in</h2>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={pie} dataKey="value" nameKey="name" innerRadius={45} outerRadius={75} paddingAngle={2}>
                          {pie.map((p) => (
                            <Cell key={p.name} fill={p.color} />
                          ))}
                        </Pie>
                        <Tooltip />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </Card>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
