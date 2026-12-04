import { buildStatement, formatMoney } from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { EmptyStateCard } from '../../src/components/StateViews';
import { ScreenHeader, SectionHeader } from '../../src/components/v2/Headers';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import { usePreferencesStore, useSessionStore } from '../../src/stores';

function currentCycleKey(): string {
  return new Date().toISOString().slice(0, 7);
}

export default function CardStatementScreen() {
  const { tokens } = useAppTheme();
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const currentUser = useSessionStore((s) => s.user);
  const activeRole = useSessionStore((s) => s.activeRole);
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const isId = locale === 'id';

  const wallets = activeWorkspaceId
    ? mobileRepository.listWallets({
        workspaceId: activeWorkspaceId,
        role: activeRole,
        userId: currentUser.id,
      })
    : [];
  const cards = wallets.filter((wallet) => wallet.type === 'credit_card' && !wallet.deletedAt);
  const banks = wallets.filter((wallet) => wallet.type === 'bank' && !wallet.deletedAt);

  const [cardId, setCardId] = useState(cards[0]?.id ?? '');
  const [bankId, setBankId] = useState(banks[0]?.id ?? '');
  const [status, setStatus] = useState<string | null>(null);

  const cycleKey = currentCycleKey();
  const card = cards.find((wallet) => wallet.id === cardId);
  const transactions = useMemo(
    () =>
      activeWorkspaceId && cardId
        ? mobileRepository
            .listTransactions({
              workspaceId: activeWorkspaceId,
              role: activeRole,
              userId: currentUser.id,
            })
            .filter((tx) => tx.walletId === cardId || tx.counterpartyWalletId === cardId)
        : [],
    [activeWorkspaceId, activeRole, currentUser.id, cardId],
  );

  const statement = card
    ? buildStatement({
        walletId: card.id,
        cycleKey,
        closingDay: card.statementDay ?? 25,
        dueDay: card.dueDay ?? 10,
        currencyCode: card.currencyCode,
        transactions: transactions.map((tx) => ({
          id: tx.id,
          amountMinor: tx.amountMinor,
          occurredAt: tx.occurredAt,
          type: tx.type as 'expense' | 'income' | 'transfer',
          installmentGroupId: tx.installmentGroupId,
          walletId: tx.walletId,
          counterpartyWalletId: tx.counterpartyWalletId,
        })),
      })
    : null;

  function handleSave() {
    if (!activeWorkspaceId || !statement) return;
    mobileRepository.saveCardStatementWithOutbox({
      workspaceId: activeWorkspaceId,
      walletId: statement.walletId,
      cycleKey: statement.cycleKey,
      statementMinor: statement.statementMinor,
      minimumDueMinor: statement.minimumDueMinor,
      closeDate: statement.closeDate,
      dueDate: statement.dueDate,
    });
    setStatus(isId ? 'Tagihan disimpan.' : 'Statement saved.');
  }

  function handlePay() {
    if (!activeWorkspaceId || !statement || !bankId) return;
    const saved = mobileRepository
      .listCardStatements(activeWorkspaceId)
      .find((row) => row.walletId === statement.walletId && row.cycleKey === statement.cycleKey);
    if (!saved) {
      setStatus(isId ? 'Simpan tagihan dulu.' : 'Save the statement first.');
      return;
    }
    if (saved.paidAt) {
      setStatus(isId ? 'Tagihan sudah dibayar.' : 'Statement already paid.');
      return;
    }
    mobileRepository.payCardStatementWithOutbox({
      workspaceId: activeWorkspaceId,
      statementId: saved.id,
      sourceWalletId: bankId,
      amountMinor: saved.statementMinor,
      createdBy: currentUser.id,
    });
    setStatus(isId ? 'Pembayaran tercatat.' : 'Payment recorded.');
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: tokens.bg }]}
      contentContainerStyle={[styles.content, { padding: spacing.md }]}
    >
      <ScreenHeader title={isId ? 'Tagihan kartu kredit' : 'Credit card statement'} />

      {cards.length === 0 || !statement ? (
        <EmptyStateCard
          title={isId ? 'Tidak ada kartu kredit' : 'No credit card'}
          cause={isId ? 'Tambahkan dompet kartu kredit dulu.' : 'Add a credit card wallet first.'}
        />
      ) : (
        <>
          <View style={styles.sectionBlock}>
            <SectionHeader title={isId ? 'Kartu' : 'Card'} />
            <View style={styles.chipRow}>
              {cards.map((wallet) => {
                const active = wallet.id === cardId;
                return (
                  <Pressable
                    key={wallet.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setCardId(wallet.id)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? tokens.accent : tokens.surfaceElevated,
                        borderColor: active ? tokens.accent : tokens.borderControl,
                        borderRadius: radii.pill,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.btnText,
                        { color: active ? tokens.onAccent : tokens.textPrimary },
                      ]}
                    >
                      {wallet.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View
            style={[
              styles.card,
              {
                backgroundColor: tokens.surface,
                borderColor: tokens.borderSubtle,
                borderRadius: radii.card,
                padding: spacing.md,
              },
            ]}
          >
            <Text style={[styles.meta, { color: tokens.textSecondary }]}>{cycleKey}</Text>
            <Text style={[styles.amount, { color: tokens.textPrimary }]}>
              {formatMoney(statement.statementMinor, card?.currencyCode ?? 'IDR')}
            </Text>
            <Text style={[styles.meta, { color: tokens.textSecondary }]}>
              {isId ? 'Minimum' : 'Minimum due'}:{' '}
              {formatMoney(statement.minimumDueMinor, card?.currencyCode ?? 'IDR')}
            </Text>
            <Text style={[styles.meta, { color: tokens.textSecondary }]}>
              {statement.closeDate} → {statement.dueDate}
            </Text>
          </View>

          <View style={styles.sectionBlock}>
            <SectionHeader title={isId ? 'Bayar dari' : 'Pay from'} />
            <View style={styles.chipRow}>
              {banks.map((wallet) => {
                const active = wallet.id === bankId;
                return (
                  <Pressable
                    key={wallet.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setBankId(wallet.id)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? tokens.accent : tokens.surfaceElevated,
                        borderColor: active ? tokens.accent : tokens.borderControl,
                        borderRadius: radii.pill,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.btnText,
                        { color: active ? tokens.onAccent : tokens.textPrimary },
                      ]}
                    >
                      {wallet.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.actionRow}>
            <Pressable
              accessibilityRole="button"
              onPress={handleSave}
              style={[styles.btn, { backgroundColor: tokens.accent, borderRadius: radii.pill }]}
            >
              <Text style={[styles.btnText, { color: tokens.onAccent }]}>
                {isId ? 'Simpan tagihan' : 'Save statement'}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={handlePay}
              style={[
                styles.btn,
                {
                  backgroundColor: tokens.surfaceElevated,
                  borderColor: tokens.borderControl,
                  borderRadius: radii.pill,
                },
              ]}
            >
              <Text style={[styles.btnText, { color: tokens.textPrimary }]}>
                {isId ? 'Bayar penuh' : 'Pay in full'}
              </Text>
            </Pressable>
          </View>

          {status ? (
            <Text style={[styles.meta, { color: tokens.accentText }]}>{status}</Text>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { gap: spacing.md, paddingBottom: 40 },
  sectionBlock: { gap: spacing.xs },
  card: { borderWidth: 1, gap: spacing.xs },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  chip: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
  },
  actionRow: { flexDirection: 'row', gap: spacing.xs },
  btn: {
    flex: 1,
    minHeight: TOUCH_TARGET_MIN_PX,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: 'transparent',
    justifyContent: 'center',
    alignItems: 'center',
  },
  btnText: { fontSize: 13, fontWeight: '600' },
  amount: { fontSize: 28, fontWeight: '600', fontVariant: ['tabular-nums'] },
  meta: { fontSize: 12 },
});
