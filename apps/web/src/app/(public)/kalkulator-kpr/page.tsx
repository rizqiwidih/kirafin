'use client';

import { computeKpr, formatMoney, parseMoneyInputOrZero } from '@kirafin/core';
import Link from 'next/link';
import { useState } from 'react';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export default function KprCalculatorPage() {
  const [price, setPrice] = useState('850000000');
  const [downPayment, setDownPayment] = useState('170000000');
  const [tenor, setTenor] = useState('20');
  const [fixYears, setFixYears] = useState('3');
  const [fixRate, setFixRate] = useState('3.75');
  const [floatingRate, setFloatingRate] = useState('11');
  const [scheme, setScheme] = useState<'annuity' | 'flat'>('annuity');

  const priceMinor = parseMoneyInputOrZero(price);
  const dpMinor = parseMoneyInputOrZero(downPayment);
  const invalid = [price, downPayment, tenor, fixYears, fixRate, floatingRate].some((value) =>
    /[a-zA-Z]/.test(value),
  );
  const error = invalid ? 'Gunakan angka saja untuk harga, DP, tenor, dan bunga.' : null;
  const fixMonths = (Number.parseInt(fixYears, 10) || 0) * 12;

  const result = computeKpr({
    priceMinor,
    downPaymentMinor: dpMinor,
    tenorYears: Number.parseInt(tenor, 10) || 0,
    scheme,
    fixYears: Number.parseInt(fixYears, 10) || 0,
    fixRateBps: Math.round((Number.parseFloat(fixRate) || 0) * 100),
    floatingRateBps: Math.round((Number.parseFloat(floatingRate) || 0) * 100),
    startDate: new Date().toISOString().slice(0, 10),
  });

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-8">
      <h1 className="text-2xl font-bold tracking-tight">Kalkulator KPR</h1>
      <p className="text-sm text-[var(--text-secondary)]">
        Hitung cicilan dan total pembayaran. Angka bank bisa berbeda sedikit karena pembulatan.
      </p>

      <section className="grid gap-3 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-xs font-semibold">
          Harga properti
          <input
            type="text"
            inputMode="numeric"
            value={price}
            onChange={(event) => setPrice(event.target.value)}
            className="min-h-[44px] rounded-[14px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm font-normal"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold">
          Uang muka
          <input
            type="text"
            inputMode="numeric"
            value={downPayment}
            onChange={(event) => setDownPayment(event.target.value)}
            className="min-h-[44px] rounded-[14px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm font-normal"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold">
          Tenor (tahun)
          <input
            type="number"
            min={1}
            max={30}
            value={tenor}
            onChange={(event) => setTenor(event.target.value)}
            className="min-h-[44px] rounded-[14px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm font-normal"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold">
          Skema
          <select
            value={scheme}
            onChange={(event) => setScheme(event.target.value as 'annuity' | 'flat')}
            className="min-h-[44px] rounded-[14px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm font-normal"
          >
            <option value="annuity">Anuitas</option>
            <option value="flat">Flat</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold">
          Bunga tetap (% per tahun)
          <input
            type="text"
            inputMode="decimal"
            value={fixRate}
            onChange={(event) => setFixRate(event.target.value)}
            className="min-h-[44px] rounded-[14px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm font-normal"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold">
          Masa tetap (tahun)
          <input
            type="number"
            min={0}
            max={30}
            value={fixYears}
            onChange={(event) => setFixYears(event.target.value)}
            className="min-h-[44px] rounded-[14px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm font-normal"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold">
          Bunga mengambang (% per tahun)
          <input
            type="text"
            inputMode="decimal"
            value={floatingRate}
            onChange={(event) => setFloatingRate(event.target.value)}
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
          <span className="text-sm text-[var(--text-secondary)]">Cicilan mulai bulan 1</span>
          <span className="text-xl font-bold">
            {formatMoney(result.firstInstallmentMinor, 'IDR')}
          </span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-[var(--text-secondary)]">
            Naik mulai bulan {result.firstInstallmentMinor ? fixMonths + 1 : 1}
          </span>
          <span className="text-xl font-bold">
            {formatMoney(result.installmentAfterFixMinor, 'IDR')}
          </span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-[var(--text-secondary)]">Pokok pinjaman</span>
          <span className="font-semibold">{formatMoney(result.principalMinor, 'IDR')}</span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-[var(--text-secondary)]">Total bunga</span>
          <span className="font-semibold">{formatMoney(result.totalInterestMinor, 'IDR')}</span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-[var(--text-secondary)]">Total dibayar</span>
          <span className="font-semibold">{formatMoney(result.totalPaymentMinor, 'IDR')}</span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-[var(--text-secondary)]">Lunas</span>
          <span className="font-semibold">
            {MONTHS[result.payoffMonth - 1]} {result.payoffYear}
          </span>
        </div>
      </section>

      <p className="text-sm text-[var(--text-secondary)]">
        Lihat juga{' '}
        <Link href="/kalkulator-budget-50-30-20" className="font-semibold underline">
          kalkulator 50/30/20
        </Link>
        .
      </p>
    </main>
  );
}
