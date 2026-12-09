import Link from 'next/link';
import { BarChart3, BellRing, QrCode, Smartphone, Timer, Users } from 'lucide-react';
import { Logo } from '@/components/Logo';

const features = [
  { icon: QrCode, title: 'One permanent QR code', text: 'Print it once. Patients scan it at the clinic or open the link from home to get a token.' },
  { icon: Timer, title: 'Honest waiting time', text: 'Estimated from your real consultation times, not a fixed 5 minutes per patient.' },
  { icon: BellRing, title: 'Live tracking', text: 'Patients see the token being served and get alerted when their turn is close.' },
  { icon: Users, title: 'One queue for everyone', text: 'Online tokens and walk-ins share the same queue, called in order.' },
  { icon: Smartphone, title: 'Built for phones', text: 'Doctors run the whole queue from a phone. Patients need no app.' },
  { icon: BarChart3, title: 'Reports and Excel', text: 'Daily, weekly and monthly numbers with one-click Excel export.' },
];

export default function Home() {
  return (
    <div className="min-h-screen bg-surface">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
        <Logo />
        <nav className="flex items-center gap-2">
          <Link href="/login" className="rounded-xl px-4 py-2 text-sm font-semibold text-ink hover:bg-slate-100">
            Log in
          </Link>
          <Link href="/register" className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark">
            Register clinic
          </Link>
        </nav>
      </header>

      <main>
        <section className="mx-auto max-w-4xl px-4 pb-14 pt-10 text-center sm:pt-16">
          <p className="mb-3 inline-block rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-primary">
            Smart doctor queue management
          </p>
          <h1 className="text-4xl font-bold tracking-tight text-secondary sm:text-5xl">
            Don&apos;t wait for hours at the clinic.
            <br />
            <span className="text-primary">Wait from anywhere.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-muted">
            Patients take a token from home, watch the queue move live and walk in just before their turn. Doctors manage
            the entire day from one simple dashboard.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link href="/register" className="w-full rounded-xl bg-primary px-6 py-3.5 text-base font-semibold text-white hover:bg-primary-dark sm:w-auto">
              Set up your clinic
            </Link>
            <Link href="/login" className="w-full rounded-xl border border-line bg-white px-6 py-3.5 text-base font-semibold text-ink hover:bg-slate-50 sm:w-auto">
              Doctor login
            </Link>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 pb-16">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map(({ icon: Icon, title, text }) => (
              <div key={title} className="card p-5">
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-primary-soft text-primary">
                  <Icon className="h-5 w-5" aria-hidden />
                </div>
                <h3 className="font-semibold text-secondary">{title}</h3>
                <p className="mt-1 text-sm text-muted">{text}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-line py-6 text-center text-sm text-muted">SmartQ - Smart Doctor Queue Management</footer>
    </div>
  );
}
