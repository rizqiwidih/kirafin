'use client';

import { formatDynamicCopy, type Locale, type TonePersona } from '@kirafin/core';
import Link from 'next/link';
import { useState } from 'react';

const PERSONAS: ReadonlyArray<{ id: TonePersona; labelEn: string; labelId: string }> = [
  { id: 'silly', labelEn: 'Silly', labelId: 'Konyol' },
  { id: 'professional', labelEn: 'Professional', labelId: 'Profesional' },
  { id: 'formal_brief', labelEn: 'Brief Formal', labelId: 'Singkat Formal' },
  { id: 'casual_friendly', labelEn: 'Casual Friendly', labelId: 'Santai Akrab' },
  { id: 'toxic', labelEn: 'Toxic Roast', labelId: 'Toxic' },
];

export default function WebLanguageTonePage() {
  const [locale, setLocale] = useState<Locale>('id');
  const [tone, setTone] = useState<TonePersona>('casual_friendly');

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--text-primary)]">
      <header className="border-b border-[var(--border-subtle)] bg-[var(--surface)]">
        <div className="mx-auto flex max-w-[960px] items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <h1 className="text-lg font-bold">Language & Tone Preview</h1>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center rounded-[8px] border border-[var(--border-control)] bg-[var(--surface-elevated)] px-3 text-sm font-semibold"
          >
            Dashboard
          </Link>
        </div>
      </header>
      <main className="mx-auto flex max-w-[960px] flex-col gap-5 px-4 py-6 sm:px-6">
        <section className="flex flex-col gap-3 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5">
          <h2 className="text-sm font-bold uppercase text-[var(--text-muted)]">Language</h2>
          <div className="flex gap-2">
            {(['id', 'en'] as const).map((loc) => (
              <button
                key={loc}
                type="button"
                onClick={() => setLocale(loc)}
                className={`min-h-[44px] cursor-pointer rounded-[8px] border px-4 text-sm font-semibold ${
                  locale === loc
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]'
                    : 'border-[var(--border-control)] bg-[var(--surface-elevated)]'
                }`}
              >
                {loc === 'id' ? 'Bahasa Indonesia (ID)' : 'English (EN)'}
              </button>
            ))}
          </div>

          <h2 className="mt-2 text-sm font-bold uppercase text-[var(--text-muted)]">Persona</h2>
          <div className="flex flex-wrap gap-2">
            {PERSONAS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setTone(p.id)}
                className={`min-h-[44px] cursor-pointer rounded-[8px] border px-4 text-sm font-semibold ${
                  tone === p.id
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]'
                    : 'border-[var(--border-control)] bg-[var(--surface-elevated)]'
                }`}
              >
                {locale === 'id' ? p.labelId : p.labelEn}
              </button>
            ))}
          </div>
        </section>

        <section className="flex flex-col gap-3 rounded-[14px] border border-[var(--accent)] bg-[var(--surface)] p-5">
          <h2 className="text-base font-bold">Live Preview</h2>
          <p className="text-sm text-[var(--positive)]">
            {formatDynamicCopy('safe_to_spend_on_track', {
              locale,
              tone,
              params: { amount: 'Rp85.000' },
            })}
          </p>
          <p className="text-sm text-[var(--warning)]">
            {formatDynamicCopy('budget_warning_80', {
              locale,
              tone,
              params: { category: locale === 'id' ? 'Kopi' : 'Coffee', pct: 85 },
            })}
          </p>
          <p className="text-sm text-[var(--text-secondary)]">
            {formatDynamicCopy('error_ai_offline', { locale, tone })}
          </p>
        </section>
      </main>
    </div>
  );
}
