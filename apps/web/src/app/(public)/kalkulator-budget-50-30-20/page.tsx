'use client';

import { computeBudgetSplit, formatMoney, parseMoneyInputOrZero } from '@kirafin/core';
import Link from 'next/link';
import { useState } from 'react';

export default function BudgetCalculatorPage() {
  const [income, setIncome] = useState('8000000');
  const [payday, setPayday] = useState('25');

  const error = /[a-zA-Z]/.test(income) ? 'Gunakan angka saja untuk penghasilan.' : null;

  const result = computeBudgetSplit({
    incomeMinor: parseMoneyInputOrZero(income),
    paydayDay: Math.min(31, Math.max(1, Number.parseInt(payday, 10) || 1)),
    today: new Date().toISOString().slice(0, 10),
  });

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-8">
      <h1 className="text-2xl font-bold tracking-tight">Kalkulator 50/30/20</h1>
      <p className="text-sm text-[var(--text-secondary)]">
        Bagi penghasilan bulanan menjadi kebutuhan, keinginan, dan tabungan. Anggaran harian memakai
        sisa hari sampai gajian berikutnya.
      </p>

      <section className="grid gap-3 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-xs font-semibold">
          Penghasilan bulanan
          <input
            type="text"
            inputMode="numeric"
            value={income}
            onChange={(event) => setIncome(event.target.value)}
            className="min-h-[44px] rounded-[14px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm font-normal"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold">
          Tanggal gajian
          <input
            type="number"
            min={1}
            max={31}
            value={payday}
            onChange={(event) => setPayday(event.target.value)}
            className="min-h-[44px] rounded-[14px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm font-normal"
          />
        </label>
      </section>

      {error ? (
        <p role="alert" className="text-sm text-[var(--danger)]">
          {error}
        </p>
      ) : null}

      <section className="flex flex-col gap-2 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5">
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-[var(--text-secondary)]">Kebutuhan (50%)</span>
          <span className="text-xl font-bold">{formatMoney(result.needsMinor, 'IDR')}</span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-[var(--text-secondary)]">Keinginan (30%)</span>
          <span className="text-xl font-bold">{formatMoney(result.wantsMinor, 'IDR')}</span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-[var(--text-secondary)]">Tabungan (20%)</span>
          <span className="text-xl font-bold">{formatMoney(result.savingsMinor, 'IDR')}</span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-[var(--text-secondary)]">Aman dibelanjakan per hari</span>
          <span className="text-xl font-bold">{formatMoney(result.dailySafeMinor, 'IDR')}</span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-[var(--text-secondary)]">Hari sampai gajian</span>
          <span className="font-semibold">{result.daysUntilPayday} hari</span>
        </div>
      </section>

      <p className="text-sm text-[var(--text-secondary)]">
        Lihat juga{' '}
        <Link href="/kalkulator-kpr" className="font-semibold underline">
          kalkulator KPR
        </Link>
        .
      </p>
    </main>
  );
}
