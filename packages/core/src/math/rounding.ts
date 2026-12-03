export function assertSafeMinorAmount(value: number, label = 'amountMinor'): number {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`${label} must be a safe integer in minor units, received ${value}`);
  }
  return value;
}

// Half-up integer division preserving sign symmetry for financial rounding.
export function divideHalfUp(numerator: number, denominator: number): number {
  assertSafeMinorAmount(numerator, 'numerator');
  if (!Number.isSafeInteger(denominator) || denominator === 0) {
    throw new RangeError('denominator must be a non-zero safe integer');
  }
  const sign = numerator < 0 !== denominator < 0 ? -1 : 1;
  const absNum = Math.abs(numerator);
  const absDen = Math.abs(denominator);
  const quotient = Math.floor(absNum / absDen);
  const remainder = absNum % absDen;
  const rounded = remainder * 2 >= absDen ? quotient + 1 : quotient;
  return rounded === 0 ? 0 : sign * rounded;
}

// Applies integer basis points (10000 bps = 100.00%, 250 bps = 2.50%) using half-up rounding.
export function applyBasisPoints(amountMinor: number, basisPoints: number): number {
  assertSafeMinorAmount(amountMinor, 'amountMinor');
  if (!Number.isSafeInteger(basisPoints) || basisPoints < 0) {
    throw new RangeError('basisPoints must be a non-negative safe integer');
  }
  return divideHalfUp(amountMinor * basisPoints, 10000);
}

// Allocates totalMinor across integer weights so the returned parts sum identically to totalMinor.
export function allocateExactShares(
  totalMinor: number,
  weightsOrCount: number | number[],
): number[] {
  assertSafeMinorAmount(totalMinor, 'totalMinor');

  const weights =
    typeof weightsOrCount === 'number'
      ? Array.from({ length: weightsOrCount }, () => 1)
      : weightsOrCount;

  if (weights.length === 0) {
    throw new RangeError('At least one share weight is required');
  }

  for (const weight of weights) {
    if (!Number.isSafeInteger(weight) || weight < 0) {
      throw new RangeError('Share weights must be non-negative safe integers');
    }
  }

  const totalWeight = weights.reduce((sum, w) => sum + w, 0);
  if (totalWeight <= 0) {
    throw new RangeError('Total share weight must be positive');
  }

  const sign = totalMinor < 0 ? -1 : 1;
  const absTotal = Math.abs(totalMinor);
  const shares = weights.map((weight) => Math.floor((absTotal * weight) / totalWeight));
  let remainder = absTotal - shares.reduce((sum, s) => sum + s, 0);

  for (let i = 0; i < shares.length && remainder > 0; i += 1) {
    if ((weights[i] ?? 0) > 0) {
      shares[i] = (shares[i] ?? 0) + 1;
      remainder -= 1;
    }
  }

  return shares.map((s) => (s === 0 ? 0 : sign * s));
}
