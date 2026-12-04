import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import {
  getDefaultIncludeInTotalBalance,
  getUiCopy,
  getWalletCardHex,
  INDONESIAN_WALLET_PRESETS,
  PAYLATER_PROVIDER_PRESETS,
  type WalletPresetDefinition,
  type WalletType,
} from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_GAP_MIN_PX, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useRouter } from 'expo-router';
import { ChevronLeft, CreditCard, FolderPlus, Plus, TrendingUp } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { WhiteBottomSheet } from '../../src/components/WhiteBottomSheet';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import { useInvalidateWorkspace, useWalletGroupsQuery } from '../../src/hooks/useLedgerData';
import { usePreferencesStore, useSessionStore } from '../../src/stores';
import { triggerHaptic } from '../../src/utils/haptics';
import { canUseLedger } from '../../src/workspace/permissions';

const CURRENCIES = ['IDR', 'USD', 'SGD', 'EUR', 'JPY', 'MYR', 'AUD'] as const;

export default function AddWalletWizardScreen() {
  const { tokens } = useAppTheme();
  const router = useRouter();
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const activeRole = useSessionStore((s) => s.activeRole);
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const invalidate = useInvalidateWorkspace();
  const groupsQuery = useWalletGroupsQuery(activeWorkspaceId);
  const groups = groupsQuery.data ?? [];
  const copy = getUiCopy(locale);

  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState('');
  const [walletType, setWalletType] = useState<WalletType>('bank');
  const [institutionCode, setInstitutionCode] = useState<string | null>(null);
  const [colorToken, setColorToken] = useState('cobalt');
  const [iconKey, setIconKey] = useState('bank');
  const [currencyCode, setCurrencyCode] = useState('IDR');
  const [openingBalanceText, setOpeningBalanceText] = useState('0');
  const [creditLimitText, setCreditLimitText] = useState('');
  const [dueDayText, setDueDayText] = useState('');
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [includeInTotal, setIncludeInTotal] = useState(true);
  const [showGroupCreator, setShowGroupCreator] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [statusError, setStatusError] = useState<string | null>(null);

  const canManage = canUseLedger(activeRole);

  function selectPreset(preset: WalletPresetDefinition) {
    void triggerHaptic('light');
    setName(preset.label);
    setWalletType(preset.walletType);
    setInstitutionCode(preset.institutionCode);
    setColorToken(preset.colorToken);
    setIconKey(preset.shortCode);
    setIncludeInTotal(getDefaultIncludeInTotalBalance(preset.walletType));
    setStep(2);
  }

  function selectCustomType(type: WalletType, defaultLabel: string, defaultColor: string) {
    void triggerHaptic('light');
    setName(defaultLabel);
    setWalletType(type);
    setInstitutionCode(null);
    setColorToken(defaultColor);
    setIconKey(type === 'credit_card' ? 'CRD' : type === 'paylater' ? 'PAY' : 'WLT');
    setIncludeInTotal(getDefaultIncludeInTotalBalance(type));
    setStep(2);
  }

  async function handleCreateGroup() {
    if (!activeWorkspaceId || !newGroupName.trim()) return;
    void triggerHaptic('success');
    const created = mobileRepository.upsertWalletGroupWithOutbox({
      workspaceId: activeWorkspaceId,
      name: newGroupName.trim(),
    });
    setSelectedGroupId(created.id);
    setNewGroupName('');
    setShowGroupCreator(false);
    await invalidate(activeWorkspaceId);
  }

  async function handleSaveWallet() {
    if (!activeWorkspaceId || !name.trim()) {
      void triggerHaptic('warning');
      setStatusError('Nama dompet wajib diisi.');
      return;
    }
    void triggerHaptic('success');
    setStatusError(null);
    const openingMinor = Number.parseInt(openingBalanceText.replace(/[^0-9-]/g, ''), 10) || 0;
    const creditLimitMinor =
      (walletType === 'credit_card' || walletType === 'paylater') && creditLimitText.trim()
        ? Number.parseInt(creditLimitText.replace(/\D/g, ''), 10) || null
        : null;
    const dueDayParsed = Number.parseInt(dueDayText.replace(/\D/g, ''), 10);
    const dueDay =
      (walletType === 'credit_card' || walletType === 'paylater') &&
      dueDayParsed >= 1 &&
      dueDayParsed <= 31
        ? dueDayParsed
        : null;

    mobileRepository.createWallet({
      workspaceId: activeWorkspaceId,
      walletGroupId: selectedGroupId,
      name: name.trim(),
      type: walletType,
      currencyCode,
      openingBalanceMinor: openingMinor,
      includeInTotalBalance: includeInTotal,
      creditLimitMinor,
      dueDay,
      institutionCode,
      colorToken,
      iconKey,
    });
    await invalidate(activeWorkspaceId);
    router.back();
  }

  return (
    <WhiteBottomSheet
      visible
      onClose={() => router.back()}
      title={step === 1 ? 'Tambah Dompet' : 'Detail Dompet'}
      subtitle={`Langkah ${step} dari 2`}
      snapPoints={['80%', '94%']}
    >
      {!canManage ? (
        <View
          style={[
            styles.groupBox,
            { backgroundColor: tokens.sheetSurface, borderRadius: radii.md },
          ]}
        >
          <Text style={[styles.rowTitle, { color: tokens.sheetTextPrimary }]}>Akses Terbatas</Text>
          <Text style={[styles.helper, { color: tokens.sheetTextSecondary }]}>
            Hanya Admin atau Co-Admin yang dapat menambahkan dompet baru.
          </Text>
        </View>
      ) : step === 1 ? (
        <View style={styles.sectionStack}>
          <Text style={[styles.sectionTitle, { color: tokens.sheetTextPrimary }]}>
            Bank &amp; E-Wallet Indonesia
          </Text>
          <View style={styles.grid}>
            {INDONESIAN_WALLET_PRESETS.map((preset) => (
              <Pressable
                key={preset.id}
                accessibilityRole="button"
                onPress={() => selectPreset(preset)}
                style={[
                  styles.presetTile,
                  {
                    backgroundColor: tokens.sheetSurface,
                    borderColor: tokens.sheetBorder,
                    borderRadius: radii.md,
                  },
                ]}
              >
                <View
                  style={[
                    styles.presetIconBox,
                    {
                      backgroundColor: getWalletCardHex(preset.colorToken),
                      borderRadius: radii.sm,
                    },
                  ]}
                >
                  <Text style={styles.presetCode}>{preset.shortCode}</Text>
                </View>
                <Text
                  numberOfLines={1}
                  style={[styles.presetLabel, { color: tokens.sheetTextPrimary }]}
                >
                  {preset.label}
                </Text>
                {preset.hasAutoNotification ? (
                  <View style={[styles.autoDot, { backgroundColor: tokens.autoCaptureDot }]} />
                ) : null}
              </Pressable>
            ))}
            <Pressable
              accessibilityRole="button"
              onPress={() => selectCustomType('cash', '', 'emerald')}
              style={[
                styles.presetTile,
                {
                  backgroundColor: tokens.sheetSurface,
                  borderColor: '#A1A6A1',
                  borderStyle: 'dashed',
                  borderRadius: radii.md,
                },
              ]}
            >
              <Plus size={18} color={tokens.sheetTextPrimary} strokeWidth={2.2} />
              <Text style={[styles.presetLabel, { color: tokens.sheetTextPrimary }]}>Lainnya</Text>
            </Pressable>
          </View>

          <View style={styles.legendRow}>
            <View style={[styles.legendDot, { backgroundColor: tokens.autoCaptureDot }]} />
            <Text style={[styles.helper, { color: tokens.sheetTextSecondary }]}>
              Titik hijau mendukung pencatatan otomatis dari notifikasi Android.
            </Text>
          </View>

          <Text style={[styles.sectionTitle, { color: tokens.sheetTextPrimary }]}>
            Tipe Lainnya
          </Text>
          <View
            style={[
              styles.listGroup,
              { backgroundColor: tokens.sheetSurface, borderRadius: radii.md },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              onPress={() => selectCustomType('credit_card', 'Kartu Kredit', 'slate')}
              style={styles.typeListRow}
            >
              <CreditCard size={18} color={tokens.sheetAccentText} strokeWidth={2} />
              <View style={styles.rowTextCol}>
                <Text style={[styles.rowTitle, { color: tokens.sheetTextPrimary }]}>
                  Kartu Kredit
                </Text>
                <Text style={[styles.helper, { color: tokens.sheetTextSecondary }]}>
                  Limit, tanggal jatuh tempo, dan cicilan
                </Text>
              </View>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() =>
                selectPreset(
                  PAYLATER_PROVIDER_PRESETS[0] ?? {
                    id: 'paylater',
                    label: 'PayLater',
                    shortCode: 'PAY',
                    institutionCode: 'paylater',
                    walletType: 'paylater',
                    colorToken: 'crimson',
                    iconKey: 'clock',
                    hasAutoNotification: false,
                  },
                )
              }
              style={[
                styles.typeListRow,
                { borderTopWidth: 1, borderTopColor: tokens.sheetBorder },
              ]}
            >
              <CreditCard size={18} color={tokens.sheetAccentText} strokeWidth={2} />
              <View style={styles.rowTextCol}>
                <Text style={[styles.rowTitle, { color: tokens.sheetTextPrimary }]}>PayLater</Text>
                <Text style={[styles.helper, { color: tokens.sheetTextSecondary }]}>
                  GoPay Later, Kredivo, SPayLater
                </Text>
              </View>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => router.replace('/wallets/scan-emoney')}
              style={[
                styles.typeListRow,
                { borderTopWidth: 1, borderTopColor: tokens.sheetBorder },
              ]}
            >
              <CreditCard size={18} color={tokens.sheetAccentText} strokeWidth={2} />
              <View style={styles.rowTextCol}>
                <Text style={[styles.rowTitle, { color: tokens.sheetTextPrimary }]}>
                  Kartu e-money (Scan NFC)
                </Text>
                <Text style={[styles.helper, { color: tokens.sheetTextSecondary }]}>
                  Mandiri e-money, Flazz, TapCash, BRIZZI, JakCard, KMT
                </Text>
              </View>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => setShowGroupCreator((prev) => !prev)}
              style={[
                styles.typeListRow,
                { borderTopWidth: 1, borderTopColor: tokens.sheetBorder },
              ]}
            >
              <FolderPlus size={18} color={tokens.sheetAccentText} strokeWidth={2} />
              <View style={styles.rowTextCol}>
                <Text style={[styles.rowTitle, { color: tokens.sheetTextPrimary }]}>
                  Grup Dompet
                </Text>
                <Text style={[styles.helper, { color: tokens.sheetTextSecondary }]}>
                  Kelompokkan beberapa dompet dalam satu grup
                </Text>
              </View>
            </Pressable>
          </View>

          {showGroupCreator ? (
            <View
              style={[
                styles.groupBox,
                { backgroundColor: tokens.sheetSurface, borderRadius: radii.md },
              ]}
            >
              <BottomSheetTextInput
                value={newGroupName}
                onChangeText={setNewGroupName}
                placeholder="Nama grup (misal: Bank Harian)"
                placeholderTextColor="#787E78"
                style={[
                  styles.input,
                  {
                    backgroundColor: tokens.sheetBg,
                    borderColor: tokens.sheetBorder,
                    color: tokens.sheetTextPrimary,
                    borderRadius: radii.sm,
                  },
                ]}
              />
              <Pressable
                accessibilityRole="button"
                onPress={() => void handleCreateGroup()}
                style={[
                  styles.primaryBtn,
                  { backgroundColor: tokens.accent, borderRadius: radii.full },
                ]}
              >
                <Text style={[styles.primaryBtnText, { color: tokens.onAccent }]}>Buat Grup</Text>
              </Pressable>
            </View>
          ) : null}

          <Pressable
            accessibilityRole="button"
            onPress={() => router.replace('/planning/investments')}
            style={[
              styles.typeListRow,
              { backgroundColor: tokens.sheetSurface, borderRadius: radii.md },
            ]}
          >
            <TrendingUp size={18} color={tokens.sheetAccentText} strokeWidth={2} />
            <View style={styles.rowTextCol}>
              <Text style={[styles.rowTitle, { color: tokens.sheetTextPrimary }]}>
                Aset &amp; Investasi (Emas, Saham, ETF, Kripto, Obligasi)
              </Text>
              <Text style={[styles.helper, { color: tokens.sheetTextSecondary }]}>
                Pantau portofolio dan nilai tukar tanpa batas dompet
              </Text>
            </View>
          </Pressable>
        </View>
      ) : (
        <View style={styles.sectionStack}>
          <Pressable accessibilityRole="button" onPress={() => setStep(1)} style={styles.backRow}>
            <ChevronLeft size={16} color={tokens.sheetAccentText} strokeWidth={2} />
            <Text style={[styles.backText, { color: tokens.sheetAccentText }]}>
              Kembali pilih bank
            </Text>
          </Pressable>

          <Text style={[styles.fieldLabel, { color: tokens.sheetTextSecondary }]}>Nama Dompet</Text>
          <BottomSheetTextInput
            value={name}
            onChangeText={setName}
            placeholder="Contoh: BCA Utama"
            placeholderTextColor="#787E78"
            style={[
              styles.input,
              {
                backgroundColor: tokens.sheetSurface,
                borderColor: tokens.sheetBorder,
                color: tokens.sheetTextPrimary,
                borderRadius: radii.sm,
              },
            ]}
          />

          <Text style={[styles.fieldLabel, { color: tokens.sheetTextSecondary }]}>Tipe</Text>
          <View style={styles.chipRow}>
            {(['cash', 'bank', 'e_wallet', 'credit_card', 'paylater', 'e_money'] as const).map(
              (t) => (
                <Pressable
                  key={t}
                  accessibilityRole="button"
                  onPress={() => {
                    setWalletType(t);
                    setIncludeInTotal(getDefaultIncludeInTotalBalance(t));
                  }}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: walletType === t ? tokens.accent : tokens.sheetSurface,
                      borderRadius: radii.full,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: walletType === t ? tokens.onAccent : tokens.sheetTextPrimary,
                      fontFamily: 'SpaceGrotesk_600SemiBold',
                      fontSize: 12,
                    }}
                  >
                    {t.replace('_', ' ')}
                  </Text>
                </Pressable>
              ),
            )}
          </View>

          <Text style={[styles.fieldLabel, { color: tokens.sheetTextSecondary }]}>Mata Uang</Text>
          <View style={styles.chipRow}>
            {CURRENCIES.map((c) => (
              <Pressable
                key={c}
                accessibilityRole="button"
                onPress={() => setCurrencyCode(c)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: currencyCode === c ? tokens.accent : tokens.sheetSurface,
                    borderRadius: radii.full,
                  },
                ]}
              >
                <Text
                  style={{
                    color: currencyCode === c ? tokens.onAccent : tokens.sheetTextPrimary,
                    fontFamily: 'SpaceGrotesk_600SemiBold',
                    fontSize: 12,
                  }}
                >
                  {c}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={[styles.fieldLabel, { color: tokens.sheetTextSecondary }]}>Saldo Awal</Text>
          <BottomSheetTextInput
            value={openingBalanceText}
            onChangeText={setOpeningBalanceText}
            keyboardType="numeric"
            placeholder="0"
            placeholderTextColor="#787E78"
            style={[
              styles.input,
              {
                backgroundColor: tokens.sheetSurface,
                borderColor: tokens.sheetBorder,
                color: tokens.sheetTextPrimary,
                borderRadius: radii.sm,
                fontVariant: ['tabular-nums'],
              },
            ]}
          />

          {walletType === 'credit_card' || walletType === 'paylater' ? (
            <View style={styles.rowTwoCol}>
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={[styles.fieldLabel, { color: tokens.sheetTextSecondary }]}>Limit</Text>
                <BottomSheetTextInput
                  value={creditLimitText}
                  onChangeText={setCreditLimitText}
                  keyboardType="numeric"
                  placeholder="5000000"
                  placeholderTextColor="#787E78"
                  style={[
                    styles.input,
                    {
                      backgroundColor: tokens.sheetSurface,
                      borderColor: tokens.sheetBorder,
                      color: tokens.sheetTextPrimary,
                      borderRadius: radii.sm,
                    },
                  ]}
                />
              </View>
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={[styles.fieldLabel, { color: tokens.sheetTextSecondary }]}>
                  Tgl Jatuh Tempo
                </Text>
                <BottomSheetTextInput
                  value={dueDayText}
                  onChangeText={setDueDayText}
                  keyboardType="numeric"
                  placeholder="25"
                  placeholderTextColor="#787E78"
                  style={[
                    styles.input,
                    {
                      backgroundColor: tokens.sheetSurface,
                      borderColor: tokens.sheetBorder,
                      color: tokens.sheetTextPrimary,
                      borderRadius: radii.sm,
                    },
                  ]}
                />
              </View>
            </View>
          ) : null}

          {groups.length > 0 ? (
            <View style={{ gap: 6 }}>
              <Text style={[styles.fieldLabel, { color: tokens.sheetTextSecondary }]}>Grup</Text>
              <View style={styles.chipRow}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setSelectedGroupId(null)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: !selectedGroupId ? tokens.accent : tokens.sheetSurface,
                      borderRadius: radii.full,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: !selectedGroupId ? tokens.onAccent : tokens.sheetTextPrimary,
                      fontSize: 12,
                      fontWeight: '600',
                    }}
                  >
                    Tanpa Grup
                  </Text>
                </Pressable>
                {groups.map((g) => (
                  <Pressable
                    key={g.id}
                    accessibilityRole="button"
                    onPress={() => setSelectedGroupId(g.id)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor:
                          selectedGroupId === g.id ? tokens.accent : tokens.sheetSurface,
                        borderRadius: radii.full,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: selectedGroupId === g.id ? tokens.onAccent : tokens.sheetTextPrimary,
                        fontSize: 12,
                        fontWeight: '600',
                      }}
                    >
                      {g.name}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          <View
            style={[
              styles.switchRow,
              { backgroundColor: tokens.sheetSurface, borderRadius: radii.md },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: tokens.sheetTextPrimary }]}>
                Hitung dalam Saldo Total
              </Text>
              <Text style={[styles.helper, { color: tokens.sheetTextSecondary }]}>
                Sertakan saldo dompet ini di ringkasan Beranda
              </Text>
            </View>
            <Switch value={includeInTotal} onValueChange={setIncludeInTotal} />
          </View>

          {statusError ? <Text style={[styles.errorText]}>{statusError}</Text> : null}

          <Pressable
            accessibilityRole="button"
            onPress={() => void handleSaveWallet()}
            style={({ pressed }) => [
              styles.primaryBtn,
              {
                backgroundColor: tokens.accent,
                borderRadius: radii.full,
                opacity: pressed ? 0.9 : 1,
              },
            ]}
          >
            <Text style={[styles.primaryBtnText, { color: tokens.onAccent }]}>
              {copy.common.save}
            </Text>
          </Pressable>
        </View>
      )}
    </WhiteBottomSheet>
  );
}

