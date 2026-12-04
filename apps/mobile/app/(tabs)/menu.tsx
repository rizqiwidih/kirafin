import { getUiCopy } from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useRouter } from 'expo-router';
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  Camera,
  CreditCard,
  FileSpreadsheet,
  type LucideIcon,
  MessageSquare,
  Mic,
  Settings,
  Target,
  TrendingUp,
  Users,
} from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import { getNicknameInitials, usePreferencesStore, useSessionStore } from '../../src/stores';
import { triggerHaptic } from '../../src/utils/haptics';

interface MenuTileItem {
  readonly key: string;
  readonly icon: LucideIcon;
  readonly title: string;
  readonly desc: string;
  readonly route:
    | '/(tabs)/transactions'
    | '/ai/chat'
    | '/notifications/rules'
    | '/reports'
    | '/planning'
    | '/planning/investments'
    | '/quick-add/scan'
    | '/quick-add/voice'
    | '/wallets/scan-emoney'
    | '/import-export'
    | '/workspace/switcher'
    | '/couple'
    | '/settings';
  readonly accent?: boolean;
}

export default function MenuHubScreen() {
  const { tokens } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const nickname = usePreferencesStore((s) => s.nickname);
  const user = useSessionStore((s) => s.user);
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const workspaces = useSessionStore((s) => s.workspaces);
  const isId = locale === 'id';
  const copy = getUiCopy(locale);

  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];
  const initials = getNicknameInitials(nickname, user.displayName);

  const sections: ReadonlyArray<{
    readonly title: string;
    readonly items: readonly MenuTileItem[];
  }> = [
    ...(activeWs?.type === 'couple'
      ? [
          {
            title: isId ? 'Ruang Pasangan' : 'Couple Space',
            items: [
              {
                key: 'couple',
                icon: Users,
                title: isId ? 'Hub Pasangan' : 'Couple Hub',
                desc: isId ? 'Target, dompet & review' : 'Goals, wallets & review',
                route: '/couple' as const,
              },
            ],
          },
        ]
      : []),
    {
      title: isId ? 'Catat & Transaksi' : 'Ledger & Quick Capture',
      items: [
        {
          key: 'transactions',
          icon: ArrowLeftRight,
          title: isId ? 'Semua Transaksi' : 'All Transactions',
          desc: isId ? 'Cari, filter & duplikat' : 'Search, filter & duplicate',
          route: '/(tabs)/transactions',
          accent: true,
        },
        {
          key: 'scan',
          icon: Camera,
          title: isId ? 'Pindai Struk' : 'Scan Receipt',
          desc: isId ? 'Ekstrak item foto' : 'Extract receipt items',
          route: '/quick-add/scan',
        },
        {
          key: 'voice',
          icon: Mic,
          title: isId ? 'Catat Suara' : 'Voice Entry',
          desc: isId ? 'Ucapkan transaksi cepat' : 'Log by voice note',
          route: '/quick-add/voice',
        },
        {
          key: 'nfc',
          icon: CreditCard,
          title: isId ? 'Pindai e-Money' : 'Scan e-Money',
          desc: isId ? 'Flazz, e-money, TapCash' : 'NFC balance & history',
          route: '/wallets/scan-emoney',
        },
      ],
    },
    {
      title: isId ? 'Analisis & Rencana' : 'Analytics & Planning',
      items: [
        {
          key: 'reports',
          icon: BarChart3,
          title: copy.home.reportsShortcut,
          desc: isId ? 'Arus kas, skor & streak' : 'Cashflow, score & streaks',
          route: '/reports',
        },
        {
          key: 'kira',
          icon: MessageSquare,
          title: isId ? 'Tanya Kira AI' : 'Ask Kira AI',
          desc: isId ? 'Review & draf cerdas' : 'Insights & draft helper',
          route: '/ai/chat',
        },
        {
          key: 'planning',
          icon: Target,
          title: isId ? 'Target & Tagihan' : 'Goals & Bills',
          desc: isId ? 'Tabungan, tagihan, utang' : 'Goals, bills & debts',
          route: '/planning',
        },
        {
          key: 'investments',
          icon: TrendingUp,
          title: isId ? 'Investasi & Emas' : 'Investments & FX',
          desc: isId ? 'Emas, kurs, kripto & aset' : 'Gold, FX, crypto & assets',
          route: '/planning/investments',
        },
      ],
    },
    {
      title: isId ? 'Otomatisasi & Akun' : 'Automation & Account',
      items: [
        {
          key: 'notif',
          icon: Bell,
          title: isId ? 'Notifikasi Bank' : 'Bank Notifications',
          desc: isId ? 'Auto-catat mutasi HP' : 'On-device bank capture',
          route: '/notifications/rules',
        },
        {
          key: 'import',
          icon: FileSpreadsheet,
          title: isId ? 'Impor & Ekspor' : 'Import & Export',
          desc: isId ? 'CSV bank & PDF mutasi' : 'Bank CSV & PDF exports',
          route: '/import-export',
        },
        {
          key: 'workspace',
          icon: Users,
          title: isId ? 'Workspace' : 'Workspaces',
          desc: activeWs ? activeWs.name : 'Workspace',
          route: '/workspace/switcher',
        },
        {
          key: 'settings',
          icon: Settings,
          title: copy.settingsHub.title,
          desc: isId ? 'PIN, Cloud, Bahasa, Update' : 'PIN, Cloud, Lang & Update',
          route: '/settings',
        },
      ],
    },
  ];

  return (
    <SafeAreaView edges={['top']} style={[styles.root, { backgroundColor: tokens.bg }]}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(108, insets.bottom + 96) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerRow}>
          <Text style={[styles.title, { color: tokens.textPrimary }]}>{copy.home.menuTab}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void triggerHaptic('light');
              router.push('/settings');
            }}
            style={[
              styles.profilePill,
              {
                backgroundColor: tokens.surface,
                borderColor: tokens.borderSubtle,
                borderRadius: radii.full,
              },
            ]}
          >
            <View
              style={[
                styles.avatarMini,
                { backgroundColor: tokens.avatarBg, borderRadius: radii.full },
              ]}
            >
              <Text style={[styles.avatarMiniText, { color: tokens.avatarText }]}>{initials}</Text>
            </View>
            <Text style={[styles.profileName, { color: tokens.textPrimary }]} numberOfLines={1}>
              {nickname || user.displayName || (isId ? 'Profil' : 'Profile')}
            </Text>
          </Pressable>
        </View>

        {sections.map((section) => (
          <View key={section.title} style={styles.sectionBlock}>
            <Text style={[styles.sectionTitle, { color: tokens.textSecondary }]}>
              {section.title}
            </Text>
            <View style={styles.grid}>
              {section.items.map((item) => {
                const Icon = item.icon;
                return (
                  <Pressable
                    key={item.key}
                    accessibilityRole="button"
                    onPress={() => {
                      void triggerHaptic('light');
                      router.push(item.route);
                    }}
                    style={({ pressed }) => [
                      styles.tile,
                      {
                        backgroundColor: tokens.surface,
                        borderColor: item.accent ? tokens.accent : tokens.borderSubtle,
                        borderRadius: radii.lg,
                        opacity: pressed ? 0.86 : 1,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.iconBox,
                        {
                          backgroundColor: item.accent ? tokens.accent : tokens.surfaceElevated,
                          borderRadius: radii.full,
                        },
                      ]}
                    >
                      <Icon
                        size={17}
                        color={item.accent ? tokens.onAccent : tokens.accentText}
                        strokeWidth={2}
                      />
                    </View>
                    <Text
                      style={[styles.tileTitle, { color: tokens.textPrimary }]}
                      numberOfLines={1}
                    >
                      {item.title}
                    </Text>
                    <Text
                      style={[styles.tileDesc, { color: tokens.textSecondary }]}
                      numberOfLines={2}
                    >
                      {item.desc}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    gap: spacing.lg,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: TOUCH_TARGET_MIN_PX,
  },
  title: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 24,
    letterSpacing: -0.5,
  },
  profilePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: TOUCH_TARGET_MIN_PX,
    paddingLeft: 6,
    paddingRight: 14,
    borderWidth: 1,
    maxWidth: 180,
  },
  avatarMini: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarMiniText: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 12,
  },
  profileName: {
    fontFamily: 'SpaceGrotesk_600SemiBold',
    fontSize: 13,
    flexShrink: 1,
  },
  sectionBlock: {
    gap: 10,
  },
  sectionTitle: {
    fontFamily: 'SpaceGrotesk_600SemiBold',
    fontSize: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
    paddingHorizontal: 2,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
  tile: {
    width: '48.3%',
    minHeight: 112,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  iconBox: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  tileTitle: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 14,
  },
  tileDesc: {
    fontFamily: 'SpaceGrotesk_400Regular',
    fontSize: 12,
    lineHeight: 16,
  },
});
