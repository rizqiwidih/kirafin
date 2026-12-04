import { getUiCopy } from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { Tabs, useRouter } from 'expo-router';
import { Home, LayoutGrid, PieChart, Plus, Wallet } from 'lucide-react-native';
import { type ComponentProps, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WhiteBottomSheet } from '../../src/components/WhiteBottomSheet';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import { tabBarStyle } from '../../src/navigation/style';
import { usePreferencesStore, useSessionStore } from '../../src/stores';
import { triggerHaptic } from '../../src/utils/haptics';
import { canUseLedger } from '../../src/workspace/permissions';

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const LEFT_TAB_NAMES = new Set(['index', 'wallets']);
const RIGHT_TAB_NAMES = new Set(['budget', 'menu']);

function renderTabIcon(routeName: string, color: string) {
  switch (routeName) {
    case 'index':
      return <Home size={20} color={color} strokeWidth={2} />;
    case 'wallets':
      return <Wallet size={20} color={color} strokeWidth={2} />;
    case 'budget':
      return <PieChart size={20} color={color} strokeWidth={2} />;
    default:
      return <LayoutGrid size={20} color={color} strokeWidth={2} />;
  }
}

function KirafinBottomBar({ state, descriptors, navigation }: TabBarProps) {
  const { tokens } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const activeRole = useSessionStore((s) => s.activeRole);
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const bar = tabBarStyle(tokens);
  const [quickOpen, setQuickOpen] = useState(false);
  const isId = locale === 'id';

  const leftRoutes = state.routes.filter((r) => LEFT_TAB_NAMES.has(r.name));
  const rightRoutes = state.routes.filter((r) => RIGHT_TAB_NAMES.has(r.name));

  const renderTabButton = (route: (typeof state.routes)[number]) => {
    const index = state.routes.findIndex((r) => r.key === route.key);
    const { options } = descriptors[route.key] ?? {};
    const label = typeof options?.title === 'string' ? options.title : route.name;
    const isFocused = state.index === index;
    const iconColor = isFocused ? bar.activeLabel : tokens.textSecondary;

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
        style={[
          styles.tabItem,
          {
            backgroundColor: isFocused ? bar.activeTint : 'transparent',
            borderRadius: radii.full,
          },
        ]}
      >
        {renderTabIcon(route.name, iconColor)}
        <Text
          numberOfLines={1}
          style={[
            styles.tabLabel,
            {
              color: iconColor,
              fontFamily: isFocused ? 'Sora_700Bold' : 'Sora_500Medium',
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
      pointerEvents="box-none"
      style={[
        styles.dockWrapper,
        {
          bottom: Math.max(insets.bottom + 8, 12),
        },
      ]}
    >
      <View
        style={[
          styles.floatingCapsule,
          {
            height: bar.height,
            backgroundColor: bar.backgroundColor,
            borderColor: bar.borderColor,
            borderRadius: radii.full,
          },
        ]}
      >
        {leftRoutes.map(renderTabButton)}

        {canUseLedger(activeRole) ? (
          <View style={styles.fabSlot}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={locale === 'id' ? 'Catat Transaksi' : 'Add Transaction'}
              onPress={() => {
                void triggerHaptic('medium');
                setQuickOpen(true);
              }}
              style={({ pressed }) => [
                styles.fabButton,
                {
                  backgroundColor: tokens.accent,
                  borderRadius: radii.full,
                  opacity: pressed ? 0.88 : 1,
                  shadowColor: tokens.accent,
                  shadowOpacity: 0.45,
                  shadowRadius: 14,
                },
              ]}
            >
              <Plus size={24} color={tokens.onAccent} strokeWidth={2.75} />
            </Pressable>
          </View>
        ) : null}

        {rightRoutes.map(renderTabButton)}
      </View>

      <WhiteBottomSheet
        visible={quickOpen}
        onClose={() => setQuickOpen(false)}
        title={isId ? 'Catat cepat' : 'Quick capture'}
        subtitle={isId ? 'Pilih cara mencatat' : 'Choose how to log'}
      >
        {[
          {
            key: 'keypad',
            label: isId ? 'Keypad transaksi' : 'Transaction keypad',
            route: '/quick-add/keypad' as const,
          },
          {
            key: 'voice',
            label: isId ? 'Catat dengan suara' : 'Log by voice',
            route: '/quick-add/voice' as const,
          },
          {
            key: 'scan',
            label: isId ? 'Pindai struk' : 'Scan a receipt',
            route: '/quick-add/scan' as const,
          },
          {
            key: 'emoney',
            label: isId ? 'Baca kartu e-money' : 'Read an e-money card',
            route: '/wallets/scan-emoney' as const,
          },
        ].map((action) => (
          <Pressable
            key={action.key}
            accessibilityRole="button"
            onPress={() => {
              setQuickOpen(false);
              router.push(action.route);
            }}
            style={[
              styles.quickRow,
              { borderColor: tokens.borderSubtle, borderRadius: radii.control },
            ]}
          >
            <Text style={[styles.quickText, { color: tokens.textPrimary }]}>{action.label}</Text>
          </Pressable>
        ))}
      </WhiteBottomSheet>
    </View>
  );
}

export default function TabLayout() {
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const copy = getUiCopy(locale);

  return (
    <Tabs
      tabBar={(props) => <KirafinBottomBar {...props} />}
      screenOptions={{
        headerShown: false,
      }}
    >
      <Tabs.Screen name="index" options={{ title: copy.home.homeTab }} />
      <Tabs.Screen name="wallets" options={{ title: copy.home.walletsTab }} />
      <Tabs.Screen name="budget" options={{ title: copy.home.budgetTab }} />
      <Tabs.Screen name="menu" options={{ title: copy.home.menuTab }} />
      <Tabs.Screen
        name="transactions"
        options={{
          title: locale === 'id' ? 'Transaksi' : 'Transactions',
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  dockWrapper: {
    position: 'absolute',
    left: 14,
    right: 14,
    alignItems: 'center',
  },
  floatingCapsule: {
    width: '100%',
    maxWidth: 460,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    elevation: 10,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
  },
  tabItem: {
    flex: 1,
    minHeight: TOUCH_TARGET_MIN_PX,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  tabLabel: {
    fontSize: 10,
    includeFontPadding: false,
  },
  fabSlot: {
    width: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabButton: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
  },
  quickRow: {
    minHeight: 56,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
  },
  quickText: { fontSize: 14, fontWeight: '600' },
});
