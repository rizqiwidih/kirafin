import {
  type AssetClass,
  DEFAULT_BALANCE_MASK,
  evaluateInvestmentPortfolio,
  formatMoney,
} from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { EmptyStateCard, ErrorStateCard, LoadingStateCard } from '../../src/components/StateViews';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import {
  useHoldingsQuery,
  useInvalidateWorkspace,
  useMarketRatesQuery,
  useWalletsQuery,
} from '../../src/hooks/useLedgerData';
import { getMobileSupabase } from '../../src/services/supabase';
import { usePreferencesStore, usePrivacyStore, useSessionStore } from '../../src/stores';

const ASSET_CLASSES: ReadonlyArray<{ id: AssetClass; labelId: string; labelEn: string }> = [
  { id: 'gold', labelId: 'Emas', labelEn: 'Gold' },
  { id: 'silver', labelId: 'Perak', labelEn: 'Silver' },
  { id: 'stock', labelId: 'Saham', labelEn: 'Stocks' },
  { id: 'etf', labelId: 'ETF', labelEn: 'ETFs' },
  { id: 'mutual_fund', labelId: 'Reksa Dana', labelEn: 'Mutual Funds' },
  { id: 'bond', labelId: 'Obligasi', labelEn: 'Bonds' },
  { id: 'crypto', labelId: 'Kripto', labelEn: 'Crypto' },
  { id: 'forex', labelId: 'Valas', labelEn: 'Forex' },
];

