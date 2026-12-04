import { findDuplicateSuggestions, formatMoney } from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { mobileRepository } from '../db/repository';
import { useAppTheme } from '../hooks/useAppTheme';

interface TransactionLike {
  readonly id: string;
  readonly amountMinor: number;
  readonly occurredAt: string;
  readonly walletId: string;
  readonly merchantName: string | null;
}

export function DuplicateSuggestions({
  workspaceId,
  transactions,
  onDismissed,
}: {
  readonly workspaceId: string;
  readonly transactions: readonly TransactionLike[];
  readonly onDismissed: () => void;
}) {
  const { tokens } = useAppTheme();
  const [dismissed, setDismissed] = useState(
    () =>
      new Set(mobileRepository.listDuplicateDismissals(workspaceId).map((row) => row.signature)),
  );

  const pairs = findDuplicateSuggestions(transactions, dismissed);
  if (pairs.length === 0) {
    return null;
  }

  function dismiss(signature: string, transactionId: string) {
    mobileRepository.dismissDuplicateWithOutbox({
      workspaceId,
      signature,
      transactionId,
      dismissedBy: 'mobile-local',
    });
    setDismissed((prev) => new Set([...prev, signature]));
    onDismissed();
  }

  return (
    <View style={styles.wrapper}>
      {pairs.slice(0, 3).map((pair) => (
        <View
          key={`${pair.signature}:${pair.second.id}`}
          style={[
            styles.card,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.warning,
              borderRadius: radii.md,
              padding: spacing.md,
            },
          ]}
        >
          <Text style={[styles.title, { color: tokens.textPrimary }]}>Possible duplicate</Text>
          <Text style={[styles.body, { color: tokens.textSecondary }]}>
            {pair.first.merchantName ?? pair.first.occurredAt.slice(0, 10)} ·{' '}
            {formatMoney(pair.first.amountMinor, 'IDR')}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss duplicate suggestion"
            onPress={() => dismiss(pair.signature, pair.second.id)}
            style={[styles.btn, { borderColor: tokens.borderControl, borderRadius: radii.control }]}
          >
            <Text style={[styles.btnText, { color: tokens.textPrimary }]}>Dismiss</Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: 8, marginBottom: spacing.md },
  card: { borderWidth: 1, gap: 6 },
  title: { fontSize: 14, fontWeight: '700' },
  body: { fontSize: 12 },
  btn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 12,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  btnText: { fontSize: 12, fontWeight: '600' },
});
