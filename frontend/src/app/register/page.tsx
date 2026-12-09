'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { AuthShell } from '@/components/AuthShell';
import { Alert, Button, Field, Input } from '@/components/ui';
import { api } from '@/lib/api';
import { setToken } from '@/lib/auth';

const initial = {
  fullName: '',
  email: '',
  mobile: '',
  password: '',
  confirmPassword: '',
  clinicName: '',
  clinicAddress: '',
  specialization: '',
  consultationStartTime: '09:00',
  consultationEndTime: '17:00',
};

export default function RegisterPage() {
  const router = useRouter();
  const [form, setForm] = useState(initial);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const set = (k: keyof typeof initial) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (form.password !== form.confirmPassword) return setError('Passwords do not match.');
    setLoading(true);
    try {
      const res = await api<{ token: string }>('/auth/register', { method: 'POST', body: form, auth: false });
      setToken(res.token);
      router.push('/dashboard/qr-code?welcome=1');
    } catch (err) {
      setError((err as Error).message);
      setLoading(false);
    }
  }

  return (
    <AuthShell title="Register your clinic" subtitle="Your booking QR code is created automatically." wide>
      <form onSubmit={onSubmit} className="space-y-6">
        {error && <Alert>{error}</Alert>}

        <fieldset className="space-y-4">
          <legend className="mb-1 text-sm font-semibold uppercase tracking-wide text-muted">Doctor</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name">
              <Input required value={form.fullName} onChange={set('fullName')} autoComplete="name" placeholder="Dr. Anita Sharma" />
            </Field>
            <Field label="Specialization">
              <Input required value={form.specialization} onChange={set('specialization')} placeholder="General Physician" />
            </Field>
            <Field label="Email">
              <Input type="email" required value={form.email} onChange={set('email')} autoComplete="email" />
            </Field>
            <Field label="Mobile number">
              <Input type="tel" inputMode="tel" required value={form.mobile} onChange={set('mobile')} autoComplete="tel" placeholder="98765 43210" />
            </Field>
            <Field label="Password" hint="At least 8 characters, with letters and numbers.">
              <Input type="password" required minLength={8} value={form.password} onChange={set('password')} autoComplete="new-password" />
            </Field>
            <Field label="Confirm password">
              <Input type="password" required value={form.confirmPassword} onChange={set('confirmPassword')} autoComplete="new-password" />
            </Field>
          </div>
        </fieldset>

        <fieldset className="space-y-4">
          <legend className="mb-1 text-sm font-semibold uppercase tracking-wide text-muted">Clinic</legend>
          <Field label="Clinic name">
            <Input required value={form.clinicName} onChange={set('clinicName')} placeholder="Sharma Clinic" />
          </Field>
          <Field label="Clinic address">
            <Input required value={form.clinicAddress} onChange={set('clinicAddress')} placeholder="Shop 4, Main Road, Nagpur" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Consultation starts">
              <Input type="time" required value={form.consultationStartTime} onChange={set('consultationStartTime')} />
            </Field>
            <Field label="Consultation ends">
              <Input type="time" required value={form.consultationEndTime} onChange={set('consultationEndTime')} />
            </Field>
          </div>
        </fieldset>

        <Button type="submit" size="lg" className="w-full" loading={loading}>
          Create account
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        Already registered?{' '}
        <Link href="/login" className="font-semibold text-primary hover:underline">
          Log in
        </Link>
      </p>
    </AuthShell>
  );
}
