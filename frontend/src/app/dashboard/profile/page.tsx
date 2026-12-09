'use client';

import { FormEvent, useState } from 'react';
import { useDashboard } from '@/components/dashboard/DashboardProvider';
import { Alert, Button, Card, Field, Input } from '@/components/ui';
import { api } from '@/lib/api';
import type { Profile } from '@/lib/types';

export default function ProfilePage() {
  const { profile, setProfile, notify } = useDashboard();
  const { doctor, clinic } = profile;
  const [form, setForm] = useState({
    fullName: doctor.fullName,
    mobile: doctor.mobile,
    specialization: doctor.specialization,
    clinicName: clinic.clinicName,
    clinicAddress: clinic.clinicAddress,
    consultationStartTime: clinic.consultationStartTime,
    consultationEndTime: clinic.consultationEndTime,
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      setProfile(await api<Profile>('/doctor/profile', { method: 'PUT', body: form }));
      notify('success', 'Profile saved');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-secondary">Profile</h1>
        <p className="text-sm text-muted">Doctor ID: {doctor.doctorId}</p>
      </div>
      <Card className="p-5">
        <form onSubmit={onSubmit} className="space-y-4">
          {error && <Alert>{error}</Alert>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name">
              <Input required value={form.fullName} onChange={set('fullName')} />
            </Field>
            <Field label="Specialization">
              <Input required value={form.specialization} onChange={set('specialization')} />
            </Field>
            <Field label="Email" hint="Email cannot be changed.">
              <Input value={doctor.email} disabled readOnly />
            </Field>
            <Field label="Mobile number">
              <Input type="tel" required value={form.mobile} onChange={set('mobile')} />
            </Field>
          </div>
          <Field label="Clinic name">
            <Input required value={form.clinicName} onChange={set('clinicName')} />
          </Field>
          <Field label="Clinic address">
            <Input required value={form.clinicAddress} onChange={set('clinicAddress')} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Consultation starts">
              <Input type="time" required value={form.consultationStartTime} onChange={set('consultationStartTime')} />
            </Field>
            <Field label="Consultation ends">
              <Input type="time" required value={form.consultationEndTime} onChange={set('consultationEndTime')} />
            </Field>
          </div>
          <p className="text-xs text-muted">Times are shown in {clinic.timezone}.</p>
          <Button type="submit" loading={loading}>
            Save changes
          </Button>
        </form>
      </Card>
    </div>
  );
}
