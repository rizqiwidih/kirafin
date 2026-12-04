import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import {
  getUiCopy,
  resolveCardTextContrast,
  WALLET_CARD_COLOR_PALETTE,
  WALLET_CARD_MIN_HEIGHT_PX,
  WALLET_CARD_MIN_WIDTH_PX,
  WALLET_LOGO_MIN_SIZE_PX,
  type WalletTextColorMode,
  type WalletType,
} from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { Directory, File, Paths } from 'expo-file-system';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ImagePlus, Trash2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { EmptyStateCard } from '../../src/components/StateViews';
import { WalletCardPreview } from '../../src/components/WalletCardPreview';
import { WhiteBottomSheet } from '../../src/components/WhiteBottomSheet';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import {
  useInvalidateWorkspace,
  useWalletGroupsQuery,
  useWalletLocalMediaQuery,
  useWalletsQuery,
} from '../../src/hooks/useLedgerData';
import { usePreferencesStore, useSessionStore } from '../../src/stores';
import { triggerHaptic } from '../../src/utils/haptics';

const ICON_FALLBACKS = ['wallet', 'bank', 'card', 'coin', 'bolt', 'phone', 'bus'] as const;

export default function EditWalletScreen() {
  const { tokens } = useAppTheme();
  const router = useRouter();
  const { walletId } = useLocalSearchParams<{ walletId?: string }>();
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const invalidate = useInvalidateWorkspace();
  const copy = getUiCopy(locale);

  const walletsQuery = useWalletsQuery(activeWorkspaceId);
  const groupsQuery = useWalletGroupsQuery(activeWorkspaceId);
  const mediaQuery = useWalletLocalMediaQuery();

  const wallet = (walletsQuery.data ?? []).find((w) => w.id === walletId) ?? null;
  const groups = groupsQuery.data ?? [];
  const localMedia = wallet ? mediaQuery.data?.[wallet.id] : undefined;

  const [tab, setTab] = useState<'general' | 'appearance'>('appearance');
  const [name, setName] = useState('');
  const [walletType, setWalletType] = useState<WalletType>('bank');
  const [walletGroupId, setWalletGroupId] = useState<string | null>(null);
  const [includeInTotal, setIncludeInTotal] = useState(true);
  const [creditLimitText, setCreditLimitText] = useState('');
  const [dueDayText, setDueDayText] = useState('');
  const [colorToken, setColorToken] = useState('cobalt');
  const [iconKey, setIconKey] = useState('bank');
  const [textColorMode, setTextColorMode] = useState<WalletTextColorMode>('auto');
  const [showNameOnCard, setShowNameOnCard] = useState(true);
  const [showLogoOnCard, setShowLogoOnCard] = useState(true);
  const [cardImageUri, setCardImageUri] = useState<string | null>(null);
  const [logoImageUri, setLogoImageUri] = useState<string | null>(null);
  const [computedLuminance, setComputedLuminance] = useState<number | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!wallet) return;
    setName(wallet.name);
    setWalletType(wallet.type as WalletType);
    setWalletGroupId(wallet.walletGroupId ?? null);
    setIncludeInTotal(Boolean(wallet.includeInTotalBalance));
    setCreditLimitText(wallet.creditLimitMinor ? String(wallet.creditLimitMinor) : '');
    setDueDayText(wallet.dueDay ? String(wallet.dueDay) : '');
    setColorToken(wallet.colorToken);
    setIconKey(wallet.iconKey);
    setTextColorMode((wallet.textColorMode as WalletTextColorMode) ?? 'auto');
    setShowNameOnCard(Boolean(wallet.showNameOnCard));
    setShowLogoOnCard(Boolean(wallet.showLogoOnCard));
    setCardImageUri(localMedia?.cardImageUri ?? null);
    setLogoImageUri(localMedia?.logoImageUri ?? null);
    setComputedLuminance(localMedia?.computedLuminance ?? null);
  }, [localMedia, wallet]);

  async function persistPickedLocalFile(sourceUri: string, suffix: string): Promise<string> {
    if (!wallet) return sourceUri;
    try {
      const mediaDir = new Directory(Paths.document, 'wallet-media');
      if (!mediaDir.exists) {
        mediaDir.create({ intermediates: true });
      }
      const destFile = new File(mediaDir, `${wallet.id}-${suffix}-${Date.now()}.jpg`);
      const sourceFile = new File(sourceUri);
      sourceFile.copy(destFile);
      return destFile.uri;
    } catch {
      return sourceUri;
    }
  }

  async function handlePickCardImage() {
    setStatusMessage(null);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setStatusMessage('Izin galeri diperlukan untuk memilih foto kartu.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [632, 398],
      quality: 0.9,
    });
    const asset = result.assets?.[0];
    if (result.canceled || !asset) return;
    if (asset.width < WALLET_CARD_MIN_WIDTH_PX || asset.height < WALLET_CARD_MIN_HEIGHT_PX) {
      setStatusMessage(
        `Ukuran gambar terlalu kecil. Minimal ${WALLET_CARD_MIN_WIDTH_PX} x ${WALLET_CARD_MIN_HEIGHT_PX} px.`,
      );
      return;
    }
    const manipulated = await ImageManipulator.manipulateAsync(
      asset.uri,
      [{ resize: { width: 1260, height: 794 } }],
      { compress: 0.88, format: ImageManipulator.SaveFormat.JPEG },
    ).catch(() => ({ uri: asset.uri }));
    const savedUri = await persistPickedLocalFile(manipulated.uri, 'card');
    setCardImageUri(savedUri);
    setComputedLuminance(0.32);
    void triggerHaptic('success');
    setStatusMessage('Foto kartu disimpan lokal (1260 x 794 px), tidak diunggah ke cloud.');
  }

  async function handlePickLogoImage() {
    setStatusMessage(null);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setStatusMessage('Izin galeri diperlukan untuk memilih logo.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.9,
    });
    const asset = result.assets?.[0];
    if (result.canceled || !asset) return;
    if (asset.width < WALLET_LOGO_MIN_SIZE_PX || asset.height < WALLET_LOGO_MIN_SIZE_PX) {
      setStatusMessage(
        `Ukuran logo minimal ${WALLET_LOGO_MIN_SIZE_PX} x ${WALLET_LOGO_MIN_SIZE_PX} px.`,
      );
      return;
    }
    const manipulated = await ImageManipulator.manipulateAsync(
      asset.uri,
      [{ resize: { width: 256, height: 256 } }],
      { compress: 0.9, format: ImageManipulator.SaveFormat.PNG },
    ).catch(() => ({ uri: asset.uri }));
    const savedUri = await persistPickedLocalFile(manipulated.uri, 'logo');
    setLogoImageUri(savedUri);
    setShowLogoOnCard(true);
    void triggerHaptic('success');
    setStatusMessage('Logo persegi disimpan di perangkat ini.');
  }

  async function handleSave() {
    if (!activeWorkspaceId || !wallet || !name.trim()) {
      void triggerHaptic('warning');
      setStatusMessage('Nama dompet tidak boleh kosong.');
      return;
    }
    void triggerHaptic('success');
    const creditLimitMinor = creditLimitText.trim()
      ? Number.parseInt(creditLimitText.replace(/\D/g, ''), 10) || null
      : null;
    const dueDayNum = Number.parseInt(dueDayText.replace(/\D/g, ''), 10);
    const dueDay = dueDayNum >= 1 && dueDayNum <= 31 ? dueDayNum : null;

    mobileRepository.updateWalletWithOutbox({
      workspaceId: activeWorkspaceId,
      walletId: wallet.id,
      name: name.trim(),
      type: walletType,
      walletGroupId,
      includeInTotalBalance: includeInTotal,
      creditLimitMinor,
      dueDay,
      colorToken,
      iconKey,
      textColorMode,
      showNameOnCard,
      showLogoOnCard,
    });

    if (cardImageUri || logoImageUri) {
      mobileRepository.upsertWalletLocalMedia({
        walletId: wallet.id,
        cardImageUri,
        logoImageUri,
        computedLuminance,
      });
    } else {
      mobileRepository.deleteWalletLocalMedia(wallet.id);
    }

    await invalidate(activeWorkspaceId);
    router.back();
  }

  function handleConfirmDelete() {
    if (!activeWorkspaceId || !wallet) return;
    Alert.alert(
      'Hapus Dompet',
      `Arsipkan dan hapus "${wallet.name}" dari saldo aktif workspace? Foto kartu lokal juga akan dihapus.`,
      [
        { text: copy.common.cancel, style: 'cancel' },
        {
          text: 'Hapus',
          style: 'destructive',
          onPress: () => {
            void triggerHaptic('warning');
            mobileRepository.deleteWalletWithOutbox({
              workspaceId: activeWorkspaceId,
              walletId: wallet.id,
            });
            void invalidate(activeWorkspaceId).then(() => router.back());
          },
        },
      ],
    );
  }

  const contrast = resolveCardTextContrast({
    colorToken,
    customLuminance: cardImageUri ? (computedLuminance ?? 0.32) : null,
    textColorMode,
  });

  return (
    <WhiteBottomSheet
      visible
      onClose={() => router.back()}
      title="Edit Dompet"
      subtitle={wallet?.name ?? ''}
      snapPoints={['82%', '95%']}
    >
      {!wallet ? (
        <EmptyStateCard
          title="Dompet Tidak Ditemukan"
          cause="Dompet yang dipilih sudah dihapus atau belum ditugaskan."
          actionLabel="Kembali"
          onAction={() => router.back()}
        />
      ) : (
        <View style={styles.container}>
          <View
            style={[
              styles.tabSegment,
              { backgroundColor: tokens.sheetSurface, borderRadius: radii.full },
            ]}
          >
            {(['general', 'appearance'] as const).map((item) => {
              const active = tab === item;
              return (
                <Pressable
                  key={item}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    void triggerHaptic('light');
                    setTab(item);
                  }}
                  style={[
                    styles.segmentBtn,
                    {
                      backgroundColor: active ? tokens.accent : 'transparent',
                      borderRadius: radii.full,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: active ? tokens.onAccent : tokens.sheetTextSecondary,
                      fontFamily: 'Sora_700Bold',
                      fontWeight: '700',
                      fontSize: 13,
                    }}
                  >
                    {item === 'general' ? copy.common.generalTab : copy.common.appearanceTab}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {wallet.type === 'credit_card' ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/wallets/statement')}
              style={[
                styles.statementBtn,
                { borderColor: tokens.borderControl, borderRadius: radii.control },
              ]}
            >
              <Text style={[styles.statementText, { color: tokens.sheetTextPrimary }]}>
                Credit card statement
              </Text>
            </Pressable>
          ) : null}

          <WalletCardPreview
            name={name}
            type={walletType}
            currencyCode={wallet.currencyCode}
            balanceMinor={wallet.cachedBalanceMinor}
            isBalanceVisible={true}
            colorToken={colorToken}
            iconKey={iconKey}
            textColorMode={textColorMode}
            showNameOnCard={showNameOnCard}
            showLogoOnCard={showLogoOnCard}
            cardImageUri={cardImageUri}
            logoImageUri={logoImageUri}
            computedLuminance={computedLuminance}
            cardLast4={wallet.cardLast4}
          />

          {statusMessage ? (
            <Text style={[styles.helper, { color: tokens.sheetAccentText }]}>{statusMessage}</Text>
          ) : null}

          {tab === 'appearance' ? (
            <View style={styles.sectionBlock}>
              <Text style={[styles.sectionLabel, { color: tokens.sheetTextPrimary }]}>
                Foto Kartu (Lokal di Perangkat)
              </Text>
              <View style={styles.mediaActionRow}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void handlePickCardImage()}
                  style={[
                    styles.uploadTile,
                    {
                      backgroundColor: tokens.sheetSurface,
                      borderColor: tokens.sheetBorder,
                      borderRadius: radii.md,
                    },
                  ]}
                >
                  <ImagePlus size={16} color={tokens.sheetTextPrimary} strokeWidth={2} />
                  <Text style={[styles.btnLabel, { color: tokens.sheetTextPrimary }]}>
                    Pilih &amp; Potong Foto Kartu
                  </Text>
                </Pressable>
                {cardImageUri ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setCardImageUri(null);
                      setComputedLuminance(null);
                    }}
                    style={[
                      styles.removeChip,
                      { borderColor: tokens.expense, borderRadius: radii.full },
                    ]}
                  >
                    <Text style={{ color: tokens.expense, fontSize: 12, fontWeight: '600' }}>
                      Hapus
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              <Text style={[styles.sectionLabel, { color: tokens.sheetTextPrimary }]}>
                Logo Kartu
              </Text>
              <View style={styles.mediaActionRow}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void handlePickLogoImage()}
                  style={[
                    styles.uploadTile,
                    {
                      backgroundColor: tokens.sheetSurface,
                      borderColor: tokens.sheetBorder,
                      borderRadius: radii.md,
                    },
                  ]}
                >
                  <ImagePlus size={16} color={tokens.sheetTextPrimary} strokeWidth={2} />
                  <Text style={[styles.btnLabel, { color: tokens.sheetTextPrimary }]}>
                    Unggah Logo Persegi
                  </Text>
                </Pressable>
                {logoImageUri ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setLogoImageUri(null)}
                    style={[
                      styles.removeChip,
                      { borderColor: tokens.expense, borderRadius: radii.full },
                    ]}
                  >
                    <Text style={{ color: tokens.expense, fontSize: 12, fontWeight: '600' }}>
                      Reset
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              <View style={styles.swatchRow}>
                {ICON_FALLBACKS.map((key) => (
                  <Pressable
                    key={key}
                    accessibilityRole="button"
                    onPress={() => setIconKey(key)}
                    style={[
                      styles.iconChip,
                      {
                        backgroundColor: iconKey === key ? tokens.accent : tokens.sheetSurface,
                        borderRadius: radii.full,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: iconKey === key ? tokens.onAccent : tokens.sheetTextPrimary,
                        fontSize: 12,
                        fontWeight: '600',
                      }}
                    >
                      {key}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={[styles.sectionLabel, { color: tokens.sheetTextPrimary }]}>
                Warna Kartu
              </Text>
              <View style={styles.swatchRow}>
                {WALLET_CARD_COLOR_PALETTE.map((swatch) => {
                  const selected = colorToken === swatch.token;
                  return (
                    <Pressable
                      key={swatch.token}
                      accessibilityRole="button"
                      accessibilityLabel={`Warna ${swatch.label}`}
                      onPress={() => setColorToken(swatch.token)}
                      style={[
                        styles.colorCircle,
                        {
                          backgroundColor: swatch.hex,
                          borderColor: selected ? tokens.sheetTextPrimary : tokens.sheetBorder,
                          borderWidth: selected ? 3 : 1,
                        },
                      ]}
                    />
                  );
                })}
              </View>

              <Text style={[styles.sectionLabel, { color: tokens.sheetTextPrimary }]}>
                Warna Teks ({contrast.resolvedMode})
              </Text>
              <View
                style={[
                  styles.tabSegment,
                  { backgroundColor: tokens.sheetSurface, borderRadius: radii.full },
                ]}
              >
                {(['auto', 'light', 'dark'] as const).map((mode) => (
                  <Pressable
                    key={mode}
                    accessibilityRole="button"
                    onPress={() => setTextColorMode(mode)}
                    style={[
                      styles.segmentBtn,
                      {
                        backgroundColor: textColorMode === mode ? tokens.accent : 'transparent',
                        borderRadius: radii.full,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: textColorMode === mode ? tokens.onAccent : tokens.sheetTextSecondary,
                        fontWeight: '700',
                        fontSize: 12,
                      }}
                    >
                      {mode.toUpperCase()}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <View
                style={[
                  styles.switchRow,
                  { backgroundColor: tokens.sheetSurface, borderRadius: radii.md },
                ]}
              >
                <Text style={[styles.switchLabel, { color: tokens.sheetTextPrimary }]}>
                  Tampilkan nama di kartu
                </Text>
                <Switch value={showNameOnCard} onValueChange={setShowNameOnCard} />
              </View>
              <View
                style={[
                  styles.switchRow,
                  { backgroundColor: tokens.sheetSurface, borderRadius: radii.md },
                ]}
              >
                <Text style={[styles.switchLabel, { color: tokens.sheetTextPrimary }]}>
                  Tampilkan logo di kartu
                </Text>
                <Switch value={showLogoOnCard} onValueChange={setShowLogoOnCard} />
              </View>
            </View>
          ) : (
            <View style={styles.sectionBlock}>
              <Text style={[styles.sectionLabel, { color: tokens.sheetTextPrimary }]}>
                Nama Dompet
              </Text>
              <BottomSheetTextInput
                value={name}
                onChangeText={setName}
                placeholder="Nama dompet"
                placeholderTextColor={tokens.sheetTextSecondary}
                style={[
                  styles.input,
                  {
                    backgroundColor: tokens.sheetSurface,
                    borderColor: tokens.sheetBorder,
                    color: tokens.sheetTextPrimary,
                    borderRadius: radii.control,
                  },
                ]}
              />

              {walletType === 'credit_card' || walletType === 'paylater' ? (
                <View style={styles.mediaActionRow}>
                  <View style={{ flex: 1, gap: 6 }}>
                    <Text style={[styles.helper, { color: tokens.sheetTextSecondary }]}>Limit</Text>
                    <BottomSheetTextInput
                      value={creditLimitText}
                      onChangeText={setCreditLimitText}
                      keyboardType="numeric"
                      style={[
                        styles.input,
                        {
                          backgroundColor: tokens.sheetSurface,
                          borderColor: tokens.sheetBorder,
                          color: tokens.sheetTextPrimary,
                          borderRadius: radii.control,
                        },
                      ]}
                    />
                  </View>
                  <View style={{ flex: 1, gap: 6 }}>
                    <Text style={[styles.helper, { color: tokens.sheetTextSecondary }]}>
                      Jatuh Tempo
                    </Text>
                    <BottomSheetTextInput
                      value={dueDayText}
                      onChangeText={setDueDayText}
                      keyboardType="numeric"
                      style={[
                        styles.input,
                        {
                          backgroundColor: tokens.sheetSurface,
                          borderColor: tokens.sheetBorder,
                          color: tokens.sheetTextPrimary,
                          borderRadius: radii.control,
                        },
                      ]}
                    />
                  </View>
                </View>
              ) : null}

              {groups.length > 0 ? (
                <View style={styles.swatchRow}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setWalletGroupId(null)}
                    style={[
                      styles.iconChip,
                      {
                        backgroundColor: !walletGroupId ? tokens.accent : tokens.sheetSurface,
                        borderRadius: radii.full,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: !walletGroupId ? tokens.onAccent : tokens.sheetTextPrimary,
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
                      onPress={() => setWalletGroupId(g.id)}
                      style={[
                        styles.iconChip,
                        {
                          backgroundColor:
                            walletGroupId === g.id ? tokens.accent : tokens.sheetSurface,
                          borderRadius: radii.full,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: walletGroupId === g.id ? tokens.onAccent : tokens.sheetTextPrimary,
                          fontSize: 12,
                          fontWeight: '600',
                        }}
                      >
                        {g.name}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}

              <View
                style={[
                  styles.switchRow,
                  { backgroundColor: tokens.sheetSurface, borderRadius: radii.md },
                ]}
              >
                <Text style={[styles.switchLabel, { color: tokens.sheetTextPrimary }]}>
                  Sertakan dalam Saldo Total
                </Text>
                <Switch value={includeInTotal} onValueChange={setIncludeInTotal} />
              </View>
            </View>
          )}

          <View style={styles.footerRow}>
            <Pressable
              accessibilityRole="button"
              onPress={handleConfirmDelete}
              style={[
                styles.deleteBtn,
                {
                  borderColor: tokens.expense,
                  backgroundColor: tokens.surfaceElevated,
                  borderRadius: radii.full,
                },
              ]}
            >
              <Trash2 size={16} color={tokens.expense} strokeWidth={2} />
              <Text style={{ color: tokens.expense, fontFamily: 'Sora_700Bold', fontSize: 14 }}>
                Hapus
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => void handleSave()}
              style={[styles.saveBtn, { backgroundColor: tokens.accent, borderRadius: radii.full }]}
            >
              <Text
                style={{
                  color: tokens.onAccent,
                  fontFamily: 'Sora_700Bold',
                  fontSize: 15,
                }}
              >
                {copy.common.save}
              </Text>
            </Pressable>
          </View>
        </View>
      )}
    </WhiteBottomSheet>
  );
}

const styles = StyleSheet.create({
  statementBtn: {
    minHeight: 44,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statementText: { fontSize: 13, fontWeight: '700' },
  container: { gap: spacing.md },
  tabSegment: { flexDirection: 'row', padding: 4, gap: 4 },
  segmentBtn: {
    flex: 1,
    minHeight: TOUCH_TARGET_MIN_PX,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionBlock: { gap: 12 },
  sectionLabel: { fontFamily: 'Sora_700Bold', fontSize: 14, fontWeight: '700' },
  helper: { fontFamily: 'Sora_400Regular', fontSize: 12, lineHeight: 17 },
  mediaActionRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  uploadTile: {
    flex: 1,
    minHeight: TOUCH_TARGET_MIN_PX + 2,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  btnLabel: { fontFamily: 'Sora_600SemiBold', fontSize: 13, fontWeight: '600' },
  removeChip: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  swatchRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  iconChip: { minHeight: TOUCH_TARGET_MIN_PX, paddingHorizontal: 14, justifyContent: 'center' },
  colorCircle: { width: TOUCH_TARGET_MIN_PX, height: TOUCH_TARGET_MIN_PX, borderRadius: 9999 },
  switchRow: {
    minHeight: TOUCH_TARGET_MIN_PX,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  switchLabel: { fontFamily: 'Sora_500Medium', fontSize: 14 },
  input: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontFamily: 'Sora_500Medium',
    fontSize: 15,
  },
  footerRow: { flexDirection: 'row', gap: spacing.xs, marginTop: 6 },
  deleteBtn: {
    minHeight: TOUCH_TARGET_MIN_PX + 4,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 18,
  },
  saveBtn: {
    flex: 1,
    minHeight: TOUCH_TARGET_MIN_PX + 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
