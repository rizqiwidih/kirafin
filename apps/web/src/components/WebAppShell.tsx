'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { ensureWebUserDataOwner } from '../lib/authSession';
import { createWebBrowserSupabaseClient } from '../lib/supabase/client';

interface NavGroup {
  readonly label: string;
  readonly items: ReadonlyArray<{
    readonly href: string;
    readonly label: string;
    readonly shortLabel: string;
  }>;
}

const NAV_GROUPS: readonly NavGroup[] = [
  {
    label: 'Money',
    items: [
      { href: '/', label: 'Home', shortLabel: 'HM' },
      { href: '/transactions', label: 'Transactions', shortLabel: 'TX' },
      { href: '/wallets', label: 'Wallets & Cards', shortLabel: 'WL' },
      { href: '/budget', label: 'Budget & Cycle', shortLabel: 'BG' },
      { href: '/investments', label: 'Investments', shortLabel: 'IV' },
    ],
  },
  {
    label: 'Planning',
    items: [
      { href: '/reports', label: 'Reports & Score', shortLabel: 'RP' },
      { href: '/planning', label: 'Planning & Goals', shortLabel: 'PL' },
    ],
  },
  {
    label: 'Tools',
    items: [
      { href: '/quick-add', label: 'Quick Capture', shortLabel: '+Q' },
      { href: '/ai', label: 'Ask Kira AI', shortLabel: 'KR' },
      { href: '/import-export', label: 'Import & Export', shortLabel: 'IO' },
      { href: '/workspaces', label: 'Workspaces', shortLabel: 'WS' },
      { href: '/wallets/statement', label: 'Card Statement', shortLabel: 'CS' },
      { href: '/reports/streak', label: 'Streak', shortLabel: 'ST' },
      { href: '/profile', label: 'Profile', shortLabel: 'PR' },
      { href: '/settings/categories', label: 'Categories', shortLabel: 'CT' },
      { href: '/settings/ai', label: 'AI Settings', shortLabel: 'AI' },
      { href: '/settings/language-tone', label: 'Language & Tone', shortLabel: 'LN' },
    ],
  },
];

const STANDALONE_PREFIXES = [
  '/login',
  '/register',
  '/auth/',
  '/join/',
  '/kalkulator-kpr',
  '/kalkulator-budget-50-30-20',
  '/install',
  '/delete-account',
  '/privacy',
  '/terms',
] as const;

