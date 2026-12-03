import type { AssetClass } from '../types/domain';

export interface InvestmentHoldingInput {
  readonly id: string;
  readonly assetClass: AssetClass;
  readonly symbol: string;
  readonly displayName: string;
  readonly quantity: number;
  readonly avgBuyPriceMinor: number;
  readonly manualPriceMinor: number | null;
  readonly currencyCode: string;
}

export interface HoldingValuation {
  readonly holdingId: string;
  readonly assetClass: AssetClass;
  readonly symbol: string;
  readonly displayName: string;
  readonly quantity: number;
  readonly unitPriceMinor: number;
  readonly priceSource: 'manual_override' | 'live_api' | 'cost_basis_fallback';
  readonly costBasisMinor: number;
  readonly marketValueMinor: number;
  readonly unrealizedPnlMinor: number;
  readonly unrealizedPnlBps: number;
}

export interface PortfolioValuationSummary {
  readonly holdings: readonly HoldingValuation[];
  readonly totalCostBasisMinor: number;
  readonly totalMarketValueMinor: number;
  readonly totalUnrealizedPnlMinor: number;
  readonly totalUnrealizedPnlBps: number;
  readonly allocationByClassMinor: Record<AssetClass, number>;
}

export function resolveHoldingUnitPrice(params: {
  readonly holding: InvestmentHoldingInput;
  readonly apiRateMinor: number | null | undefined;
}): { unitPriceMinor: number; source: 'manual_override' | 'live_api' | 'cost_basis_fallback' } {
  if (params.holding.manualPriceMinor !== null && params.holding.manualPriceMinor >= 0) {
    return { unitPriceMinor: params.holding.manualPriceMinor, source: 'manual_override' };
  }
  if (typeof params.apiRateMinor === 'number' && params.apiRateMinor > 0) {
    return { unitPriceMinor: Math.round(params.apiRateMinor), source: 'live_api' };
  }
  return { unitPriceMinor: params.holding.avgBuyPriceMinor, source: 'cost_basis_fallback' };
}

export function evaluateInvestmentPortfolio(
  holdings: readonly InvestmentHoldingInput[],
  apiRatesBySymbol: Readonly<Record<string, number>>,
): PortfolioValuationSummary {
  const allocationByClassMinor: Record<AssetClass, number> = {
    gold: 0,
    silver: 0,
    stock: 0,
    etf: 0,
    mutual_fund: 0,
    bond: 0,
    crypto: 0,
    forex: 0,
  };

  let totalCostBasisMinor = 0;
  let totalMarketValueMinor = 0;

  const evaluated: HoldingValuation[] = holdings.map((holding) => {
    const apiRate =
      apiRatesBySymbol[holding.symbol.toUpperCase()] ?? apiRatesBySymbol[holding.symbol];
    const resolved = resolveHoldingUnitPrice({ holding, apiRateMinor: apiRate });
    const costBasisMinor = Math.round(holding.quantity * holding.avgBuyPriceMinor);
    const marketValueMinor = Math.round(holding.quantity * resolved.unitPriceMinor);
    const unrealizedPnlMinor = marketValueMinor - costBasisMinor;
    const unrealizedPnlBps =
      costBasisMinor > 0 ? Math.round((unrealizedPnlMinor * 10_000) / costBasisMinor) : 0;

    totalCostBasisMinor += costBasisMinor;
    totalMarketValueMinor += marketValueMinor;
    allocationByClassMinor[holding.assetClass] += marketValueMinor;

    return {
      holdingId: holding.id,
      assetClass: holding.assetClass,
      symbol: holding.symbol,
      displayName: holding.displayName,
      quantity: holding.quantity,
      unitPriceMinor: resolved.unitPriceMinor,
      priceSource: resolved.source,
      costBasisMinor,
      marketValueMinor,
      unrealizedPnlMinor,
      unrealizedPnlBps,
    };
  });

  const totalUnrealizedPnlMinor = totalMarketValueMinor - totalCostBasisMinor;
  const totalUnrealizedPnlBps =
    totalCostBasisMinor > 0
      ? Math.round((totalUnrealizedPnlMinor * 10_000) / totalCostBasisMinor)
      : 0;

  return {
    holdings: evaluated,
    totalCostBasisMinor,
    totalMarketValueMinor,
    totalUnrealizedPnlMinor,
    totalUnrealizedPnlBps,
    allocationByClassMinor,
  };
}
