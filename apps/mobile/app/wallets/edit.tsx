import {
  getDefaultIncludeInTotalBalance,
  resolveCardTextContrast,
  WALLET_CARD_COLOR_PALETTE,
  WALLET_CARD_MIN_HEIGHT_PX,
  WALLET_CARD_MIN_WIDTH_PX,
  WALLET_LOGO_MIN_SIZE_PX,
  type WalletTextColorMode,
  type WalletType,
} from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_GAP_MIN_PX, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { EmptyStateCard } from '../../src/components/StateViews';
import { WalletCardPreview } from '../../src/components/WalletCardPreview';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import {
  useInvalidateWorkspace,
  useWalletGroupsQuery,
  useWalletLocalMediaQuery,
  useWalletsQuery,
} from '../../src/hooks/useLedgerData';
import { usePrivacyStore, useSessionStore } from '../../src/stores';

const ICON_FALLBACKS = ['wallet', 'bank', 'card', 'coin', 'bolt', 'phone', 'bus'] as const;

export default function EditWalletScreen() {
  const { tokens } = useAppTheme();
  const router = useRouter();
  const { walletId } = useLocalSearchParams<{ walletId?: string }>();
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const activeRole = useSessionStore((s) => s.activeRole);
  const isBalanceVisible = usePrivacyStore((s) => s.isBalanceVisible);
  const invalidate = useInvalidateWorkspace();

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

  if (activeRole !== 'admin' && activeRole !== 'co_admin') {
    return (
      <View style={[styles.container, { backgroundColor: tokens.bg, padding: spacing.md }]}>
        <EmptyStateCard
          title="Admin or Co-Admin Required"
          cause="Only workspace Admins or Co-Admins can customize or delete wallets."
        />
      </View>
    );
  }

  if (!wallet) {
    return (
      <View style={[styles.container, { backgroundColor: tokens.bg, padding: spacing.md }]}>
        <EmptyStateCard
          title="Wallet Not Found"
          cause="The selected wallet may have been deleted or unassigned."
          actionLabel="Go Back"
          onAction={() => router.back()}
        />
      </View>
    );
  }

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
      setStatusMessage('Photo library permission is needed to pick a card image.');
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
        `Card image too small. Minimum size is ${WALLET_CARD_MIN_WIDTH_PX} x ${WALLET_CARD_MIN_HEIGHT_PX} px.`,
      );
      return;
    }
    const savedUri = await persistPickedLocalFile(asset.uri, 'card');
    setCardImageUri(savedUri);
    // Keep neutral midpoint luminance hint so Auto applies readability scrim over custom photos.
    setComputedLuminance(0.32);
    setStatusMessage('Card image cropped locally (1260 x 794 target). Not uploaded to cloud.');
  }

  async function handlePickLogoImage() {
    setStatusMessage(null);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setStatusMessage('Photo library permission is needed to pick a logo.');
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
        `Logo image too small. Minimum size is ${WALLET_LOGO_MIN_SIZE_PX} x ${WALLET_LOGO_MIN_SIZE_PX} px.`,
      );
      return;
    }
    const savedUri = await persistPickedLocalFile(asset.uri, 'logo');
    setLogoImageUri(savedUri);
    setShowLogoOnCard(true);
    setStatusMessage('Square logo stored on this device only (256 x 256 recommended).');
  }

  async function handleSave() {
    if (!activeWorkspaceId || !wallet || !name.trim()) {
      setStatusMessage('Wallet name cannot be empty.');
      return;
    }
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
      'Delete Wallet',
      `Archive and remove "${wallet.name}" from active workspace totals? Local card photos will also be removed.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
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
    <View style={[styles.container, { backgroundColor: tokens.bg }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View
          style={[
            styles.tabSegment,
            { backgroundColor: tokens.surfaceElevated, borderRadius: radii.full },
          ]}
        >
          {(['general', 'appearance'] as const).map((item) => (
            <Pressable
              key={item}
              accessibilityRole="button"
              onPress={() => setTab(item)}
              style={[
                styles.segmentBtn,
                {
                  backgroundColor: tab === item ? tokens.textPrimary : 'transparent',
                  borderRadius: radii.full,
                },
              ]}
            >
              <Text
                style={{
                  color: tab === item ? tokens.bg : tokens.textSecondary,
                  fontWeight: '700',
                  fontSize: 13,
                }}
              >
                {item === 'general' ? 'General' : 'Appearance'}
              </Text>
            </Pressable>
          ))}
        </View>

        <WalletCardPreview
          name={name}
          type={walletType}
          currencyCode={wallet.currencyCode}
          balanceMinor={wallet.cachedBalanceMinor}
          isBalanceVisible={isBalanceVisible}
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
          <Text style={[styles.helper, { color: tokens.accentText }]}>{statusMessage}</Text>
        ) : null}

        {tab === 'appearance' ? (
          <View style={styles.sectionBlock}>
            <Text style={[styles.sectionLabel, { color: tokens.textPrimary }]}>
              Card Image (On-Device Only)
            </Text>
            <View style={styles.mediaActionRow}>
              <Pressable
                accessibilityRole="button"
                onPress={() => void handlePickCardImage()}
                style={[
                  styles.uploadTile,
                  {
                    backgroundColor: tokens.surface,
                    borderColor: tokens.borderControl,
                    borderRadius: radii.md,
                  },
                ]}
              >
                <Text style={[styles.btnLabel, { color: tokens.textPrimary }]}>
                  Upload &amp; Crop Card Photo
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
                    { borderColor: tokens.expense, borderRadius: radii.sm },
                  ]}
                >
                  <Text style={{ color: tokens.expense, fontSize: 12, fontWeight: '600' }}>
                    Remove
                  </Text>
                </Pressable>
              ) : null}
            </View>
            <Text style={[styles.helper, { color: tokens.textSecondary }]}>
              Standard bank card ratio (1.586:1). Minimum 632 x 398 px, saved locally at 1260 x 794
              px. Pan and zoom while cropping. Stored on this device only.
            </Text>

            <Text style={[styles.sectionLabel, { color: tokens.textPrimary }]}>
              Logo (On-Device Upload or Icon)
            </Text>
            <View style={styles.mediaActionRow}>
              <Pressable
                accessibilityRole="button"
                onPress={() => void handlePickLogoImage()}
                style={[
                  styles.uploadTile,
                  {
                    backgroundColor: tokens.surface,
                    borderColor: tokens.borderControl,
                    borderRadius: radii.md,
                  },
                ]}
              >
                <Text style={[styles.btnLabel, { color: tokens.textPrimary }]}>
                  Upload Square Logo
                </Text>
              </Pressable>
              {logoImageUri ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setLogoImageUri(null)}
                  style={[
                    styles.removeChip,
                    { borderColor: tokens.expense, borderRadius: radii.sm },
                  ]}
                >
                  <Text style={{ color: tokens.expense, fontSize: 12, fontWeight: '600' }}>
                    Reset Logo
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
                      backgroundColor: iconKey === key ? tokens.accent : tokens.surface,
                      borderColor: iconKey === key ? tokens.accent : tokens.borderControl,
                      borderRadius: radii.sm,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: iconKey === key ? tokens.onAccent : tokens.textPrimary,
                      fontSize: 12,
                      fontWeight: '600',
                    }}
                  >
                    {key}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Text style={[styles.helper, { color: tokens.textSecondary }]}>
              Square. Minimum 128 x 128 px, recommended 256 x 256 px.
            </Text>

            <Text style={[styles.sectionLabel, { color: tokens.textPrimary }]}>Card Color</Text>
            <View style={styles.swatchRow}>
              {WALLET_CARD_COLOR_PALETTE.map((swatch) => {
                const selected = colorToken === swatch.token;
                return (
                  <Pressable
                    key={swatch.token}
                    accessibilityRole="button"
                    accessibilityLabel={`Card color ${swatch.label}`}
                    onPress={() => setColorToken(swatch.token)}
                    style={[
                      styles.colorCircle,
                      {
                        backgroundColor: swatch.hex,
                        borderColor: selected ? tokens.textPrimary : tokens.borderControl,
                        borderWidth: selected ? 3 : 1,
                      },
                    ]}
                  />
                );
              })}
            </View>

            <Text style={[styles.sectionLabel, { color: tokens.textPrimary }]}>Text Color</Text>
            <View
              style={[
                styles.tabSegment,
                { backgroundColor: tokens.surfaceElevated, borderRadius: radii.full },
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
                      backgroundColor: textColorMode === mode ? tokens.textPrimary : 'transparent',
                      borderRadius: radii.full,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: textColorMode === mode ? tokens.bg : tokens.textSecondary,
                      fontWeight: '700',
                      fontSize: 13,
                    }}
                  >
                    {mode === 'auto' ? 'Auto' : mode === 'light' ? 'Light' : 'Dark'}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Text style={[styles.helper, { color: tokens.textSecondary }]}>
              Auto selects the highest contrast (currently:{' '}
              {contrast.resolvedMode === 'light' ? 'Light' : 'Dark'}, ratio {contrast.contrastRatio}
              :1).
            </Text>

            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>
                  Show name on card
                </Text>
                <Text style={[styles.helper, { color: tokens.textSecondary }]}>
                  Name and logo still appear in lists and transactions.
                </Text>
              </View>
              <Switch value={showNameOnCard} onValueChange={setShowNameOnCard} />
            </View>

            <View style={styles.switchRow}>
              <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>
                Show logo on card
              </Text>
              <Switch value={showLogoOnCard} onValueChange={setShowLogoOnCard} />
            </View>
          </View>
        ) : (
          <View style={styles.sectionBlock}>
            <Text style={[styles.sectionLabel, { color: tokens.textPrimary }]}>Wallet Name</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              style={[
                styles.input,
                {
                  backgroundColor: tokens.surface,
                  borderColor: tokens.borderControl,
                  color: tokens.textPrimary,
                  borderRadius: radii.sm,
                },
              ]}
            />

            <Text style={[styles.sectionLabel, { color: tokens.textPrimary }]}>Wallet Type</Text>
            <View style={styles.swatchRow}>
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
                      styles.iconChip,
                      {
                        backgroundColor: walletType === t ? tokens.accent : tokens.surface,
                        borderColor: walletType === t ? tokens.accent : tokens.borderControl,
                        borderRadius: radii.sm,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: walletType === t ? tokens.onAccent : tokens.textPrimary,
                        fontSize: 12,
                        fontWeight: '600',
                      }}
                    >
                      {t.replace('_', ' ')}
                    </Text>
                  </Pressable>
                ),
              )}
            </View>

            {groups.length > 0 ? (
              <>
                <Text style={[styles.sectionLabel, { color: tokens.textPrimary }]}>
                  Wallet Group
                </Text>
                <View style={styles.swatchRow}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setWalletGroupId(null)}
                    style={[
                      styles.iconChip,
                      {
                        backgroundColor: walletGroupId === null ? tokens.accent : tokens.surface,
                        borderColor: walletGroupId === null ? tokens.accent : tokens.borderControl,
                        borderRadius: radii.sm,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: walletGroupId === null ? tokens.onAccent : tokens.textPrimary,
                        fontSize: 12,
                      }}
                    >
                      None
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
                          backgroundColor: walletGroupId === g.id ? tokens.accent : tokens.surface,
                          borderColor:
                            walletGroupId === g.id ? tokens.accent : tokens.borderControl,
                          borderRadius: radii.sm,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: walletGroupId === g.id ? tokens.onAccent : tokens.textPrimary,
                          fontSize: 12,
                        }}
                      >
                        {g.name}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}

            {walletType === 'credit_card' || walletType === 'paylater' ? (
              <>
                <Text style={[styles.sectionLabel, { color: tokens.textPrimary }]}>
                  Credit / PayLater Limit &amp; Due Day
                </Text>
                <TextInput
                  value={creditLimitText}
                  onChangeText={setCreditLimitText}
                  keyboardType="numeric"
                  placeholder="Limit"
                  placeholderTextColor={tokens.textMuted}
                  style={[
                    styles.input,
                    {
                      backgroundColor: tokens.surface,
                      borderColor: tokens.borderControl,
                      color: tokens.textPrimary,
                      borderRadius: radii.sm,
                    },
                  ]}
                />
                <TextInput
                  value={dueDayText}
                  onChangeText={setDueDayText}
                  keyboardType="numeric"
                  placeholder="Due day (1 to 31)"
                  placeholderTextColor={tokens.textMuted}
                  style={[
                    styles.input,
                    {
                      backgroundColor: tokens.surface,
                      borderColor: tokens.borderControl,
                      color: tokens.textPrimary,
                      borderRadius: radii.sm,
                    },
                  ]}
                />
              </>
            ) : null}

            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>
                  Include in recorded total balance
                </Text>
                <Text style={[styles.helper, { color: tokens.textSecondary }]}>
                  Controls whether this wallet counts in Home total balance.
                </Text>
              </View>
              <Switch value={includeInTotal} onValueChange={setIncludeInTotal} />
            </View>
          </View>
        )}
      </ScrollView>

      <View
        style={[
          styles.footerBar,
          { backgroundColor: tokens.surface, borderTopColor: tokens.borderSubtle },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          onPress={handleConfirmDelete}
          style={[styles.deleteBtn, { borderRadius: radii.sm }]}
        >
          <Text style={[styles.deleteText, { color: tokens.expense }]}>Delete</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => void handleSave()}
          style={[styles.saveBtn, { backgroundColor: tokens.accent, borderRadius: radii.full }]}
        >
          <Text style={[styles.saveText, { color: tokens.onAccent }]}>Save</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: 110 },
  tabSegment: {
    flexDirection: 'row',
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    minHeight: TOUCH_TARGET_MIN_PX,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionBlock: { gap: spacing.sm },
  sectionLabel: { fontSize: 13, fontWeight: '700', marginTop: 4 },
  helper: { fontSize: 12 },
  mediaActionRow: { flexDirection: 'row', alignItems: 'center', gap: TOUCH_TARGET_GAP_MIN_PX },
  uploadTile: {
    flex: 1,
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  removeChip: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  btnLabel: { fontSize: 13, fontWeight: '600' },
  swatchRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  iconChip: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  colorCircle: {
    width: TOUCH_TARGET_MIN_PX,
    height: TOUCH_TARGET_MIN_PX,
    borderRadius: TOUCH_TARGET_MIN_PX / 2,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 4,
  },
  rowTitle: { fontSize: 14, fontWeight: '600' },
  input: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 15,
  },
  footerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderTopWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
  },
  deleteBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  deleteText: { fontSize: 14, fontWeight: '700' },
  saveBtn: {
    flex: 1,
    minHeight: TOUCH_TARGET_MIN_PX,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveText: { fontSize: 15, fontWeight: '700' },
});
