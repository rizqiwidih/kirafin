import { mobileRepository } from '../db/repository';
import { getMobileSupabase } from './supabase';

const TROY_OUNCE_IN_GRAMS = 31.1034768;
const CACHE_TTL_MS = 30 * 60 * 1000;

export const DEFAULT_TICKER_SYMBOLS = [
  'GOLD:XAU_IDR_GRAM',
  'FX:USD_IDR',
  'FX:SGD_IDR',
  'FX:JPY_IDR',
  'FX:EUR_IDR',
  'FX:AUD_IDR',
  'SILVER:XAG_IDR_GRAM',
  'CRYPTO:BTC_IDR',
] as const;

interface SavedRateRow {
  symbol: string;
  rate: number;
  source: string;
  fetchedAt: string;
}

async function fetchDirectFreeMarketRates(): Promise<SavedRateRow[]> {
  const nowIso = new Date().toISOString();
  const collected: SavedRateRow[] = [];

  const [fxRes, cgRes] = await Promise.all([
    fetch('https://open.er-api.com/v6/latest/USD')
      .then(async (res) =>
        res.ok ? ((await res.json()) as { rates?: Record<string, number> }) : null,
      )
      .catch(() => null),
    fetch(
      'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,pax-gold,kinesis-silver&vs_currencies=idr',
    )
      .then(async (res) =>
        res.ok ? ((await res.json()) as Record<string, { idr?: number }>) : null,
      )
      .catch(() => null),
  ]);

  const usdIdr = fxRes?.rates?.IDR;
  if (typeof usdIdr === 'number' && Number.isFinite(usdIdr) && usdIdr > 0) {
    collected.push({
      symbol: 'FX:USD_IDR',
      rate: usdIdr,
      source: 'open.er-api',
      fetchedAt: nowIso,
    });
    for (const code of ['SGD', 'JPY', 'EUR', 'AUD', 'KRW', 'CNY', 'MYR'] as const) {
      const perUsd = fxRes?.rates?.[code];
      if (typeof perUsd === 'number' && Number.isFinite(perUsd) && perUsd > 0) {
        collected.push({
          symbol: `FX:${code}_IDR`,
          rate: usdIdr / perUsd,
          source: 'open.er-api',
          fetchedAt: nowIso,
        });
      }
    }
  }

  const paxGoldIdr = cgRes?.['pax-gold']?.idr;
  if (typeof paxGoldIdr === 'number' && Number.isFinite(paxGoldIdr) && paxGoldIdr > 0) {
    collected.push({
      symbol: 'GOLD:XAU_IDR_GRAM',
      rate: paxGoldIdr / TROY_OUNCE_IN_GRAMS,
      source: 'coingecko-paxg',
      fetchedAt: nowIso,
    });
  }

  const silverIdr = cgRes?.['kinesis-silver']?.idr;
  if (typeof silverIdr === 'number' && Number.isFinite(silverIdr) && silverIdr > 0) {
    collected.push({
      symbol: 'SILVER:XAG_IDR_GRAM',
      rate: silverIdr / TROY_OUNCE_IN_GRAMS,
      source: 'coingecko-kag',
      fetchedAt: nowIso,
    });
  }

  const btcIdr = cgRes?.bitcoin?.idr;
  if (typeof btcIdr === 'number' && Number.isFinite(btcIdr) && btcIdr > 0) {
    collected.push({
      symbol: 'CRYPTO:BTC_IDR',
      rate: btcIdr,
      source: 'coingecko',
      fetchedAt: nowIso,
    });
  }

  const ethIdr = cgRes?.ethereum?.idr;
  if (typeof ethIdr === 'number' && Number.isFinite(ethIdr) && ethIdr > 0) {
    collected.push({
      symbol: 'CRYPTO:ETH_IDR',
      rate: ethIdr,
      source: 'coingecko',
      fetchedAt: nowIso,
    });
  }

  return collected;
}

export async function refreshFreeMarketRatesIfStale(options?: {
  readonly force?: boolean;
  readonly extraSymbols?: readonly string[];
}): Promise<{ readonly refreshed: boolean; readonly rateCount: number }> {
  const existing = mobileRepository.listMarketRates();
  const latestAt = mobileRepository.getLatestMarketRateFetchedAt();
  const isFresh =
    latestAt !== null &&
    Date.now() - Date.parse(latestAt) < CACHE_TTL_MS &&
    typeof existing['FX:USD_IDR'] === 'number' &&
    typeof existing['GOLD:XAU_IDR_GRAM'] === 'number';

  if (!options?.force && isFresh) {
    return { refreshed: false, rateCount: Object.keys(existing).length };
  }

  const collectedMap = new Map<string, SavedRateRow>();
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  const client = getMobileSupabase();

  if (client && url && anonKey && !url.includes('your-project-ref')) {
    try {
      const { data: sessionData } = await client.auth.getSession();
      const token = sessionData.session?.access_token;
      if (token) {
        const symbols = Array.from(
          new Set([...DEFAULT_TICKER_SYMBOLS, ...(options?.extraSymbols ?? [])]),
        ).join(',');
        const res = await fetch(
          `${url}/functions/v1/market-rates?symbols=${encodeURIComponent(symbols)}`,
          { headers: { apikey: anonKey, Authorization: `Bearer ${token}` } },
        );
        if (res.ok) {
          const json = (await res.json()) as {
            rates?: Array<{ symbol: string; rate: number; source: string; fetched_at: string }>;
          };
          for (const row of json.rates ?? []) {
            if (typeof row.rate === 'number' && row.rate > 0) {
              collectedMap.set(row.symbol, {
                symbol: row.symbol,
                rate: row.rate,
                source: row.source,
                fetchedAt: row.fetched_at,
              });
            }
          }
        }
      }
    } catch {
      // Fall back to direct free public endpoints below.
    }
  }

  if (!collectedMap.has('FX:USD_IDR') || !collectedMap.has('GOLD:XAU_IDR_GRAM')) {
    const directRows = await fetchDirectFreeMarketRates();
    for (const row of directRows) {
      if (!collectedMap.has(row.symbol)) {
        collectedMap.set(row.symbol, row);
      }
    }
  }

  const finalRows = Array.from(collectedMap.values());
  if (finalRows.length > 0) {
    mobileRepository.saveMarketRates(finalRows);
    return { refreshed: true, rateCount: finalRows.length };
  }

  return { refreshed: false, rateCount: Object.keys(existing).length };
}
