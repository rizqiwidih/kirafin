import { getUiCopy } from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useRouter } from 'expo-router';
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  Camera,
  FileSpreadsheet,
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

  const menuItems = [
    {
      key: 'transactions',
      icon: ArrowLeftRight,
      title: isId ? 'Riwayat Transaksi' : 'All Transactions',
      desc: isId ? 'Cari, filter & duplikasi catatan' : 'Search, filter & duplicate entries',
      route: '/(tabs)/transactions' as const,
      accent: true,
    },
    {
      key: 'kira',
      icon: MessageSquare,
      title: isId ? 'Tanya Kira AI' : 'Ask Kira AI',
      desc: isId ? 'Analisis arus kas & buat draf' : 'Cashflow review & draft logging',
      route: '/ai/chat' as const,
      accent: false,
    },
    {
      key: 'notif',
      icon: Bell,
      title: isId ? 'Notifikasi Bank' : 'Bank Notifications',
      desc: isId ? 'Catat otomatis mutasi HP' : 'On-device banking auto-capture',
      route: '/notifications/rules' as const,
      accent: false,
    },
    {
      key: 'reports',
      icon: BarChart3,
      title: copy.home.reportsShortcut,
      desc: isId ? 'Arus kas, skor & konsistensi' : 'Cashflow, score & streaks',
      route: '/reports' as const,
      accent: false,
    },
    {
      key: 'planning',
      icon: Target,
      title: isId ? 'Target & Tagihan' : 'Goals & Bills',
      desc: isId ? 'Dana darurat, piutang & rutin' : 'Emergency fund, debts & bills',
      route: '/planning' as const,
      accent: false,
    },
    {
      key: 'investments',
      icon: TrendingUp,
      title: isId ? 'Investasi & Valas' : 'Investments & FX',
      desc: isId ? 'Portofolio emas, saham & kripto' : 'Gold, stocks & FX portfolio',
      route: '/planning/investments' as const,
      accent: false,
    },
    {
      key: 'scan',
      icon: Camera,
      title: isId ? 'Pindai Struk' : 'Scan Receipt',
      desc: isId ? 'Ekstrak item dari foto belanja' : 'Extract items from receipt photo',
      route: '/quick-add/scan' as const,
      accent: false,
    },
    {
      key: 'voice',
      icon: Mic,
      title: isId ? 'Catat Suara' : 'Voice Entry',
      desc: isId ? 'Ucapkan transaksi cepat' : 'Speak transaction quickly',
      route: '/quick-add/voice' as const,
      accent: false,
    },
    {
      key: 'import',
      icon: FileSpreadsheet,
      title: isId ? 'Impor & Ekspor' : 'Import & Export',
      desc: isId ? 'CSV bank & PDF laporan' : 'Bank CSV & PDF statements',
      route: '/import-export' as const,
      accent: false,
    },
    {
      key: 'workspace',
      icon: Users,
      title: isId ? 'Workspace & Anggota' : 'Workspaces & Members',
      desc: activeWs ? activeWs.name : 'Workspace',
      route: '/workspace/switcher' as const,
      accent: false,
    },
    {
      key: 'settings',
      icon: Settings,
      title: copy.settingsHub.title,
      desc: isId ? 'PIN, Cloud, Bahasa & Update' : 'PIN, Cloud, Language & Updates',
      route: '/settings' as const,
      accent: false,
    },
  ] as const;

  return (
    <SafeAreaView edges={['top']} style={[styles.root, { backgroundColor: tokens.bg }]}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(108, insets.bottom + 96) },
        ]}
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
              {nickname || user.displayName || 'Profil'}
            </Text>
          </Pressable>
        </View>

        <View style={styles.grid}>
          {menuItems.map((item) => {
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
                    opacity: pressed ? 0.85 : 1,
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
                    size={18}
                    color={item.accent ? tokens.onAccent : tokens.accentText}
                    strokeWidth={2}
                  />
                </View>
                <Text style={[styles.tileTitle, { color: tokens.textPrimary }]} numberOfLines={1}>
                  {item.title}
                </Text>
                <Text style={[styles.tileDesc, { color: tokens.textSecondary }]} numberOfLines={2}>
                  {item.desc}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    gap: spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: TOUCH_TARGET_MIN_PX,
  },
  title: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 22,
    letterSpacing: -0.4,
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
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 12,
  },
  profileName: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 13,
    flexShrink: 1,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  tile: {
    width: '48.5%',
    minHeight: 116,
    borderWidth: 1,
    padding: spacing.md,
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
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 14,
  },
  tileDesc: {
    fontFamily: 'PlusJakartaSans_400Regular',
    fontSize: 12,
    lineHeight: 16,
  },
});
