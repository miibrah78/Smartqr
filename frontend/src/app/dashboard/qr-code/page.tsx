'use client';

import { Copy, Download, MessageCircle, Power, Printer, RefreshCw, Share2 } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { useDashboard } from '@/components/dashboard/DashboardProvider';
import { Alert, Button, Card, ConfirmDialog, PageLoader } from '@/components/ui';
import { api } from '@/lib/api';

interface QrData {
  bookingUrl: string;
  png: string;
  svg: string;
  enabled: boolean;
}

function download(href: string, name: string) {
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function QrPage() {
  const { profile, setProfile, notify } = useDashboard();
  const welcome = useSearchParams().get('welcome') === '1';
  const [qr, setQr] = useState<QrData | null>(null);
  const [error, setError] = useState('');
  const [confirmRegen, setConfirmRegen] = useState(false);
  const [working, setWorking] = useState(false);

  const load = useCallback(async () => {
    try {
      setQr(await api<QrData>('/doctor/qr'));
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (error) return <Alert>{error}</Alert>;
  if (!qr) return <PageLoader />;

  const { doctor, clinic } = profile;
  const slug = `smartq-qr-${clinic.bookingSlug}`;
  const waText = `Book your token for ${doctor.fullName} (${clinic.clinicName}) and track the queue live: ${qr.bookingUrl}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(qr!.bookingUrl);
      notify('success', 'Booking link copied');
    } catch {
      notify('error', 'Could not copy. Please copy the link manually.');
    }
  }

  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title: `${clinic.clinicName} - book a token`, text: 'Book your token and track the queue live', url: qr!.bookingUrl });
      } catch {
        /* user closed the share sheet */
      }
    } else {
      copy();
    }
  }

  async function regenerate() {
    setWorking(true);
    try {
      const res = await api<QrData>('/doctor/qr/regenerate', { method: 'POST' });
      setQr(res);
      const me = await api<typeof profile>('/auth/me');
      setProfile(me);
      notify('success', 'New QR code created. The old one no longer works.');
      setConfirmRegen(false);
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setWorking(false);
    }
  }

  async function toggleEnabled() {
    setWorking(true);
    try {
      await api('/doctor/qr/enabled', { method: 'POST', body: { enabled: !qr!.enabled } });
      setQr({ ...qr!, enabled: !qr!.enabled });
      notify('success', qr!.enabled ? 'Booking link disabled' : 'Booking link enabled');
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setWorking(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-secondary">QR code & booking link</h1>
        <p className="text-sm text-muted">Patients scan this at the clinic or open the link from home. Both join the same queue.</p>
      </div>

      {welcome && <Alert kind="success">Your clinic is ready! Print this QR code and place it at your reception.</Alert>}
      {!qr.enabled && <Alert kind="info">This booking link is disabled. Patients who scan it will see an unavailable message.</Alert>}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <div className="mx-auto w-full max-w-xs">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr.png} alt={`QR code for ${clinic.clinicName}`} className={`w-full rounded-xl border border-line ${qr.enabled ? '' : 'opacity-40'}`} />
          </div>
          <p className="mt-4 break-all rounded-xl bg-slate-50 px-3 py-2.5 text-center text-sm text-ink">{qr.bookingUrl}</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button variant="outline" onClick={() => download(qr.png, `${slug}.png`)}>
              <Download className="h-4 w-4" aria-hidden /> PNG
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                const url = URL.createObjectURL(new Blob([qr.svg], { type: 'image/svg+xml' }));
                download(url, `${slug}.svg`);
                setTimeout(() => URL.revokeObjectURL(url), 2000);
              }}
            >
              <Download className="h-4 w-4" aria-hidden /> SVG
            </Button>
            <Button variant="outline" onClick={copy}>
              <Copy className="h-4 w-4" aria-hidden /> Copy link
            </Button>
            <Button variant="outline" onClick={share}>
              <Share2 className="h-4 w-4" aria-hidden /> Share
            </Button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(waText)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-success px-4 text-sm font-semibold text-white hover:bg-green-700"
            >
              <MessageCircle className="h-4 w-4" aria-hidden /> WhatsApp
            </a>
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer className="h-4 w-4" aria-hidden /> Print poster
            </Button>
          </div>
        </Card>

        <div className="space-y-5">
          <Card className="p-5">
            <h2 className="font-semibold text-secondary">Manage your QR code</h2>
            <p className="mt-1 text-sm text-muted">
              The QR code is permanent and stays valid after you log out. It only contains your public booking link - no personal data.
            </p>
            <div className="mt-4 space-y-2">
              <Button variant="outline" className="w-full" onClick={toggleEnabled} loading={working}>
                <Power className="h-4 w-4" aria-hidden /> {qr.enabled ? 'Disable booking link' : 'Enable booking link'}
              </Button>
              <Button variant="outline" className="w-full text-red-600" onClick={() => setConfirmRegen(true)}>
                <RefreshCw className="h-4 w-4" aria-hidden /> Generate a new QR code
              </Button>
            </div>
          </Card>
        </div>
      </div>

      {/* Print-friendly poster: only this block is printed (see globals.css) */}
      <div id="qr-poster" className="card hidden p-10 text-center print:block">
        <p className="text-sm uppercase tracking-widest text-muted">Scan to get your token</p>
        <h2 className="mt-2 text-4xl font-bold text-secondary">{clinic.clinicName}</h2>
        <p className="mt-1 text-xl text-muted">
          {doctor.fullName} - {doctor.specialization}
        </p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qr.png} alt="" className="mx-auto my-8 w-80" />
        <p className="text-2xl font-semibold text-secondary">Take your token from your phone.</p>
        <p className="mt-2 text-lg text-muted">Track the queue live - no need to wait inside.</p>
        <p className="mt-6 break-all text-sm text-muted">{qr.bookingUrl}</p>
      </div>

      <ConfirmDialog
        open={confirmRegen}
        danger
        loading={working}
        title="Generate a new QR code?"
        message="Your current QR code and booking link will stop working immediately. Any printed copies must be replaced. Only do this if the old code was misused."
        confirmLabel="Generate new code"
        onConfirm={regenerate}
        onCancel={() => setConfirmRegen(false)}
      />
    </div>
  );
}

export default function QrCodePage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <QrPage />
    </Suspense>
  );
}
