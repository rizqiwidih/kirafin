import { formatMoney } from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { ScreenHeader, SectionHeader } from '../../src/components/v2/Headers';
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
      <ScreenHeader title="Shared wallets" />
      <View style={styles.sectionBlock}>
        <SectionHeader title="Wallets" />
        <View
          style={[
            styles.card,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderRadius: radii.card,
            },
          ]}
        >
          {wallets.map((wallet, index) => (
            <View
              key={wallet.id}
              style={[
                styles.row,
                index > 0 ? { borderTopWidth: 1, borderTopColor: tokens.borderSubtle } : null,
              ]}
            >
              <Text style={[styles.name, { color: tokens.textPrimary }]}>{wallet.name}</Text>
              <Text style={[styles.amount, { color: tokens.textSecondary }]}>
                {formatMoney(wallet.cachedBalanceMinor, wallet.currencyCode)}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { gap: spacing.md, paddingBottom: 40 },
  sectionBlock: { gap: spacing.xs },
  card: { borderWidth: 1, overflow: 'hidden' },
  row: {
    minHeight: TOUCH_TARGET_MIN_PX,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  name: { flex: 1, fontSize: 14, fontWeight: '600' },
  amount: { fontSize: 13, fontVariant: ['tabular-nums'] },
});