export function WebAppShell({ children }: { readonly children: ReactNode }) {
  const pathname = usePathname();
  const [sidebarExpanded, setSidebarExpanded] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const drawerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const saved = window.localStorage.getItem('kirafin-web-theme');
    const resolved = saved === 'light' ? 'light' : 'dark';
    setTheme(resolved);
    document.documentElement.setAttribute('data-theme', resolved);
  }, []);

  // OAuth returns through the server callback route; reconcile the local Dexie
  // owner here so a different signed-in account never reuses stale tables.
  useEffect(() => {
    let active = true;
    async function ensureOwner() {
      const client = createWebBrowserSupabaseClient();
      if (!client) return;
      const { data } = await client.auth.getUser();
      if (active && data.user) {
        await ensureWebUserDataOwner(data.user.id);
      }
    }
    void ensureOwner().catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Trap keyboard focus inside mobile/tablet drawer and close cleanly on Escape.
  useEffect(() => {
    if (!drawerOpen) return;
    const container = drawerRef.current;
    const prevFocus = document.activeElement as HTMLElement | null;

    const getFocusable = (): HTMLElement[] => {
      if (!container) return [];
      return Array.from(
        container.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      );
    };

    const first = getFocusable()[0];
    first?.focus();

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        setDrawerOpen(false);
        menuButtonRef.current?.focus();
        return;
      }
      if (e.key !== 'Tab') return;
      const focusable = getFocusable();
      if (focusable.length === 0) return;
      const head = focusable[0];
      const tail = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === head) {
        e.preventDefault();
        tail?.focus();
      } else if (!e.shiftKey && document.activeElement === tail) {
        e.preventDefault();
        head?.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (prevFocus && document.contains(prevFocus)) {
        prevFocus.focus();
      }
    };
  }, [drawerOpen]);

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.setAttribute('data-theme', next);
    window.localStorage.setItem('kirafin-web-theme', next);
  }

  const isStandalone = STANDALONE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  if (isStandalone) {
    return (
      <main id="main-content" tabIndex={-1}>
        {children}
      </main>
    );
  }

  return (
    <div className="flex min-h-dvh bg-[var(--bg)] text-[var(--text-primary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-[16px] focus:bg-[var(--accent)] focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-[var(--on-accent)]"
      >
        Skip to main content
      </a>

      <aside
        aria-label="Primary sidebar"
        className={`hidden shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--surface)] lg:flex ${
          sidebarExpanded ? 'w-[240px]' : 'w-[72px]'
        }`}
      >
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] p-3">
          {sidebarExpanded ? (
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center px-2 text-lg font-bold tracking-tight"
            >
              Kirafin
            </Link>
          ) : null}
          <button
            type="button"
            aria-expanded={sidebarExpanded}
            aria-label={sidebarExpanded ? 'Collapse sidebar' : 'Expand sidebar'}
            onClick={() => setSidebarExpanded((prev) => !prev)}
            className="min-h-[44px] min-w-[44px] rounded-[16px] border border-[var(--border-control)] bg-[var(--surface-elevated)] px-2 text-xs font-bold text-[var(--text-primary)] hover:opacity-90"
          >
            {sidebarExpanded ? '<<' : '>>'}
          </button>
        </div>

        <div className="p-3">
          <Link
            href="/quick-add"
            aria-label="Log Transaction"
            className="flex min-h-[44px] items-center justify-center rounded-[16px] bg-[var(--accent)] px-3 text-sm font-bold text-[var(--on-accent)] hover:opacity-90"
          >
            {sidebarExpanded ? '+ Log Transaction' : '+'}
          </Link>
        </div>

        <nav aria-label="Workspace sections" className="flex-1 overflow-y-auto px-2 pb-4">
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="mb-4">
              {sidebarExpanded ? (
                <p className="px-3 pb-1 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  {group.label}
                </p>
              ) : null}
              <ul className="flex flex-col gap-1">
                {group.items.map((item) => {
                  const active = pathname === item.href;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-label={item.label}
                        aria-current={active ? 'page' : undefined}
                        className={`flex min-h-[44px] items-center rounded-[16px] px-3 text-sm font-semibold ${
                          active
                            ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                            : 'text-[var(--text-primary)] hover:bg-[var(--surface-elevated)]'
                        } ${sidebarExpanded ? 'justify-start' : 'justify-center px-1'}`}
                      >
                        {sidebarExpanded ? item.label : item.shortLabel}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="border-t border-[var(--border-subtle)] p-3">
          <button
            type="button"
            onClick={toggleTheme}
            aria-pressed={theme === 'light'}
            aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="w-full min-h-[44px] rounded-[16px] border border-[var(--border-control)] bg-[var(--surface-elevated)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:opacity-90"
          >
            {sidebarExpanded
              ? theme === 'dark'
                ? 'Switch to Light'
                : 'Switch to Dark'
              : theme === 'dark'
                ? 'LT'
                : 'DK'}
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--surface)] px-5 py-2 lg:hidden">
          <div className="flex items-center gap-2">
            <button
              ref={menuButtonRef}
              type="button"
              aria-expanded={drawerOpen}
              aria-controls="web-mobile-drawer"
              onClick={() => setDrawerOpen(true)}
              className="min-h-[44px] min-w-[44px] rounded-[16px] border border-[var(--border-control)] bg-[var(--surface-elevated)] px-3 text-sm font-semibold text-[var(--text-primary)]"
            >
              Menu
            </button>
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center text-base font-bold tracking-tight"
            >
              Kirafin
            </Link>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/quick-add"
              className="inline-flex min-h-[44px] items-center rounded-[16px] bg-[var(--accent)] px-3 text-sm font-bold text-[var(--on-accent)]"
            >
              + Add
            </Link>
            <button
              type="button"
              onClick={toggleTheme}
              aria-pressed={theme === 'light'}
              className="min-h-[44px] min-w-[44px] rounded-[16px] border border-[var(--border-control)] bg-[var(--surface-elevated)] px-3 text-xs font-semibold text-[var(--text-primary)]"
            >
              {theme === 'dark' ? 'Light' : 'Dark'}
            </button>
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 pb-20 sm:pb-4">
          {children}
        </main>

        <nav
          aria-label="Mobile quick navigation"
          className="fixed inset-x-0 bottom-0 z-30 flex h-16 items-center justify-around border-t border-[var(--border-subtle)] bg-[var(--surface)] px-2 sm:hidden"
        >
          {[
            { href: '/', label: 'Home' },
            { href: '/transactions', label: 'Transactions' },
            { href: '/quick-add', label: '+ Add', accent: true },
            { href: '/budget', label: 'Budget' },
            { href: '/wallets', label: 'Wallets' },
          ].map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[16px] px-2 text-xs font-bold ${
                  item.accent
                    ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                    : active
                      ? 'bg-[var(--surface-elevated)] text-[var(--accent-text)]'
                      : 'text-[var(--text-secondary)]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>

      {drawerOpen ? (
        <div
          className="fixed inset-0 z-50 flex bg-black/60 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            ref={drawerRef}
            id="web-mobile-drawer"
            className="flex h-full w-72 max-w-[85vw] flex-col border-r border-[var(--border-subtle)] bg-[var(--surface)] p-5"
          >
            <div className="mb-4 flex items-center justify-between">
              <span className="text-lg font-bold">Kirafin Menu</span>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setDrawerOpen(false)}
                className="min-h-[44px] min-w-[44px] rounded-[16px] border border-[var(--border-control)] px-3 text-sm font-semibold"
              >
                Close
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              {NAV_GROUPS.map((group) => (
                <div key={group.label} className="mb-4">
                  <p className="px-2 pb-1 text-xs font-bold uppercase text-[var(--text-muted)]">
                    {group.label}
                  </p>
                  <ul className="flex flex-col gap-1">
                    {group.items.map((item) => {
                      const active = pathname === item.href;
                      return (
                        <li key={item.href}>
                          <Link
                            href={item.href}
                            aria-current={active ? 'page' : undefined}
                            onClick={() => setDrawerOpen(false)}
                            className={`flex min-h-[44px] items-center rounded-[16px] px-3 text-sm font-semibold ${
                              active
                                ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                                : 'text-[var(--text-primary)] hover:bg-[var(--surface-elevated)]'
                            }`}
                          >
                            {item.label}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </div>
          <button
            type="button"
            aria-label="Dismiss menu backdrop"
            className="flex-1 cursor-pointer bg-transparent"
            onClick={() => setDrawerOpen(false)}
          />
        </div>
      ) : null}
    </div>
  );
}
