import { formatMoney, parseMoneyInputOrZero } from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { EmptyStateCard } from '../../src/components/StateViews';
import { ScreenHeader, SectionHeader } from '../../src/components/v2/Headers';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import { useInvalidateWorkspace } from '../../src/hooks/useLedgerData';
import { usePreferencesStore, useSessionStore } from '../../src/stores';

export default function CoupleLoansScreen() {
  const { tokens } = useAppTheme();
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const currentUser = useSessionStore((s) => s.user);
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const invalidate = useInvalidateWorkspace();
  const isId = locale === 'id';

  const members = activeWorkspaceId
    ? mobileRepository.listWorkspaceMembers(activeWorkspaceId).filter((m) => !m.deletedAt)
    : [];
  const [loans, setLoans] = useState(() =>
    activeWorkspaceId ? mobileRepository.listCoupleLoans(activeWorkspaceId) : [],
  );
  const [borrowerId, setBorrowerId] = useState<string>('');
  const [amountText, setAmountText] = useState('');
  const [note, setNote] = useState('');
  const [paymentText, setPaymentText] = useState<Record<string, string>>({});

  const refresh = () => {
    if (!activeWorkspaceId) return;
    setLoans(mobileRepository.listCoupleLoans(activeWorkspaceId));
  };

  async function handleCreate() {
    if (!activeWorkspaceId || !borrowerId || parseMoneyInputOrZero(amountText) <= 0) return;
    const principal = parseMoneyInputOrZero(amountText);
    mobileRepository.upsertCoupleLoanWithOutbox({
      workspaceId: activeWorkspaceId,
      lenderUserId: currentUser.id,
      borrowerUserId: borrowerId,
      principalMinor: principal,
      remainingMinor: principal,
      note: note.trim() || null,
    });
    setAmountText('');
    setNote('');
    refresh();
    await invalidate(activeWorkspaceId);
  }

  async function handlePay(loanId: string, remainingMinor: number) {
    if (!activeWorkspaceId) return;
    const amount = parseMoneyInputOrZero(paymentText[loanId] ?? '');
    if (amount <= 0) return;
    mobileRepository.recordCoupleLoanPaymentWithOutbox({
      workspaceId: activeWorkspaceId,
      loanId,
      amountMinor: Math.min(amount, remainingMinor),
    });
    setPaymentText((prev) => ({ ...prev, [loanId]: '' }));
    refresh();
    await invalidate(activeWorkspaceId);
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: tokens.bg }]}
      contentContainerStyle={[styles.content, { padding: spacing.md }]}
    >
      <ScreenHeader
        title={isId ? 'Pinjaman pasangan' : 'Couple loans'}
        subtitle={
          isId
            ? 'Pelacakan saja. Saldo dompet tidak berubah.'
            : 'Tracking only. No wallet balance changes.'
        }
      />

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
        <SectionHeader title={isId ? 'Pinjam ke anggota' : 'Lend to a member'} />
        <View style={styles.chipRow}>
          {members
            .filter((member) => member.userId !== currentUser.id)
            .map((member) => {
              const active = borrowerId === member.userId;
              return (
                <Pressable
                  key={member.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => setBorrowerId(member.userId)}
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
                    {member.userId.slice(-6)}
                  </Text>
                </Pressable>
              );
            })}
        </View>
        <TextInput
          value={amountText}
          onChangeText={setAmountText}
          keyboardType="number-pad"
          placeholder="100000"
          placeholderTextColor={tokens.textMuted}
          style={[
            styles.input,
            {
              color: tokens.textPrimary,
              borderColor: tokens.borderControl,
              borderRadius: radii.control,
            },
          ]}
        />
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder={isId ? 'Catatan' : 'Note'}
          placeholderTextColor={tokens.textMuted}
          style={[
            styles.input,
            {
              color: tokens.textPrimary,
              borderColor: tokens.borderControl,
              borderRadius: radii.control,
            },
          ]}
        />
        <Pressable
          accessibilityRole="button"
          onPress={() => void handleCreate()}
          style={[styles.primaryBtn, { backgroundColor: tokens.accent, borderRadius: radii.pill }]}
        >
          <Text style={[styles.btnText, { color: tokens.onAccent }]}>
            {isId ? 'Simpan pinjaman' : 'Save loan'}
          </Text>
        </Pressable>
      </View>

      {loans.length === 0 ? (
        <EmptyStateCard
          title={isId ? 'Belum ada pinjaman' : 'No loans yet'}
          cause={
            isId
              ? 'Catat pinjaman pertama antar anggota.'
              : 'Record the first loan between members.'
          }
        />
      ) : (
        <View style={styles.sectionBlock}>
          <SectionHeader title={isId ? 'Daftar pinjaman' : 'Loans'} />
          {loans.map((loan) => (
            <View
              key={loan.id}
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
              <Text style={[styles.loanTitle, { color: tokens.textPrimary }]}>
                {formatMoney(loan.remainingMinor, 'IDR')} /{' '}
                {formatMoney(loan.principalMinor, 'IDR')}
              </Text>
              <Text style={[styles.meta, { color: tokens.textSecondary }]}>
                {loan.status} · {loan.borrowerUserId.slice(-6)}
              </Text>
              <View style={styles.payRow}>
                <TextInput
                  value={paymentText[loan.id] ?? ''}
                  onChangeText={(text) => setPaymentText((prev) => ({ ...prev, [loan.id]: text }))}
                  keyboardType="number-pad"
                  placeholder={isId ? 'Jumlah bayar' : 'Payment amount'}
                  placeholderTextColor={tokens.textMuted}
                  style={[
                    styles.input,
                    styles.payInput,
                    {
                      color: tokens.textPrimary,
                      borderColor: tokens.borderControl,
                      borderRadius: radii.control,
                    },
                  ]}
                />
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void handlePay(loan.id, loan.remainingMinor)}
                  style={[
                    styles.primaryBtn,
                    styles.payBtn,
                    { backgroundColor: tokens.accent, borderRadius: radii.pill },
                  ]}
                >
                  <Text style={[styles.btnText, { color: tokens.onAccent }]}>
                    {isId ? 'Bayar' : 'Pay'}
                  </Text>
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { gap: spacing.md, paddingBottom: 40 },
  sectionBlock: { gap: spacing.xs },
  card: { borderWidth: 1, gap: spacing.sm },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  chip: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
  },
  input: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: spacing.sm,
    fontSize: 14,
  },
  primaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'flex-start',
  },
  payRow: { flexDirection: 'row', gap: spacing.xs, alignItems: 'center' },
  payInput: { flex: 1 },
  payBtn: { alignSelf: 'stretch' },
  loanTitle: { fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
  meta: { fontSize: 12 },
  btnText: { fontSize: 13, fontWeight: '600' },
});
