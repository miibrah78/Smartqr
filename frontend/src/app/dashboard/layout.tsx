'use client';

import { BarChart3, ClipboardList, LayoutDashboard, LogOut, Menu, QrCode, Settings, UserCircle, Users, WifiOff } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ReactNode, useState } from 'react';
import { DashboardProvider, useDashboard } from '@/components/dashboard/DashboardProvider';
import { Logo } from '@/components/Logo';
import { Badge } from '@/components/ui';
import { QUEUE_STATUS_CLASS, QUEUE_STATUS_LABEL, cn } from '@/lib/format';

const NAV = [
  { href: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { href: '/dashboard/queue', label: 'Queue', icon: ClipboardList },
  { href: '/dashboard/patients', label: 'Patients', icon: Users },
  { href: '/dashboard/reports', label: 'Reports', icon: BarChart3 },
  { href: '/dashboard/qr-code', label: 'QR Code', icon: QrCode },
  { href: '/dashboard/settings', label: 'Settings', icon: Settings },
  { href: '/dashboard/profile', label: 'Profile', icon: UserCircle },
];
const MOBILE_NAV = NAV.slice(0, 5);

function isActive(pathname: string, href: string) {
  return href === '/dashboard' ? pathname === href : pathname.startsWith(href);
}

function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { profile, queue, logout, socketConnected } = useDashboard();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-surface lg:pl-64">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-line bg-white p-4 lg:flex">
        <div className="px-2 py-2">
          <Logo href="/dashboard" />
        </div>
        <nav className="mt-6 flex-1 space-y-1">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={cn(
                'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium',
                isActive(pathname, href) ? 'bg-primary-soft text-primary' : 'text-ink hover:bg-slate-100'
              )}
            >
              <Icon className="h-5 w-5" aria-hidden /> {label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-line pt-3">
          <p className="truncate px-2 text-sm font-semibold text-secondary">{profile.doctor.fullName}</p>
          <p className="truncate px-2 text-xs text-muted">{profile.clinic.clinicName}</p>
          <button onClick={logout} className="mt-2 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50">
            <LogOut className="h-5 w-5" aria-hidden /> Log out
          </button>
        </div>
      </aside>

      {/* Top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-white/95 px-4 py-3 backdrop-blur">
        <div className="lg:hidden">
          <Logo href="/dashboard" />
        </div>
        <div className="hidden text-sm text-muted lg:block">
          <span className="font-semibold text-secondary">{profile.clinic.clinicName}</span>
        </div>
        <div className="flex items-center gap-2">
          {!socketConnected && (
            <span className="flex items-center gap-1 text-xs font-medium text-amber-700">
              <WifiOff className="h-4 w-4" aria-hidden /> Reconnecting
            </span>
          )}
          {queue && <Badge className={QUEUE_STATUS_CLASS[queue.session.queueStatus]}>Queue: {QUEUE_STATUS_LABEL[queue.session.queueStatus]}</Badge>}
          <div className="relative lg:hidden">
            <button onClick={() => setMenuOpen((o) => !o)} className="rounded-lg p-2 text-ink hover:bg-slate-100" aria-label="Menu">
              <Menu className="h-5 w-5" />
            </button>
            {menuOpen && (
              <div className="absolute right-0 mt-2 w-48 rounded-xl border border-line bg-white p-1 shadow-lg" onClick={() => setMenuOpen(false)}>
                <Link href="/dashboard/settings" className="block rounded-lg px-3 py-2 text-sm hover:bg-slate-100">
                  Settings
                </Link>
                <Link href="/dashboard/profile" className="block rounded-lg px-3 py-2 text-sm hover:bg-slate-100">
                  Profile
                </Link>
                <button onClick={logout} className="block w-full rounded-lg px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50">
                  Log out
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-28 pt-5 lg:pb-10">{children}</main>

      {/* Mobile bottom navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-white lg:hidden">
        {MOBILE_NAV.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className={cn('flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium', isActive(pathname, href) ? 'text-primary' : 'text-muted')}
          >
            <Icon className="h-5 w-5" aria-hidden />
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardProvider>
      <Shell>{children}</Shell>
    </DashboardProvider>
  );
}
