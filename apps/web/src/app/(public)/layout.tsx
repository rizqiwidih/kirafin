import Link from 'next/link';

export default function PublicLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--text-primary)]">
      <header className="border-b border-[var(--border-subtle)] bg-[var(--surface)]">
        <nav className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <Link href="/" className="text-base font-bold tracking-tight">
            Kirafin
          </Link>
          <div className="flex flex-wrap gap-2 text-sm font-semibold">
            <Link
              href="/kalkulator-kpr"
              className="inline-flex min-h-[44px] items-center rounded-[9px] px-3"
            >
              Kalkulator KPR
            </Link>
            <Link
              href="/kalkulator-budget-50-30-20"
              className="inline-flex min-h-[44px] items-center rounded-[9px] px-3"
            >
              Kalkulator 50/30/20
            </Link>
            <Link
              href="/install"
              className="inline-flex min-h-[44px] items-center rounded-[9px] px-3"
            >
              Install
            </Link>
          </div>
        </nav>
      </header>
      {children}
    </div>
  );
}
