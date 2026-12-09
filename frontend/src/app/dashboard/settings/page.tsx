'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useDashboard } from '@/components/dashboard/DashboardProvider';
import { Alert, Button, Card, Field, Input, PageLoader, Toggle } from '@/components/ui';
import { api } from '@/lib/api';

export default function SettingsPage() {
  const { queue, perform, busy, notify } = useDashboard();
  const [max, setMax] = useState('');
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [pwError, setPwError] = useState('');
  const [pwLoading, setPwLoading] = useState(false);

  useEffect(() => {
    if (queue) setMax(String(queue.clinic.maxDailyTokens));
  }, [queue?.clinic.maxDailyTokens]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!queue) return <PageLoader />;
  const { clinic } = queue;

  async function saveMax(e: FormEvent) {
    e.preventDefault();
    const n = Number(max);
    if (!Number.isInteger(n) || n < 1 || n > 1000) return notify('error', 'Enter a whole number between 1 and 1000.');
    await perform('/settings', { maxDailyTokens: n }, 'PUT', 'Daily token limit saved');
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    setPwError('');
    if (next !== confirm) return setPwError('New passwords do not match.');
    setPwLoading(true);
    try {
      await api('/doctor/change-password', { method: 'POST', body: { currentPassword: cur, newPassword: next } });
      notify('success', 'Password changed');
      setCur('');
      setNext('');
      setConfirm('');
    } catch (err) {
      setPwError((err as Error).message);
    } finally {
      setPwLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <h1 className="text-2xl font-bold text-secondary">Settings</h1>

      <Card className="p-5">
        <h2 className="font-semibold text-secondary">Booking</h2>
        <div className="mt-4 flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-ink">Allow home booking</p>
            <p className="text-xs text-muted">When off, patients cannot take tokens from the QR code / link. You can still add walk-ins.</p>
          </div>
          <Toggle
            label="Allow home booking"
            checked={clinic.homeBookingEnabled}
            disabled={busy}
            onChange={(v) => perform('/settings', { homeBookingEnabled: v }, 'PUT', v ? 'Home booking enabled' : 'Home booking disabled')}
          />
        </div>

        <form onSubmit={saveMax} className="mt-5 flex items-end gap-3 border-t border-line pt-5">
          <div className="flex-1">
            <Field label="Maximum tokens per day" hint="Booking stops automatically when this many tokens are issued.">
              <Input type="number" inputMode="numeric" min={1} max={1000} value={max} onChange={(e) => setMax(e.target.value)} />
            </Field>
          </div>
          <Button type="submit" loading={busy} className="mb-6">
            Save
          </Button>
        </form>
      </Card>

      <Card className="p-5">
        <h2 className="font-semibold text-secondary">Change password</h2>
        <form onSubmit={changePassword} className="mt-4 space-y-4">
          {pwError && <Alert>{pwError}</Alert>}
          <Field label="Current password">
            <Input type="password" required value={cur} onChange={(e) => setCur(e.target.value)} autoComplete="current-password" />
          </Field>
          <Field label="New password" hint="At least 8 characters, with letters and numbers.">
            <Input type="password" required minLength={8} value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" />
          </Field>
          <Field label="Confirm new password">
            <Input type="password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
          </Field>
          <Button type="submit" loading={pwLoading}>
            Update password
          </Button>
        </form>
      </Card>
    </div>
  );
}
