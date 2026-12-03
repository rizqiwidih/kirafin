import { getUiCopy } from '@kirafin/core';
import { breakpoints, radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { Tabs, useRouter } from 'expo-router';
import {
  ArrowLeftRight,
  ChevronDown,
  Home,
  PieChart,
  Plus,
  Settings,
  Wallet,
} from 'lucide-react-native';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import {
  getNicknameInitials,
  usePreferencesStore,
  useSessionStore,
  useSyncStore,
} from '../../src/stores';
import { triggerHaptic } from '../../src/utils/haptics';

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

function renderTabIcon(routeName: string, color: string) {
  switch (routeName) {
    case 'index':
      return <Home size={20} color={color} strokeWidth={2} />;
    case 'transactions':
      return <ArrowLeftRight size={20} color={color} strokeWidth={2} />;
    case 'budget':
      return <PieChart size={20} color={color} strokeWidth={2} />;
    default:
      return <Wallet size={20} color={color} strokeWidth={2} />;
  }
}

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
    const iconColor = isFocused ? tokens.accentText : tokens.textSecondary;

    return (
      <Pressable
        key={route.key}
        accessibilityRole="tab"
        accessibilityState={{ selected: isFocused }}
        accessibilityLabel={label}
        onPress={() => {
          void triggerHaptic('light');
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
        {renderTabIcon(route.name, iconColor)}
        <Text
          numberOfLines={1}
          style={[
            styles.tabLabel,
            {
              color: iconColor,
              fontFamily: isFocused ? 'PlusJakartaSans_700Bold' : 'PlusJakartaSans_500Medium',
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
            accessibilityLabel="Catat Transaksi"
            onPress={() => {
              void triggerHaptic('medium');
              router.push('/quick-add/keypad');
            }}
            style={({ pressed }) => [
              styles.fabButton,
              {
                backgroundColor: tokens.accent,
                borderRadius: radii.full,
                opacity: pressed ? 0.9 : 1,
              },
            ]}
          >
            <Plus size={26} color={tokens.onAccent} strokeWidth={2.6} />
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
  const activeRole = useSessionStore((s) => s.activeRole);
  const user = useSessionStore((s) => s.user);
  const nickname = usePreferencesStore((s) => s.nickname);
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const pendingOutboxCount = useSyncStore((s) => s.pendingOutboxCount);

  const copy = getUiCopy(locale);
  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];
  const initials = getNicknameInitials(nickname, user.displayName);

  const headerLeft = () => (
    <View style={styles.headerLeftGroup}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.common.settings}
        onPress={() => {
          void triggerHaptic('light');
          router.push('/settings');
        }}
        style={[
          styles.avatarButton,
          { backgroundColor: tokens.avatarBg, borderRadius: radii.full },
        ]}
      >
        <Text style={[styles.avatarInitials, { color: tokens.avatarText }]}>{initials}</Text>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Ganti Workspace"
        onPress={() => {
          void triggerHaptic('light');
          router.push('/workspace/switcher');
        }}
        style={[
          styles.workspacePill,
          {
            backgroundColor: tokens.surfaceElevated,
            borderColor: tokens.borderSubtle,
            borderRadius: radii.full,
          },
        ]}
      >
        <Text numberOfLines={1} style={[styles.workspacePillText, { color: tokens.textPrimary }]}>
          {activeWs ? activeWs.name : 'Workspace'}
        </Text>
        <ChevronDown size={14} color={tokens.textSecondary} strokeWidth={2} />
      </Pressable>
    </View>
  );

  const headerRight = () => (
    <View style={styles.headerRight}>
      {pendingOutboxCount > 0 ? (
        <View
          style={[
            styles.outboxBadge,
            { backgroundColor: tokens.surfaceElevated, borderRadius: radii.full },
          ]}
        >
          <Text style={[styles.outboxText, { color: tokens.textSecondary }]}>
            {pendingOutboxCount}
          </Text>
        </View>
      ) : null}

      {activeRole !== 'viewer' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.common.addAction}
          onPress={() => {
            void triggerHaptic('light');
            router.push('/quick-add/keypad');
          }}
          style={({ pressed }) => [
            styles.addPill,
            {
              backgroundColor: tokens.accent,
              borderRadius: radii.full,
              opacity: pressed ? 0.88 : 1,
            },
          ]}
        >
          <Text style={[styles.addPillText, { color: tokens.onAccent }]}>
            {copy.common.addAction}
          </Text>
        </Pressable>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.common.settings}
        onPress={() => {
          void triggerHaptic('light');
          router.push('/settings');
        }}
        style={({ pressed }) => [
          styles.iconBtn,
          {
            backgroundColor: tokens.surfaceElevated,
            borderRadius: radii.full,
            opacity: pressed ? 0.8 : 1,
          },
        ]}
      >
        <Settings size={18} color={tokens.textPrimary} strokeWidth={1.85} />
      </Pressable>
    </View>
  );

  return (
    <Tabs
      tabBar={(props) => <KirafinBottomBar {...props} />}
      screenOptions={{
        headerStyle: { backgroundColor: tokens.bg },
        headerShadowVisible: false,
        headerTintColor: tokens.textPrimary,
        headerTitle: '',
        headerLeft,
        headerRight,
      }}
    >
      <Tabs.Screen name="index" options={{ title: locale === 'id' ? 'Beranda' : 'Home' }} />
      <Tabs.Screen
        name="transactions"
        options={{ title: locale === 'id' ? 'Transaksi' : 'Ledger' }}
      />
      <Tabs.Screen name="budget" options={{ title: locale === 'id' ? 'Anggaran' : 'Budget' }} />
      <Tabs.Screen name="wallets" options={{ title: locale === 'id' ? 'Dompet' : 'Wallets' }} />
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
  tabLabel: {
    fontSize: 11,
  },
  fabSlot: {
    width: 68,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabButton: {
    width: 54,
    height: 54,
    marginTop: -22,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  headerLeftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginLeft: spacing.md,
  },
  avatarButton: {
    width: TOUCH_TARGET_MIN_PX,
    height: TOUCH_TARGET_MIN_PX,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 15,
    fontWeight: '700',
  },
  workspacePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: TOUCH_TARGET_MIN_PX,
    maxWidth: 140,
    paddingHorizontal: 14,
    borderWidth: 1,
  },
  workspacePillText: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginRight: spacing.md,
  },
  outboxBadge: {
    minWidth: 28,
    height: 28,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outboxText: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  addPill: {
    minHeight: TOUCH_TARGET_MIN_PX,
    paddingHorizontal: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  addPillText: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 13,
    fontWeight: '700',
  },
  iconBtn: {
    width: TOUCH_TARGET_MIN_PX,
    height: TOUCH_TARGET_MIN_PX,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
