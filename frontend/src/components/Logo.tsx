import { Stethoscope } from 'lucide-react';
import Link from 'next/link';

export function Logo({ href = '/', light }: { href?: string; light?: boolean }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-white">
        <Stethoscope className="h-5 w-5" aria-hidden />
      </span>
      <span className={`text-xl font-bold tracking-tight ${light ? 'text-white' : 'text-secondary'}`}>
        Smart<span className="text-primary">Q</span>
      </span>
    </Link>
  );
}