export default function InvestmentsScreen() {
  const { tokens } = useAppTheme();
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const isId = locale === 'id';
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const isBalanceVisible = usePrivacyStore((s) => s.isBalanceVisible);
  const invalidate = useInvalidateWorkspace();

  const holdingsQuery = useHoldingsQuery(activeWorkspaceId);
  const walletsQuery = useWalletsQuery(activeWorkspaceId);
  const ratesQuery = useMarketRatesQuery();

  const holdings = holdingsQuery.data ?? [];
  const wallets = walletsQuery.data ?? [];
  const ratesMap = ratesQuery.data ?? {};

  const [assetClass, setAssetClass] = useState<AssetClass>('gold');
  const [symbol, setSymbol] = useState('GOLD:XAU_IDR_GRAM');
  const [displayName, setDisplayName] = useState('Emas Antam');
  const [qtyText, setQtyText] = useState('1');
  const [avgPriceText, setAvgPriceText] = useState('1400000');
  const [manualOverrideDraft, setManualOverrideDraft] = useState<Record<string, string>>({});
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const summary = evaluateInvestmentPortfolio(holdings, ratesMap);

  async function handleRefreshLiveRates() {
    setStatusMessage(null);
    const client = getMobileSupabase();
    const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
    if (!client || !url || !anonKey || url.includes('your-project-ref')) {
      setStatusMessage('Offline: using cached rates and manual price overrides.');
      return;
    }
    const { data: sessionData } = await client.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) {
      setStatusMessage('Sign in to fetch live spot rates from cloud.');
      return;
    }
    try {
      const syms = Array.from(
        new Set([
          'FX:USD_IDR',
          'FX:JPY_IDR',
          'FX:AUD_IDR',
          'FX:KRW_IDR',
          'FX:CNY_IDR',
          'FX:SGD_IDR',
          'GOLD:XAU_IDR_GRAM',
          'SILVER:XAG_IDR_GRAM',
          'CRYPTO:BTC_IDR',
          ...holdings.map((h) => h.symbol),
        ]),
      ).join(',');
      const res = await fetch(
        `${url}/functions/v1/market-rates?symbols=${encodeURIComponent(syms)}`,
        {
          headers: { apikey: anonKey, Authorization: `Bearer ${token}` },
        },
      );
      const json = (await res.json()) as {
        rates?: Array<{ symbol: string; rate: number; source: string; fetched_at: string }>;
      };
      if (res.ok && json.rates && json.rates.length > 0) {
        mobileRepository.saveMarketRates(
          json.rates.map((r) => ({
            symbol: r.symbol,
            rate: r.rate,
            source: r.source,
            fetchedAt: r.fetched_at,
          })),
        );
        await ratesQuery.refetch();
        setStatusMessage(`Updated ${json.rates.length} spot rates.`);
      } else {
        setStatusMessage('Market API returned cached fallback data.');
      }
    } catch {
      setStatusMessage('Unable to reach rate server. Cached or manual prices remain active.');
    }
  }

  async function handleAddHolding() {
    if (!activeWorkspaceId) return;
    const walletId = wallets[0]?.id;
    if (!walletId) {
      setStatusMessage('Create a wallet first before tracking holdings.');
      return;
    }
    const qty = Number.parseFloat(qtyText);
    const avgPrice = Number.parseInt(avgPriceText.replace(/[^0-9]/g, ''), 10);
    if (
      !symbol.trim() ||
      !displayName.trim() ||
      Number.isNaN(qty) ||
      qty <= 0 ||
      Number.isNaN(avgPrice)
    ) {
      setStatusMessage('Enter valid symbol, name, quantity, and average buy price.');
      return;
    }

    mobileRepository.upsertHoldingWithOutbox({
      workspaceId: activeWorkspaceId,
      walletId,
      assetClass,
      symbol,
      displayName,
      quantity: qty,
      avgBuyPriceMinor: avgPrice,
    });
    setStatusMessage(`Added ${displayName.trim()} (${symbol.trim().toUpperCase()}).`);
    await invalidate(activeWorkspaceId);
  }

  async function handleApplyManualPrice(holdingId: string, clearOverride: boolean) {
    if (!activeWorkspaceId) return;
    const holding = holdings.find((h) => h.id === holdingId);
    if (!holding) return;
    const rawOverride = (manualOverrideDraft[holdingId] ?? '').replace(/[^0-9]/g, '');
    const nextOverride = clearOverride
      ? null
      : rawOverride
        ? Number.parseInt(rawOverride, 10)
        : holding.manualPriceMinor;

    mobileRepository.upsertHoldingWithOutbox({
      id: holding.id,
      workspaceId: activeWorkspaceId,
      walletId: holding.walletId,
      assetClass: holding.assetClass,
      symbol: holding.symbol,
      displayName: holding.displayName,
      quantity: holding.quantity,
      avgBuyPriceMinor: holding.avgBuyPriceMinor,
      manualPriceMinor: nextOverride,
      currencyCode: holding.currencyCode,
    });
    await invalidate(activeWorkspaceId);
  }

  if (holdingsQuery.isLoading) {
    return (
      <View style={[styles.container, { backgroundColor: tokens.bg }]}>
        <LoadingStateCard label="Loading portfolio holdings..." />
      </View>
    );
  }

  if (holdingsQuery.error) {
    return (
      <View style={[styles.container, { backgroundColor: tokens.bg }]}>
        <ErrorStateCard
          title="Could not load investments"
          cause="Local portfolio query failed."
          onRetry={() => void holdingsQuery.refetch()}
        />
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: tokens.bg }}
      contentContainerStyle={styles.container}
    >
      <View
        style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle }]}
      >
        <Text style={[styles.label, { color: tokens.textSecondary }]}>Total Portfolio Value</Text>
        <Text style={[styles.heroAmount, { color: tokens.textPrimary }]}>
          {isBalanceVisible
            ? formatMoney(summary.totalMarketValueMinor, 'IDR')
            : DEFAULT_BALANCE_MASK}
        </Text>
        <Text
          style={[
            styles.label,
            { color: summary.totalUnrealizedPnlMinor >= 0 ? tokens.income : tokens.expense },
          ]}
        >
          Unrealized P&amp;L:{' '}
          {isBalanceVisible
            ? `${formatMoney(summary.totalUnrealizedPnlMinor, 'IDR', { showPlusSign: true })} (${(summary.totalUnrealizedPnlBps / 100).toFixed(2)}%)`
            : DEFAULT_BALANCE_MASK}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => void handleRefreshLiveRates()}
          style={[
            styles.secondaryBtn,
            { backgroundColor: tokens.surfaceElevated, borderColor: tokens.borderControl },
          ]}
        >
          <Text style={[styles.btnText, { color: tokens.textPrimary }]}>
            Refresh Live Spot Rates
          </Text>
        </Pressable>
      </View>

      {statusMessage ? (
        <View
          style={[
            styles.card,
            { backgroundColor: tokens.surfaceElevated, borderColor: tokens.accent },
          ]}
        >
          <Text style={[styles.bodyText, { color: tokens.textPrimary }]}>{statusMessage}</Text>
        </View>
      ) : null}

      <View
        style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle }]}
      >
        <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
          {isId ? 'Tambah Aset Investasi' : 'Add Asset Holding'}
        </Text>
        <View style={styles.chipRow}>
          {ASSET_CLASSES.map((ac) => {
            const active = assetClass === ac.id;
            return (
              <Pressable
                key={ac.id}
                accessibilityRole="button"
                onPress={() => setAssetClass(ac.id)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? tokens.accent : tokens.surfaceElevated,
                    borderColor: active ? tokens.accent : tokens.borderControl,
                  },
                ]}
              >
                <Text
                  style={[styles.btnText, { color: active ? tokens.onAccent : tokens.textPrimary }]}
                >
                  {isId ? ac.labelId : ac.labelEn}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <TextInput
          value={symbol}
          onChangeText={setSymbol}
          placeholder={
            isId
              ? 'Simbol (misal GOLD:XAU_IDR_GRAM, BBCA.JK)'
              : 'Symbol (e.g. GOLD:XAU_IDR_GRAM, BBCA.JK)'
          }
          placeholderTextColor={tokens.textMuted}
          style={[
            styles.input,
            {
              backgroundColor: tokens.bg,
              borderColor: tokens.borderControl,
              color: tokens.textPrimary,
            },
          ]}
        />
        <TextInput
          value={displayName}
          onChangeText={setDisplayName}
          placeholder={isId ? 'Nama Aset' : 'Asset Name'}
          placeholderTextColor={tokens.textMuted}
          style={[
            styles.input,
            {
              backgroundColor: tokens.bg,
              borderColor: tokens.borderControl,
              color: tokens.textPrimary,
            },
          ]}
        />
        <View style={styles.rowGap}>
          <TextInput
            value={qtyText}
            onChangeText={setQtyText}
            keyboardType="decimal-pad"
            placeholder={isId ? 'Jumlah' : 'Qty'}
            placeholderTextColor={tokens.textMuted}
            style={[
              styles.input,
              {
                flex: 1,
                backgroundColor: tokens.bg,
                borderColor: tokens.borderControl,
                color: tokens.textPrimary,
              },
            ]}
          />
          <TextInput
            value={avgPriceText}
            onChangeText={setAvgPriceText}
            keyboardType="number-pad"
            placeholder={isId ? 'Harga Beli Rata-rata' : 'Avg Buy Price'}
            placeholderTextColor={tokens.textMuted}
            style={[
              styles.input,
              {
                flex: 2,
                backgroundColor: tokens.bg,
                borderColor: tokens.borderControl,
                color: tokens.textPrimary,
              },
            ]}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => void handleAddHolding()}
          style={[styles.primaryBtn, { backgroundColor: tokens.accent }]}
        >
          <Text style={[styles.btnText, { color: tokens.onAccent }]}>
            {isId ? 'Simpan Aset' : 'Add Holding'}
          </Text>
        </Pressable>
      </View>

      {summary.holdings.length === 0 ? (
        <EmptyStateCard
          title={isId ? 'Belum ada aset investasi' : 'No investment holdings yet'}
          cause={
            isId
              ? 'Tambahkan kepemilikan Emas, Saham, Reksa Dana, Kripto, atau Valas di atas untuk melacak nilainya.'
              : 'Add Gold, Stocks, Mutual Funds, Crypto, or Forex holdings above to track P&L.'
          }
        />
      ) : (
        summary.holdings.map((item) => (
          <View
            key={item.holdingId}
            style={[
              styles.card,
              { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                {item.displayName} ({item.symbol})
              </Text>
              <Text style={[styles.badge, { color: tokens.accentText }]}>
                {item.priceSource === 'manual_override'
                  ? 'Manual Override'
                  : item.priceSource === 'live_api'
                    ? 'Live API'
                    : 'Avg Cost'}
              </Text>
            </View>
            <Text style={[styles.bodyText, { color: tokens.textPrimary }]}>
              Qty {item.quantity} | Value:{' '}
              {isBalanceVisible ? formatMoney(item.marketValueMinor, 'IDR') : DEFAULT_BALANCE_MASK}
            </Text>
            <Text
              style={[
                styles.label,
                { color: item.unrealizedPnlMinor >= 0 ? tokens.income : tokens.expense },
              ]}
            >
              P&amp;L:{' '}
              {isBalanceVisible
                ? formatMoney(item.unrealizedPnlMinor, 'IDR', { showPlusSign: true })
                : DEFAULT_BALANCE_MASK}
            </Text>
            <View style={styles.rowGap}>
              <TextInput
                value={manualOverrideDraft[item.holdingId] ?? ''}
                onChangeText={(txt) =>
                  setManualOverrideDraft((prev) => ({ ...prev, [item.holdingId]: txt }))
                }
                keyboardType="number-pad"
                placeholder="Manual unit price (IDR)"
                placeholderTextColor={tokens.textMuted}
                style={[
                  styles.input,
                  {
                    flex: 1,
                    backgroundColor: tokens.bg,
                    borderColor: tokens.borderControl,
                    color: tokens.textPrimary,
                  },
                ]}
              />
              <Pressable
                accessibilityRole="button"
                onPress={() => void handleApplyManualPrice(item.holdingId, false)}
                style={[
                  styles.secondaryBtn,
                  { backgroundColor: tokens.surfaceElevated, borderColor: tokens.borderControl },
                ]}
              >
                <Text style={[styles.btnText, { color: tokens.textPrimary }]}>Set</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => void handleApplyManualPrice(item.holdingId, true)}
                style={[
                  styles.secondaryBtn,
                  { backgroundColor: tokens.surfaceElevated, borderColor: tokens.borderControl },
                ]}
              >
                <Text style={[styles.btnText, { color: tokens.textMuted }]}>API</Text>
              </Pressable>
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: spacing.md,
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
  card: {
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.xs,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
  },
  bodyText: {
    fontSize: 14,
    fontWeight: '600',
  },
  heroAmount: {
    fontSize: 28,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  badge: {
    fontSize: 11,
    fontWeight: '700',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  chip: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  rowGap: {
    flexDirection: 'row',
    gap: spacing.xs,
    alignItems: 'center',
  },
  input: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  primaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xs,
  },
  secondaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
