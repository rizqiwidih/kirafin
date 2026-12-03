import {
  buildSplitBillPlan,
  evaluateCalculatorExpression,
  formatMoney,
  matchAutoCategoryRule,
  type SplitBillMode,
  validateTransactionSplits,
} from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_GAP_MIN_PX, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { CalculatorKeypad } from '../../src/components/CalculatorKeypad';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import {
  useAutoRulesQuery,
  useCategoriesQuery,
  useInvalidateWorkspace,
  useTransactionsQuery,
  useWalletsQuery,
} from '../../src/hooks/useLedgerData';
import { useSessionStore } from '../../src/stores';

type EntryMode = 'expense' | 'income' | 'transfer' | 'split_bill';

export default function QuickAddScreen() {
  const { tokens } = useAppTheme();
  const router = useRouter();
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const userId = useSessionStore((s) => s.user.id);
  const invalidate = useInvalidateWorkspace();

  const walletsQuery = useWalletsQuery(activeWorkspaceId);
  const categoriesQuery = useCategoriesQuery(activeWorkspaceId);
  const transactionsQuery = useTransactionsQuery(activeWorkspaceId);
  const rulesQuery = useAutoRulesQuery(activeWorkspaceId);

  const wallets = walletsQuery.data ?? [];
  const categories = categoriesQuery.data ?? [];
  const recentTransactions = transactionsQuery.data ?? [];
  const rules = rulesQuery.data ?? [];

  const [mode, setMode] = useState<EntryMode>('expense');
  const [expression, setExpression] = useState('');
  const [selectedWalletId, setSelectedWalletId] = useState<string>('');
  const [targetWalletId, setTargetWalletId] = useState<string>('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('');
  const [merchantName, setMerchantName] = useState('');
  const [note, setNote] = useState('');
  const [feeText, setFeeText] = useState('');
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

  // Surface the 4 most recently used categories for the active direction.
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
      name: 'Me',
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
      setErrorText('Select a wallet before saving.');
      return;
    }

    if (parsedTotalMinor <= 0) {
      setErrorText('Enter a positive amount.');
      return;
    }

    try {
      if (mode === 'transfer') {
        if (!targetWalletId || targetWalletId === activeWallet.id) {
          setErrorText('Select a different destination wallet.');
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
          merchantName: merchantName.trim() || 'Internal Transfer',
          note: note.trim() || null,
          createdBy: userId,
        });
      } else if (mode === 'split_bill') {
        if (participantNames.length === 0) {
          setErrorText('Add at least one participant name separated by commas.');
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
          merchantName: merchantName.trim() || null,
          note: note.trim() || null,
          createdBy: userId,
        });
      }

      await invalidate(activeWorkspaceId);
      router.back();
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Failed to save transaction.');
    }
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: tokens.bg }]}
      contentContainerStyle={[styles.content, { padding: spacing.md }]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.modeRow}>
        {(
          [
            { key: 'expense', label: 'Expense' },
            { key: 'income', label: 'Income' },
            { key: 'transfer', label: 'Transfer' },
            { key: 'split_bill', label: 'Split Bill' },
          ] as const
        ).map((item) => {
          const active = mode === item.key;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => {
                setMode(item.key);
                setErrorText(null);
              }}
              style={[
                styles.modeChip,
                {
                  backgroundColor: active ? tokens.accent : tokens.surface,
                  borderColor: active ? tokens.accent : tokens.borderControl,
                  borderRadius: radii.sm,
                },
              ]}
            >
              <Text
                style={[styles.chipText, { color: active ? tokens.onAccent : tokens.textPrimary }]}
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
      />

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: tokens.textSecondary }]}>
          {mode === 'transfer' ? 'From Wallet' : 'Wallet'}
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
                    backgroundColor: selected ? tokens.accent : tokens.surface,
                    borderColor: selected ? tokens.accent : tokens.borderControl,
                    borderRadius: radii.sm,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: selected ? tokens.onAccent : tokens.textPrimary },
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
          <Text style={[styles.label, { color: tokens.textSecondary }]}>To Wallet</Text>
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
                        backgroundColor: selected ? tokens.accent : tokens.surface,
                        borderColor: selected ? tokens.accent : tokens.borderControl,
                        borderRadius: radii.sm,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: selected ? tokens.onAccent : tokens.textPrimary },
                      ]}
                    >
                      {w.name}
                    </Text>
                  </Pressable>
                );
              })}
          </ScrollView>
          <Text style={[styles.label, { color: tokens.textSecondary }]}>
            Transfer Fee (optional)
          </Text>
          <TextInput
            value={feeText}
            onChangeText={setFeeText}
            keyboardType="numeric"
            placeholder="0"
            placeholderTextColor={tokens.textMuted}
            style={[
              styles.input,
              {
                backgroundColor: tokens.surface,
                borderColor: tokens.borderControl,
                color: tokens.textPrimary,
                borderRadius: radii.sm,
              },
            ]}
          />
        </View>
      ) : null}

      {mode !== 'transfer' ? (
        <View style={styles.fieldGroup}>
          <View style={styles.splitToggleRow}>
            <Text style={[styles.label, { color: tokens.textSecondary }]}>Category</Text>
            {mode === 'expense' ? (
              <View style={styles.switchWrap}>
                <Text style={[styles.label, { color: tokens.textSecondary }]}>
                  Split Categories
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
                        backgroundColor: selected ? tokens.accent : tokens.surface,
                        borderColor: selected ? tokens.accent : tokens.borderControl,
                        borderRadius: radii.sm,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: selected ? tokens.onAccent : tokens.textPrimary },
                      ]}
                    >
                      {cat.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <View style={styles.splitRowsBox}>
              {splitRows.map((row, idx) => (
                <View key={row.id} style={styles.splitInputRow}>
                  <Text style={[styles.splitCatLabel, { color: tokens.textPrimary }]}>
                    {filteredCategories.find((c) => c.id === row.categoryId)?.name ?? 'Category'}
                  </Text>
                  <TextInput
                    value={row.amountText}
                    onChangeText={(txt) =>
                      setSplitRows((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, amountText: txt } : item)),
                      )
                    }
                    keyboardType="numeric"
                    placeholder="Amount"
                    placeholderTextColor={tokens.textMuted}
                    style={[
                      styles.input,
                      styles.splitAmountInput,
                      {
                        backgroundColor: tokens.surface,
                        borderColor: tokens.borderControl,
                        color: tokens.textPrimary,
                        borderRadius: radii.sm,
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
          <Text style={[styles.label, { color: tokens.textSecondary }]}>
            Other Participants (comma separated)
          </Text>
          <TextInput
            value={participantsText}
            onChangeText={setParticipantsText}
            placeholder="e.g. Andi, Sinta"
            placeholderTextColor={tokens.textMuted}
            style={[
              styles.input,
              {
                backgroundColor: tokens.surface,
                borderColor: tokens.borderControl,
                color: tokens.textPrimary,
                borderRadius: radii.sm,
              },
            ]}
          />
          <View style={styles.modeRow}>
            {(['equal', 'exact', 'percentage'] as const).map((m) => (
              <Pressable
                key={m}
                accessibilityRole="button"
                onPress={() => setSplitBillMode(m)}
                style={[
                  styles.pillChip,
                  {
                    backgroundColor: splitBillMode === m ? tokens.surfaceElevated : tokens.surface,
                    borderColor: tokens.borderControl,
                    borderRadius: radii.sm,
                  },
                ]}
              >
                <Text style={[styles.chipText, { color: tokens.textPrimary }]}>
                  {m.charAt(0).toUpperCase() + m.slice(1)}
                </Text>
              </Pressable>
            ))}
          </View>
          {splitBillMode !== 'equal' ? (
            <View style={styles.splitRowsBox}>
              {splitBillParticipants.map((p) => (
                <View key={p.id} style={styles.splitInputRow}>
                  <Text style={[styles.splitCatLabel, { color: tokens.textPrimary }]}>
                    {p.name}
                  </Text>
                  <TextInput
                    value={customShares[p.id] ?? ''}
                    onChangeText={(txt) =>
                      setCustomShares((prev) => ({
                        ...prev,
                        [p.id]: txt,
                      }))
                    }
                    keyboardType="numeric"
                    placeholder={splitBillMode === 'exact' ? 'Amount' : '% (e.g. 50)'}
                    placeholderTextColor={tokens.textMuted}
                    style={[
                      styles.input,
                      styles.splitAmountInput,
                      {
                        backgroundColor: tokens.surface,
                        borderColor: tokens.borderControl,
                        color: tokens.textPrimary,
                        borderRadius: radii.sm,
                      },
                    ]}
                  />
                </View>
              ))}
            </View>
          ) : null}
          {splitBillPreview ? (
            <Text style={[styles.previewSummary, { color: tokens.accentText }]}>
              Your expense: {formatMoney(splitBillPreview.payerExpenseMinor, currencyCode)} ·
              Receivables created: {splitBillPreview.receivables.length} people (
              {formatMoney(splitBillPreview.advanceMinor, currencyCode)})
            </Text>
          ) : null}
        </View>
      ) : null}

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: tokens.textSecondary }]}>Merchant / Title</Text>
        <TextInput
          value={merchantName}
          onChangeText={setMerchantName}
          placeholder="e.g. Warung Makan or Monthly Groceries"
          placeholderTextColor={tokens.textMuted}
          style={[
            styles.input,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.borderControl,
              color: tokens.textPrimary,
              borderRadius: radii.sm,
            },
          ]}
        />
        <Text style={[styles.label, { color: tokens.textSecondary }]}>Note (optional)</Text>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="Optional details"
          placeholderTextColor={tokens.textMuted}
          style={[
            styles.input,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.borderControl,
              color: tokens.textPrimary,
              borderRadius: radii.sm,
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
          styles.saveButton,
          {
            backgroundColor: tokens.accent,
            borderRadius: radii.sm,
            opacity: pressed ? 0.85 : 1,
          },
        ]}
      >
        <Text style={[styles.saveButtonText, { color: tokens.onAccent }]}>Save Transaction</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { gap: spacing.md, paddingBottom: 48 },
  modeRow: { flexDirection: 'row', gap: TOUCH_TARGET_GAP_MIN_PX, flexWrap: 'wrap' },
  modeChip: {
    flex: 1,
    minWidth: 72,
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  hList: { gap: TOUCH_TARGET_GAP_MIN_PX },
  pillChip: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chipText: { fontSize: 13, fontWeight: '600' },
  fieldGroup: { gap: 8 },
  label: { fontSize: 13, fontWeight: '500' },
  splitToggleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  switchWrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  categoryWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: TOUCH_TARGET_GAP_MIN_PX },
  splitRowsBox: { gap: 8 },
  splitInputRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  splitCatLabel: { width: 120, fontSize: 13, fontWeight: '600' },
  splitAmountInput: { flex: 1 },
  input: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 15,
  },
  previewSummary: { fontSize: 13, fontWeight: '600' },
  errorText: { fontSize: 13, fontWeight: '600' },
  saveButton: {
    minHeight: 50,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  saveButtonText: { fontSize: 16, fontWeight: '700' },
});
