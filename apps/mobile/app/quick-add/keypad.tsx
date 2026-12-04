import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import {
  buildSplitBillPlan,
  evaluateCalculatorExpression,
  formatDateTimeLabel,
  formatMoney,
  getUiCopy,
  matchAutoCategoryRule,
  type SplitBillMode,
  translateCategoryLabel,
  validateTransactionSplits,
} from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_GAP_MIN_PX, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { CalculatorKeypad } from '../../src/components/CalculatorKeypad';
import { WhiteBottomSheet } from '../../src/components/WhiteBottomSheet';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import {
  useAutoRulesQuery,
  useCategoriesQuery,
  useInvalidateWorkspace,
  useTransactionsQuery,
  useWalletsQuery,
} from '../../src/hooks/useLedgerData';
import { usePreferencesStore, useSessionStore } from '../../src/stores';
import { triggerHaptic } from '../../src/utils/haptics';

type EntryMode = 'expense' | 'income' | 'transfer' | 'split_bill';

export default function QuickAddScreen() {
  const { tokens } = useAppTheme();
  const router = useRouter();
  const { mode: paramMode, walletId: paramWalletId } = useLocalSearchParams<{
    mode?: string;
    walletId?: string;
  }>();
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const userId = useSessionStore((s) => s.user.id);
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const invalidate = useInvalidateWorkspace();
  const copy = getUiCopy(locale);

  const walletsQuery = useWalletsQuery(activeWorkspaceId);
  const categoriesQuery = useCategoriesQuery(activeWorkspaceId);
  const transactionsQuery = useTransactionsQuery(activeWorkspaceId);
  const rulesQuery = useAutoRulesQuery(activeWorkspaceId);

  const wallets = walletsQuery.data ?? [];
  const categories = categoriesQuery.data ?? [];
  const recentTransactions = transactionsQuery.data ?? [];
  const rules = rulesQuery.data ?? [];

  const initialMode: EntryMode =
    paramMode === 'income' || paramMode === 'transfer' || paramMode === 'split_bill'
      ? paramMode
      : 'expense';
  const [mode, setMode] = useState<EntryMode>(initialMode);
  const [expression, setExpression] = useState('');
  const [selectedWalletId, setSelectedWalletId] = useState<string>(paramWalletId ?? '');
  const [targetWalletId, setTargetWalletId] = useState<string>('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('');
  const [merchantName, setMerchantName] = useState('');
  const [note, setNote] = useState('');
  const [feeText, setFeeText] = useState('');
  const [occurredAtIso, setOccurredAtIso] = useState(() => new Date().toISOString());
  const [isSplitCategories, setIsSplitCategories] = useState(false);
  const [splitRows, setSplitRows] = useState<
    Array<{ id: string; categoryId: string; amountText: string }>
  >([]);
  const [splitBillMode, setSplitBillMode] = useState<SplitBillMode>('equal');
  const [participantsText, setParticipantsText] = useState('Andi, Sinta');
  const [customShares, setCustomShares] = useState<Record<string, string>>({});
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedWalletId && wallets[0]) {
      setSelectedWalletId(wallets[0].id);
    }
    if (!targetWalletId && wallets[1]) {
      setTargetWalletId(wallets[1].id);
    }
  }, [selectedWalletId, targetWalletId, wallets]);

  const txKind = mode === 'income' ? 'income' : 'expense';
  const filteredCategories = categories.filter((c) => c.txKind === txKind);

  const recentCategoryIds: string[] = [];
  for (const tx of recentTransactions) {
    if (tx.categoryId && !recentCategoryIds.includes(tx.categoryId)) {
      const cat = filteredCategories.find((c) => c.id === tx.categoryId);
      if (cat) recentCategoryIds.push(cat.id);
    }
    if (recentCategoryIds.length >= 4) break;
  }
  const quickCategories =
    recentCategoryIds.length >= 4
      ? filteredCategories.filter((c) => recentCategoryIds.includes(c.id))
      : filteredCategories.slice(0, 4);

  useEffect(() => {
    if (
      filteredCategories.length > 0 &&
      !filteredCategories.some((c) => c.id === selectedCategoryId)
    ) {
      setSelectedCategoryId(filteredCategories[0]?.id ?? '');
    }
  }, [filteredCategories, selectedCategoryId]);

  useEffect(() => {
    if (mode !== 'expense' && mode !== 'income') return;
    const text = `${merchantName} ${note}`.trim();
    if (!text) return;
    const matched = matchAutoCategoryRule(
      text,
      rules.map((r) => ({
        id: r.id,
        pattern: r.pattern,
        matchType: r.matchType as 'contains' | 'regex',
        categoryId: r.categoryId,
        priority: r.priority,
        hitCount: r.hitCount,
        isEnabled: r.isEnabled,
        deletedAt: r.deletedAt,
      })),
    );
    if (matched && filteredCategories.some((c) => c.id === matched.categoryId)) {
      setSelectedCategoryId(matched.categoryId);
    }
  }, [filteredCategories, merchantName, mode, note, rules]);

  const activeWallet = wallets.find((w) => w.id === selectedWalletId) ?? wallets[0];
  const currencyCode = activeWallet?.currencyCode ?? 'IDR';

  let parsedTotalMinor = 0;
  try {
    parsedTotalMinor = expression ? evaluateCalculatorExpression(expression) : 0;
  } catch {
    parsedTotalMinor = 0;
  }

  const participantNames = participantsText
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const splitBillParticipants = [
    {
      id: 'me',
      name: 'Saya',
      isPayer: true,
      exactAmountMinor: Number.parseInt((customShares.me ?? '').replace(/\D/g, ''), 10) || 0,
      percentageBps: Math.round(
        Number.parseFloat((customShares.me ?? '').replace(/[^0-9.]/g, '') || '0') * 100,
      ),
    },
    ...participantNames.map((name, idx) => {
      const pid = `p-${idx}`;
      return {
        id: pid,
        name,
        exactAmountMinor: Number.parseInt((customShares[pid] ?? '').replace(/\D/g, ''), 10) || 0,
        percentageBps: Math.round(
          Number.parseFloat((customShares[pid] ?? '').replace(/[^0-9.]/g, '') || '0') * 100,
        ),
      };
    }),
  ];

  const splitBillPreview =
    mode === 'split_bill' && parsedTotalMinor > 0 && participantNames.length > 0
      ? (() => {
          try {
            return buildSplitBillPlan({
              totalBillMinor: parsedTotalMinor,
              mode: splitBillMode,
              participants: splitBillParticipants,
            });
          } catch {
            return null;
          }
        })()
      : null;

  async function handleSave() {
    if (!activeWorkspaceId || !activeWallet) {
      void triggerHaptic('warning');
      setErrorText('Pilih dompet terlebih dahulu.');
      return;
    }

    if (parsedTotalMinor <= 0) {
      void triggerHaptic('warning');
      setErrorText('Masukkan nominal yang valid.');
      return;
    }

    try {
      if (mode === 'transfer') {
        if (!targetWalletId || targetWalletId === activeWallet.id) {
          setErrorText('Pilih dompet tujuan yang berbeda.');
          return;
        }
        const feeMinor = feeText.trim() ? Number.parseInt(feeText.replace(/\D/g, ''), 10) || 0 : 0;
        mobileRepository.recordTransactionWithOutbox({
          workspaceId: activeWorkspaceId,
          walletId: activeWallet.id,
          counterpartyWalletId: targetWalletId,
          type: 'transfer',
          amountMinor: parsedTotalMinor,
          feeMinor,
          occurredAt: occurredAtIso,
          merchantName: merchantName.trim() || 'Transfer Internal',
          note: note.trim() || null,
          createdBy: userId,
        });
      } else if (mode === 'split_bill') {
        if (participantNames.length === 0) {
          setErrorText('Isi nama teman dipisahkan koma.');
          return;
        }
        mobileRepository.recordSplitBillWithOutbox({
          workspaceId: activeWorkspaceId,
          walletId: activeWallet.id,
          categoryId: selectedCategoryId || null,
          totalBillMinor: parsedTotalMinor,
          mode: splitBillMode,
          participants: splitBillParticipants,
          merchantName: merchantName.trim() || 'Split Bill',
          note: note.trim() || null,
          createdBy: userId,
        });
      } else if (isSplitCategories) {
        const parsedSplits = splitRows.map((row) => ({
          categoryId: row.categoryId,
          amountMinor: Number.parseInt(row.amountText.replace(/\D/g, ''), 10) || 0,
        }));
        const validation = validateTransactionSplits(parsedTotalMinor, parsedSplits);
        if (!validation.valid) {
          setErrorText(validation.reason);
          return;
        }
        mobileRepository.recordTransactionWithOutbox({
          workspaceId: activeWorkspaceId,
          walletId: activeWallet.id,
          type: mode,
          amountMinor: parsedTotalMinor,
          occurredAt: occurredAtIso,
          splits: parsedSplits,
          merchantName: merchantName.trim() || null,
          note: note.trim() || null,
          createdBy: userId,
        });
      } else {
        mobileRepository.recordTransactionWithOutbox({
          workspaceId: activeWorkspaceId,
          walletId: activeWallet.id,
          categoryId: selectedCategoryId || null,
          type: mode,
          amountMinor: parsedTotalMinor,
          occurredAt: occurredAtIso,
          merchantName: merchantName.trim() || null,
          note: note.trim() || null,
          createdBy: userId,
        });
      }

      void triggerHaptic('success');
      await invalidate(activeWorkspaceId);
      router.back();
    } catch (err) {
      void triggerHaptic('error');
      setErrorText(err instanceof Error ? err.message : 'Gagal menyimpan transaksi.');
    }
  }

  return (
    <WhiteBottomSheet
      visible
      onClose={() => router.back()}
      title="Catat Transaksi"
      snapPoints={['88%', '96%']}
    >
      <View style={styles.container}>
        <View
          style={[
            styles.modeBar,
            { backgroundColor: tokens.sheetSurface, borderRadius: radii.full },
          ]}
        >
          {(
            [
              { key: 'expense', label: 'Keluar' },
              { key: 'income', label: 'Masuk' },
              { key: 'transfer', label: 'Transfer' },
              { key: 'split_bill', label: 'Patungan' },
            ] as const
          ).map((item) => {
            const active = mode === item.key;
            return (
              <Pressable
                key={item.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => {
                  void triggerHaptic('light');
                  setMode(item.key);
                  setErrorText(null);
                }}
                style={[
                  styles.modeChip,
                  {
                    backgroundColor: active ? tokens.accent : 'transparent',
                    borderRadius: radii.full,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? tokens.onAccent : tokens.sheetTextSecondary },
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <CalculatorKeypad
          expression={expression}
          currencyCode={currencyCode}
          onChangeExpression={setExpression}
          surfaceVariant="sheet"
        />

        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: tokens.sheetTextSecondary }]}>
            {mode === 'transfer' ? 'Dari Dompet' : 'Dompet'}
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.hList}
          >
            {wallets.map((w) => {
              const selected = w.id === activeWallet?.id;
              return (
                <Pressable
                  key={w.id}
                  accessibilityRole="button"
                  onPress={() => setSelectedWalletId(w.id)}
                  style={[
                    styles.pillChip,
                    {
                      backgroundColor: selected ? tokens.accent : tokens.sheetSurface,
                      borderRadius: radii.full,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      { color: selected ? tokens.onAccent : tokens.sheetTextPrimary },
                    ]}
                  >
                    {w.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {mode === 'transfer' ? (
          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: tokens.sheetTextSecondary }]}>Ke Dompet</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.hList}
            >
              {wallets
                .filter((w) => w.id !== activeWallet?.id)
                .map((w) => {
                  const selected = w.id === targetWalletId;
                  return (
                    <Pressable
                      key={w.id}
                      accessibilityRole="button"
                      onPress={() => setTargetWalletId(w.id)}
                      style={[
                        styles.pillChip,
                        {
                          backgroundColor: selected ? tokens.accent : tokens.sheetSurface,
                          borderRadius: radii.full,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: selected ? tokens.onAccent : tokens.sheetTextPrimary },
                        ]}
                      >
                        {w.name}
                      </Text>
                    </Pressable>
                  );
                })}
            </ScrollView>
            <Text style={[styles.label, { color: tokens.sheetTextSecondary }]}>
              Biaya Admin (opsional)
            </Text>
            <BottomSheetTextInput
              value={feeText}
              onChangeText={setFeeText}
              keyboardType="numeric"
              placeholder="0"
              placeholderTextColor={tokens.sheetTextSecondary}
              style={[
                styles.input,
                {
                  backgroundColor: tokens.sheetSurface,
                  borderColor: tokens.sheetBorder,
                  color: tokens.sheetTextPrimary,
                  borderRadius: radii.control,
                },
              ]}
            />
          </View>
        ) : null}

        {mode !== 'transfer' ? (
          <View style={styles.fieldGroup}>
            <View style={styles.splitToggleRow}>
              <Text style={[styles.label, { color: tokens.sheetTextSecondary }]}>Kategori</Text>
              {mode === 'expense' ? (
                <View style={styles.switchWrap}>
                  <Text style={[styles.label, { color: tokens.sheetTextSecondary }]}>
                    Bagi Kategori
                  </Text>
                  <Switch
                    value={isSplitCategories}
                    onValueChange={(next) => {
                      setIsSplitCategories(next);
                      if (next && splitRows.length === 0 && filteredCategories.length >= 2) {
                        setSplitRows([
                          {
                            id: 'split-row-0',
                            categoryId: filteredCategories[0]?.id ?? '',
                            amountText: '',
                          },
                          {
                            id: 'split-row-1',
                            categoryId: filteredCategories[1]?.id ?? '',
                            amountText: '',
                          },
                        ]);
                      }
                    }}
                  />
                </View>
              ) : null}
            </View>

            {!isSplitCategories ? (
              <View style={styles.categoryWrap}>
                {(quickCategories.length > 0 ? quickCategories : filteredCategories).map((cat) => {
                  const selected = cat.id === selectedCategoryId;
                  return (
                    <Pressable
                      key={cat.id}
                      accessibilityRole="button"
                      onPress={() => setSelectedCategoryId(cat.id)}
                      style={[
                        styles.pillChip,
                        {
                          backgroundColor: selected ? tokens.accent : tokens.sheetSurface,
                          borderRadius: radii.full,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: selected ? tokens.onAccent : tokens.sheetTextPrimary },
                        ]}
                      >
                        {translateCategoryLabel(cat.name, locale)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <View style={{ gap: 8 }}>
                {splitRows.map((row, idx) => (
                  <View key={row.id} style={styles.splitInputRow}>
                    <Text style={[styles.splitCatLabel, { color: tokens.sheetTextPrimary }]}>
                      {filteredCategories.find((c) => c.id === row.categoryId)?.name ?? 'Kategori'}
                    </Text>
                    <BottomSheetTextInput
                      value={row.amountText}
                      onChangeText={(txt) =>
                        setSplitRows((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, amountText: txt } : item)),
                        )
                      }
                      keyboardType="numeric"
                      placeholder="Nominal"
                      placeholderTextColor={tokens.sheetTextSecondary}
                      style={[
                        styles.input,
                        {
                          flex: 1,
                          backgroundColor: tokens.sheetSurface,
                          borderColor: tokens.sheetBorder,
                          color: tokens.sheetTextPrimary,
                          borderRadius: radii.control,
                        },
                      ]}
                    />
                  </View>
                ))}
              </View>
            )}
          </View>
        ) : null}

        {mode === 'split_bill' ? (
          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: tokens.sheetTextSecondary }]}>
              Peserta Lain (pisahkan koma)
            </Text>
            <BottomSheetTextInput
              value={participantsText}
              onChangeText={setParticipantsText}
              placeholder="Contoh: Andi, Sinta"
              placeholderTextColor={tokens.sheetTextSecondary}
              style={[
                styles.input,
                {
                  backgroundColor: tokens.sheetSurface,
                  borderColor: tokens.sheetBorder,
                  color: tokens.sheetTextPrimary,
                  borderRadius: radii.control,
                },
              ]}
            />
            <View style={styles.hList}>
              {(['equal', 'exact', 'percentage'] as const).map((sm) => (
                <Pressable
                  key={sm}
                  accessibilityRole="button"
                  onPress={() => setSplitBillMode(sm)}
                  style={[
                    styles.pillChip,
                    {
                      backgroundColor: splitBillMode === sm ? tokens.accent : tokens.sheetSurface,
                      borderRadius: radii.full,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: splitBillMode === sm ? tokens.onAccent : tokens.sheetTextPrimary,
                      fontWeight: '600',
                      fontSize: 12,
                    }}
                  >
                    {sm === 'equal' ? 'Rata' : sm === 'exact' ? 'Nominal' : 'Persen'}
                  </Text>
                </Pressable>
              ))}
            </View>
            {splitBillMode !== 'equal' ? (
              <View style={{ gap: 6 }}>
                {splitBillParticipants.map((p) => (
                  <BottomSheetTextInput
                    key={p.id}
                    value={customShares[p.id] ?? ''}
                    onChangeText={(txt) => setCustomShares((prev) => ({ ...prev, [p.id]: txt }))}
                    keyboardType="numeric"
                    placeholder={`${p.name} (${splitBillMode === 'exact' ? currencyCode : '%'})`}
                    placeholderTextColor={tokens.sheetTextSecondary}
                    style={[
                      styles.input,
                      {
                        backgroundColor: tokens.sheetSurface,
                        borderColor: tokens.sheetBorder,
                        color: tokens.sheetTextPrimary,
                        borderRadius: radii.control,
                      },
                    ]}
                  />
                ))}
              </View>
            ) : null}
            {splitBillPreview ? (
              <Text style={{ color: tokens.sheetAccentText, fontWeight: '600', fontSize: 13 }}>
                Porsi Anda: {formatMoney(splitBillPreview.payerExpenseMinor, currencyCode)} ·
                Piutang: {splitBillPreview.receivables.length} orang
              </Text>
            ) : null}
          </View>
        ) : null}

        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: tokens.sheetTextSecondary }]}>
            {locale === 'id' ? 'Waktu Transaksi' : 'Timestamp'} ·{' '}
            {formatDateTimeLabel(occurredAtIso, locale)}
          </Text>
          <View style={styles.hList}>
            {(
              [
                { key: 'now', label: locale === 'id' ? 'Sekarang' : 'Now', offsetMs: 0 },
                { key: '15m', label: '-15m', offsetMs: 15 * 60_000 },
                { key: '1h', label: locale === 'id' ? '-1 Jam' : '-1h', offsetMs: 3_600_000 },
                {
                  key: '1d',
                  label: locale === 'id' ? 'Kemarin' : 'Yesterday',
                  offsetMs: 86_400_000,
                },
              ] as const
            ).map((preset) => (
              <Pressable
                key={preset.key}
                accessibilityRole="button"
                onPress={() =>
                  setOccurredAtIso(
                    preset.offsetMs === 0
                      ? new Date().toISOString()
                      : new Date(Date.now() - preset.offsetMs).toISOString(),
                  )
                }
                style={[
                  styles.pillChip,
                  {
                    backgroundColor: tokens.sheetSurface,
                    borderRadius: radii.full,
                  },
                ]}
              >
                <Text style={[styles.chipText, { color: tokens.sheetTextPrimary }]}>
                  {preset.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: tokens.sheetTextSecondary }]}>
            {locale === 'id' ? 'Merchant / Catatan' : 'Merchant / Note'}
          </Text>
          <BottomSheetTextInput
            value={merchantName}
            onChangeText={setMerchantName}
            placeholder="Merchant atau nama transaksi"
            placeholderTextColor={tokens.sheetTextSecondary}
            style={[
              styles.input,
              {
                backgroundColor: tokens.sheetSurface,
                borderColor: tokens.sheetBorder,
                color: tokens.sheetTextPrimary,
                borderRadius: radii.control,
              },
            ]}
          />
          <BottomSheetTextInput
            value={note}
            onChangeText={setNote}
            placeholder="Catatan tambahan (opsional)"
            placeholderTextColor={tokens.sheetTextSecondary}
            style={[
              styles.input,
              {
                backgroundColor: tokens.sheetSurface,
                borderColor: tokens.sheetBorder,
                color: tokens.sheetTextPrimary,
                borderRadius: radii.control,
              },
            ]}
          />
        </View>

        {errorText ? (
          <Text style={[styles.errorText, { color: tokens.expense }]}>{errorText}</Text>
        ) : null}

        <Pressable
          accessibilityRole="button"
          onPress={() => void handleSave()}
          style={({ pressed }) => [
            styles.saveBtn,
            {
              backgroundColor: tokens.accent,
              borderRadius: radii.full,
              opacity: pressed ? 0.9 : 1,
            },
          ]}
        >
          <Text style={[styles.saveBtnText, { color: tokens.onAccent }]}>{copy.common.save}</Text>
        </Pressable>
      </View>
    </WhiteBottomSheet>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md },
  modeBar: { flexDirection: 'row', padding: 4, gap: 4 },
  modeChip: {
    flex: 1,
    minHeight: TOUCH_TARGET_MIN_PX,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: { fontFamily: 'Sora_700Bold', fontSize: 12, fontWeight: '700' },
  fieldGroup: { gap: 8 },
  label: { fontFamily: 'Sora_600SemiBold', fontSize: 12, fontWeight: '600' },
  hList: { flexDirection: 'row', gap: TOUCH_TARGET_GAP_MIN_PX },
  pillChip: {
    minHeight: TOUCH_TARGET_MIN_PX,
    paddingHorizontal: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  input: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontFamily: 'Sora_500Medium',
    fontSize: 14,
  },
  splitToggleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  switchWrap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  categoryWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: TOUCH_TARGET_GAP_MIN_PX },
  splitInputRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  splitCatLabel: { flex: 1, fontFamily: 'Sora_600SemiBold', fontSize: 13 },
  errorText: { fontFamily: 'Sora_600SemiBold', fontSize: 13 },
  saveBtn: {
    minHeight: TOUCH_TARGET_MIN_PX + 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveBtnText: { fontFamily: 'Sora_700Bold', fontSize: 15, fontWeight: '700' },
});
