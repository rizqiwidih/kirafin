import { handleCorsPreflight } from '../_shared/cors.ts';
import { jsonError, jsonOk } from '../_shared/errors.ts';
import { createServiceClient, getAuthenticatedUserId } from '../_shared/supabaseAdmin.ts';

const FX_TTL_MS = 6 * 60 * 60 * 1000;
const ASSET_TTL_MS = 30 * 60 * 1000;

interface CachedRateRow {
  symbol: string;
  rate: number;
  source: string;
  fetched_at: string;
}

function getSymbolTtlMs(symbol: string): number {
  return symbol.startsWith('FX:') ? FX_TTL_MS : ASSET_TTL_MS;
}

function isRowFresh(fetchedAtIso: string, ttlMs: number): boolean {
  const ts = Date.parse(fetchedAtIso);
  if (Number.isNaN(ts)) return false;
  return Date.now() - ts < ttlMs;
}

async function fetchFreeMarketRates(
  missingOrStaleSymbols: readonly string[],
): Promise<Map<string, { rate: number; source: string }>> {
  const results = new Map<string, { rate: number; source: string }>();

  const fxSymbols = missingOrStaleSymbols.filter((s) => s.startsWith('FX:'));
  if (fxSymbols.length > 0) {
    try {
      const fxRes = await fetch('https://open.er-api.com/v6/latest/USD', {
        signal: AbortSignal.timeout(8_000),
      });
      if (fxRes.ok) {
        const fxJson = (await fxRes.json()) as { rates?: Record<string, number> };
        const usdRates = fxJson.rates ?? {};
        const idrPerUsd = usdRates.IDR;
        if (typeof idrPerUsd === 'number' && idrPerUsd > 0) {
          for (const sym of fxSymbols) {
            const pair = sym.replace('FX:', '').split('_');
            const fromCcy = pair[0] ?? 'USD';
            const toCcy = pair[1] ?? 'IDR';
            const fromUsdRate = fromCcy === 'USD' ? 1 : usdRates[fromCcy];
            const toUsdRate = toCcy === 'USD' ? 1 : usdRates[toCcy];
            if (fromUsdRate && toUsdRate && fromUsdRate > 0) {
              results.set(sym, {
                rate: toUsdRate / fromUsdRate,
                source: 'open.er-api.com',
              });
            }
          }
        }
      }
    } catch {
      // Upstream timeout falls back cleanly to Postgres cached values below.
    }
  }

  const cryptoOrMetal = missingOrStaleSymbols.filter(
    (s) => s.startsWith('CRYPTO:') || s.startsWith('GOLD:') || s.startsWith('SILVER:'),
  );
  if (cryptoOrMetal.length > 0) {
    try {
      const cgRes = await fetch(
        'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,tether,pax-gold,kinesis-silver&vs_currencies=idr,usd',
        { signal: AbortSignal.timeout(8_000) },
      );
      if (cgRes.ok) {
        const cgJson = (await cgRes.json()) as Record<string, { idr?: number; usd?: number }>;
        const btcIdr = cgJson.bitcoin?.idr;
        const ethIdr = cgJson.ethereum?.idr;
        const usdtIdr = cgJson.tether?.idr;
        const paxgIdr = cgJson['pax-gold']?.idr;
        const kagIdr = cgJson['kinesis-silver']?.idr;
        if (btcIdr) results.set('CRYPTO:BTC_IDR', { rate: btcIdr, source: 'coingecko' });
        if (ethIdr) results.set('CRYPTO:ETH_IDR', { rate: ethIdr, source: 'coingecko' });
        if (usdtIdr) results.set('CRYPTO:USDT_IDR', { rate: usdtIdr, source: 'coingecko' });
        if (paxgIdr) {
          // 1 troy ounce = 31.1034768 grams for gold per-gram spot estimate.
          results.set('GOLD:XAU_IDR_GRAM', {
            rate: paxgIdr / 31.1034768,
            source: 'coingecko-paxg',
          });
        }
        if (kagIdr) {
          results.set('SILVER:XAG_IDR_GRAM', {
            rate: kagIdr / 31.1034768,
            source: 'coingecko-kag',
          });
        }
      }
    } catch {
      // Fall back cleanly to Postgres cached values.
    }
  }

  return results;
}

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  if (req.method !== 'GET') {
    return jsonError(405, 'VALIDATION_ERROR', 'Use GET /market-rates?symbols=...');
  }

  const userId = await getAuthenticatedUserId(req);
  if (!userId) {
    return jsonError(401, 'UNAUTHORIZED', 'Authentication required.');
  }

  const url = new URL(req.url);
  const symbolsParam =
    url.searchParams.get('symbols') ??
    'FX:USD_IDR,FX:JPY_IDR,FX:AUD_IDR,FX:KRW_IDR,FX:CNY_IDR,FX:SGD_IDR,GOLD:XAU_IDR_GRAM,SILVER:XAG_IDR_GRAM,CRYPTO:BTC_IDR';
  const symbols = Array.from(
    new Set(
      symbolsParam
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter((s) => s.length >= 3 && s.length <= 32),
    ),
  );

  if (symbols.length === 0) {
    return jsonError(400, 'VALIDATION_ERROR', 'Provide at least one symbol.');
  }

  const service = createServiceClient();
  const { data: cachedRows } = await service
    .from('market_rates')
    .select('symbol, rate, source, fetched_at')
    .in('symbol', symbols);

  const cacheMap = new Map<string, CachedRateRow>();
  for (const row of (cachedRows ?? []) as CachedRateRow[]) {
    cacheMap.set(row.symbol, row);
  }

  const needsRefresh = symbols.filter((sym) => {
    const existing = cacheMap.get(sym);
    if (!existing) return true;
    return !isRowFresh(existing.fetched_at, getSymbolTtlMs(sym));
  });

  const liveUpdates =
    needsRefresh.length > 0 ? await fetchFreeMarketRates(needsRefresh) : new Map();

  const nowIso = new Date().toISOString();
  const upsertRows: CachedRateRow[] = [];
  for (const [sym, val] of liveUpdates.entries()) {
    const updatedRow: CachedRateRow = {
      symbol: sym,
      rate: val.rate,
      source: val.source,
      fetched_at: nowIso,
    };
    upsertRows.push(updatedRow);
    cacheMap.set(sym, updatedRow);
  }

  if (upsertRows.length > 0) {
    await service.from('market_rates').upsert(upsertRows, { onConflict: 'symbol' });
  }

  const responseRates = symbols
    .map((sym) => {
      const row = cacheMap.get(sym);
      if (!row) return null;
      return {
        symbol: sym,
        rate: Number(row.rate),
        source: row.source,
        fetched_at: row.fetched_at,
        stale: !isRowFresh(row.fetched_at, getSymbolTtlMs(sym)),
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  return jsonOk({
    rates: responseRates,
    fetched_at: nowIso,
  });
});
