import { formatMoney } from '@kirafin/core';
import { radii, spacing } from '@kirafin/ui';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import { useSessionStore } from '../../src/stores';

export default function CoupleWalletsScreen() {
  const { tokens } = useAppTheme();
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const currentUser = useSessionStore((s) => s.user);
  const activeRole = useSessionStore((s) => s.activeRole);
  const wallets = useMemo(
    () =>
      activeWorkspaceId
        ? mobileRepository.listWallets({
            workspaceId: activeWorkspaceId,
            role: activeRole,
            userId: currentUser.id,
          })
        : [],
    [activeWorkspaceId, activeRole, currentUser.id],
  );

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: tokens.bg }]}
      contentContainerStyle={[styles.content, { padding: spacing.md }]}
    >
      <Text style={[styles.title, { color: tokens.textPrimary }]}>Shared wallets</Text>
      {wallets.map((wallet) => (
        <View
          key={wallet.id}
          style={[
            styles.row,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderRadius: radii.md,
              padding: spacing.md,
            },
          ]}
        >
          <Text style={[styles.name, { color: tokens.textPrimary }]}>{wallet.name}</Text>
          <Text style={[styles.amount, { color: tokens.textSecondary }]}>
            {formatMoney(wallet.cachedBalanceMinor, wallet.currencyCode)}
          </Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { gap: spacing.sm, paddingBottom: 40 },
  title: { fontSize: 20, fontWeight: '700', marginBottom: 8 },
  row: { borderWidth: 1, flexDirection: 'row', justifyContent: 'space-between' },
  name: { fontSize: 14, fontWeight: '600' },
  amount: { fontSize: 13 },
});