const styles = StyleSheet.create({
  sectionStack: { gap: spacing.md },
  sectionTitle: { fontFamily: 'SpaceGrotesk_700Bold', fontSize: 15, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: TOUCH_TARGET_GAP_MIN_PX },
  presetTile: {
    width: '31.5%',
    minHeight: 84,
    borderWidth: 1,
    padding: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    position: 'relative',
  },
  presetIconBox: { width: 38, height: 28, alignItems: 'center', justifyContent: 'center' },
  presetCode: {
    color: '#FFFFFF',
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 10,
    fontWeight: '700',
  },
  presetLabel: { fontFamily: 'SpaceGrotesk_600SemiBold', fontSize: 12, fontWeight: '600' },
  autoDot: { width: 8, height: 8, borderRadius: 9999, position: 'absolute', top: 8, right: 8 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  legendDot: { width: 8, height: 8, borderRadius: 9999 },
  listGroup: { overflow: 'hidden' },
  typeListRow: {
    minHeight: TOUCH_TARGET_MIN_PX + 12,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowTextCol: { flex: 1, gap: 2 },
  rowTitle: { fontFamily: 'SpaceGrotesk_600SemiBold', fontSize: 14, fontWeight: '600' },
  helper: { fontFamily: 'SpaceGrotesk_400Regular', fontSize: 12, lineHeight: 17 },
  groupBox: { padding: 14, gap: 10 },
  fieldLabel: { fontFamily: 'SpaceGrotesk_600SemiBold', fontSize: 12, fontWeight: '600' },
  input: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontFamily: 'SpaceGrotesk_500Medium',
    fontSize: 15,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 38, paddingHorizontal: 14, justifyContent: 'center' },
  rowTwoCol: { flexDirection: 'row', gap: 10 },
  switchRow: {
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36 },
  backText: { fontFamily: 'SpaceGrotesk_600SemiBold', fontSize: 13, fontWeight: '600' },
  errorText: { fontFamily: 'SpaceGrotesk_600SemiBold', fontSize: 13, color: '#BE123C' },
  primaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX + 4,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  primaryBtnText: { fontFamily: 'SpaceGrotesk_700Bold', fontSize: 15, fontWeight: '700' },
});
