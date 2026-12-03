import { breakpoints, radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { Tabs, useRouter } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import { useLockStore, useSessionStore, useSyncStore } from '../../src/stores';

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

function KirafinBottomBar({ state, descriptors, navigation }: TabBarProps) {
  const { tokens } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const activeRole = useSessionStore((s) => s.activeRole);

  const routes = state.routes;
  const leftRoutes = routes.slice(0, 2);
  const rightRoutes = routes.slice(2, 4);

  const renderTabButton = (route: (typeof routes)[number], index: number) => {
    const { options } = descriptors[route.key] ?? {};
    const label = typeof options?.title === 'string' ? options.title : route.name;
    const isFocused = state.index === index;

    return (
      <Pressable
        key={route.key}
        accessibilityRole="tab"
        accessibilityState={{ selected: isFocused }}
        accessibilityLabel={label}
        onPress={() => {
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!isFocused && !event.defaultPrevented) {
            navigation.navigate(route.name);
          }
        }}
        style={styles.tabItem}
      >
        <View
          style={[
            styles.activeBar,
            { backgroundColor: isFocused ? tokens.accentText : 'transparent' },
          ]}
        />
        <Text
          numberOfLines={1}
          style={[
            styles.tabLabel,
            {
              color: isFocused ? tokens.accentText : tokens.textSecondary,
              fontWeight: isFocused ? '700' : '500',
            },
          ]}
        >
          {label}
        </Text>
      </Pressable>
    );
  };

  return (
    <View
      style={[
        styles.barContainer,
        {
          backgroundColor: tokens.surface,
          borderTopColor: tokens.borderSubtle,
          paddingBottom: Math.max(insets.bottom, 8),
          minHeight: breakpoints.mobileBottomNavHeight + insets.bottom,
        },
      ]}
    >
      {leftRoutes.map((route, idx) => renderTabButton(route, idx))}

      {activeRole !== 'viewer' ? (
        <View style={styles.fabSlot}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add Transaction"
            onPress={() => router.push('/quick-add/keypad')}
            style={({ pressed }) => [
              styles.fabButton,
              {
                backgroundColor: tokens.accent,
                borderRadius: radii.full,
                opacity: pressed ? 0.9 : 1,
              },
            ]}
          >
            <Text style={[styles.fabText, { color: tokens.onAccent }]}>+</Text>
          </Pressable>
        </View>
      ) : null}

      {rightRoutes.map((route, idx) => renderTabButton(route, idx + 2))}
    </View>
  );
}

export default function TabLayout() {
  const { tokens } = useAppTheme();
  const router = useRouter();
  const workspaces = useSessionStore((s) => s.workspaces);
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const pendingOutboxCount = useSyncStore((s) => s.pendingOutboxCount);
  const hasConfiguredPin = useLockStore((s) => s.hasConfiguredPin);

  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];

  const headerLeft = () => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Switch Workspace"
      onPress={() => router.push('/workspace/switcher')}
      style={[
        styles.workspacePill,
        {
          backgroundColor: tokens.surfaceElevated,
          borderColor: tokens.borderControl,
          borderRadius: radii.md,
        },
      ]}
    >
      <Text numberOfLines={1} style={[styles.workspacePillText, { color: tokens.textPrimary }]}>
        {activeWs ? activeWs.name : 'Workspace'}
      </Text>
      <Text style={[styles.workspaceChevron, { color: tokens.textMuted }]}>v</Text>
    </Pressable>
  );

  const headerRight = () => (
    <View style={styles.headerRight}>
      {pendingOutboxCount > 0 ? (
        <Text style={[styles.outboxText, { color: tokens.textMuted }]}>
          {pendingOutboxCount} pending
        </Text>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Account"
        onPress={() => router.push('/(auth)/login')}
        style={[
          styles.pinChip,
          {
            backgroundColor: tokens.surfaceElevated,
            borderColor: tokens.borderControl,
            borderRadius: radii.sm,
          },
        ]}
      >
        <Text style={[styles.pinChipText, { color: tokens.textPrimary }]}>Account</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={hasConfiguredPin ? 'Lock App' : 'Set up PIN Lock'}
        onPress={() => router.push('/(auth)/pin-lock')}
        style={[
          styles.pinChip,
          {
            backgroundColor: tokens.surfaceElevated,
            borderColor: tokens.borderControl,
            borderRadius: radii.sm,
          },
        ]}
      >
        <Text style={[styles.pinChipText, { color: tokens.textPrimary }]}>
          {hasConfiguredPin ? 'Lock' : 'PIN'}
        </Text>
      </Pressable>
    </View>
  );

  return (
    <Tabs
      tabBar={(props) => <KirafinBottomBar {...props} />}
      screenOptions={{
        headerStyle: { backgroundColor: tokens.surface },
        headerTintColor: tokens.textPrimary,
        headerTitle: '',
        headerLeft,
        headerRight,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="transactions" options={{ title: 'Ledger' }} />
      <Tabs.Screen name="budget" options={{ title: 'Budget' }} />
      <Tabs.Screen name="wallets" options={{ title: 'Wallets' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  barContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    paddingHorizontal: spacing.xs,
    paddingTop: 6,
  },
  tabItem: {
    flex: 1,
    minHeight: TOUCH_TARGET_MIN_PX,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  activeBar: {
    width: 24,
    height: 3,
    borderRadius: 999,
  },
  tabLabel: {
    fontSize: 12,
  },
  fabSlot: {
    width: 68,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabButton: {
    width: 56,
    height: 56,
    marginTop: -22,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  fabText: {
    fontSize: 28,
    fontWeight: '700',
    lineHeight: 30,
  },
  workspacePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: TOUCH_TARGET_MIN_PX,
    maxWidth: 168,
    marginLeft: spacing.md,
    paddingHorizontal: 12,
    borderWidth: 1,
  },
  workspacePillText: {
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
  },
  workspaceChevron: {
    fontSize: 11,
    fontWeight: '700',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginRight: spacing.md,
  },
  outboxText: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  pinChip: {
    minHeight: TOUCH_TARGET_MIN_PX,
    paddingHorizontal: 12,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pinChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
});
