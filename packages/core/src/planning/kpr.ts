export interface KprInput {
  readonly priceMinor: number;
  readonly downPaymentMinor: number;
  readonly tenorYears: number;
  readonly scheme: 'annuity' | 'flat';
  readonly fixYears: number;
  readonly fixRateBps: number;
  readonly floatingRateBps: number;
  readonly startDate?: string;
}

export interface KprResult {
  readonly firstInstallmentMinor: number;
  readonly installmentAfterFixMinor: number;
  readonly principalMinor: number;
  readonly totalInterestMinor: number;
  readonly totalPaymentMinor: number;
  readonly payoffYear: number;
  readonly payoffMonth: number;
}

function roundHalfUp(value: number): number {
  return Math.floor(value + 0.5);
}

function annuityPayment(principal: number, monthlyRate: number, months: number): number {
  if (months <= 0) return 0;
  if (monthlyRate === 0) return principal / months;
  const growth = (1 + monthlyRate) ** months;
  return (principal * monthlyRate * growth) / (growth - 1);
}

function remainingAfter(
  principal: number,
  monthlyRate: number,
  payment: number,
  months: number,
): number {
  if (monthlyRate === 0) return principal - payment * months;
  const growth = (1 + monthlyRate) ** months;
  return principal * growth - payment * ((growth - 1) / monthlyRate);
}

export function computeKpr(input: KprInput): KprResult {
  const principalMinor = input.priceMinor - input.downPaymentMinor;
  const totalMonths = Math.max(0, input.tenorYears * 12);
  const fixMonths = Math.min(Math.max(0, input.fixYears * 12), totalMonths);
  const base = input.startDate ?? new Date().toISOString().slice(0, 10);
  const start = new Date(`${base}T00:00:00Z`);
  const startMonthIndex = Number.isNaN(start.getTime())
    ? 0
    : start.getUTCFullYear() * 12 + start.getUTCMonth();
  const payoffMonthIndex = startMonthIndex + totalMonths;
  const payoffYear = Math.floor(payoffMonthIndex / 12);
  const payoffMonth = (payoffMonthIndex % 12) + 1;

  if (principalMinor <= 0 || totalMonths === 0) {
    return {
      firstInstallmentMinor: 0,
      installmentAfterFixMinor: 0,
      principalMinor: Math.max(0, principalMinor),
      totalInterestMinor: 0,
      totalPaymentMinor: 0,
      payoffYear,
      payoffMonth,
    };
  }

  let firstPayment: number;
  let afterFixPayment: number;
  let totalPayment: number;

  if (input.scheme === 'flat') {
    const totalInterest = principalMinor * (input.fixRateBps / 10_000) * input.tenorYears;
    const monthlyPrincipal = principalMinor / totalMonths;
    const monthlyInterest = totalInterest / totalMonths;
    firstPayment = monthlyPrincipal + monthlyInterest;
    afterFixPayment = firstPayment;
    totalPayment = principalMinor + totalInterest;
  } else {
    const fixRate = input.fixRateBps / 10_000 / 12;
    firstPayment = annuityPayment(principalMinor, fixRate, totalMonths);
    const remaining =
      fixMonths >= totalMonths
        ? 0
        : remainingAfter(principalMinor, fixRate, firstPayment, fixMonths);
    const floatRate = input.floatingRateBps / 10_000 / 12;
    afterFixPayment =
      fixMonths >= totalMonths ? 0 : annuityPayment(remaining, floatRate, totalMonths - fixMonths);
    totalPayment =
      firstPayment * fixMonths + afterFixPayment * Math.max(0, totalMonths - fixMonths);
  }

  return {
    firstInstallmentMinor: roundHalfUp(firstPayment),
    installmentAfterFixMinor: roundHalfUp(afterFixPayment),
    principalMinor,
    totalInterestMinor: roundHalfUp(totalPayment - principalMinor),
    totalPaymentMinor: roundHalfUp(totalPayment),
    payoffYear,
    payoffMonth,
  };
}
