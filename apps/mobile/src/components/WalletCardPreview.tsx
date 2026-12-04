import {
  DEFAULT_BALANCE_MASK,
  formatMoney,
  getWalletCardHex,
  resolveCardTextContrast,
  WALLET_CARD_ASPECT_RATIO,
  type WalletTextColorMode,
  type WalletType,
} from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { ArrowUpRight } from 'lucide-react-native';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

export interface WalletCardPreviewProps {
  readonly name: string;
  readonly type: WalletType;
  readonly currencyCode: string;
  readonly balanceMinor: number;
  readonly isBalanceVisible: boolean;
  readonly colorToken: string;
  readonly iconKey: string;
  readonly textColorMode: WalletTextColorMode;
  readonly showNameOnCard: boolean;
  readonly showLogoOnCard: boolean;
  readonly cardImageUri?: string | null | undefined;
  readonly logoImageUri?: string | null | undefined;
  readonly computedLuminance?: number | null | undefined;
  readonly cardLast4?: string | null | undefined;
  readonly quickLogLabel?: string | undefined;
  readonly onQuickLogPress?: (() => void) | undefined;
  readonly onEditPress?: (() => void) | undefined;
}

function getWalletTypeBadgeLabel(type: WalletType): string {
  switch (type) {
    case 'bank':
      return 'Bank';
    case 'e_wallet':
      return 'E-Wallet';
    case 'credit_card':
      return 'Kredit';
    case 'paylater':
      return 'PayLater';
    case 'e_money':
      return 'E-Money';
    case 'investment':
      return 'Investasi';
    default:
      return 'Tunai';
  }
}

export function WalletCardPreview({
  name,
  type,
  currencyCode,
  balanceMinor,
  isBalanceVisible,
  colorToken,
  iconKey,
  textColorMode,
  showNameOnCard,
  showLogoOnCard,
  cardImageUri,
  logoImageUri,
  computedLuminance,
  cardLast4,
  quickLogLabel = '+ Catat',
  onQuickLogPress,
  onEditPress,
}: WalletCardPreviewProps) {
  const bgHex = getWalletCardHex(colorToken);
  const contrast = resolveCardTextContrast({
    colorToken,
    customLuminance: cardImageUri ? (computedLuminance ?? 0.35) : null,
    textColorMode,
  });

  const badgeCode = iconKey.slice(0, 3).toUpperCase();

  return (
    <View style={[styles.cardFrame, { backgroundColor: bgHex, borderRadius: radii.card }]}>
      {cardImageUri ? (
        <Image source={{ uri: cardImageUri }} style={styles.bgImage} resizeMode="cover" />
      ) : null}

      {contrast.needsScrim ? (
        <View style={[styles.scrimOverlay, { backgroundColor: contrast.scrimColor }]} />
      ) : null}

      <View style={styles.innerContent}>
        <View style={styles.topRow}>
          <View style={styles.brandGroup}>
            {showLogoOnCard ? (
              logoImageUri ? (
                <Image
                  source={{ uri: logoImageUri }}
                  style={[styles.logoImage, { borderRadius: radii.sm }]}
                  resizeMode="cover"
                />
              ) : (
                <View
                  style={[
                    styles.logoFallback,
                    { backgroundColor: contrast.pillBgHex, borderRadius: radii.sm },
                  ]}
                >
                  <Text style={[styles.logoFallbackText, { color: contrast.textHex }]}>
                    {badgeCode}
                  </Text>
                </View>
              )
            ) : null}
            {showNameOnCard ? (
              <Text numberOfLines={1} style={[styles.cardName, { color: contrast.textHex }]}>
                {name || 'Wallet'}
              </Text>
            ) : null}
          </View>
          <View style={styles.topRightGroup}>
            <Text style={[styles.typeBadge, { color: contrast.secondaryTextHex }]}>
              {getWalletTypeBadgeLabel(type)}
              {cardLast4 ? ` · ••${cardLast4}` : ''}
            </Text>
            {onEditPress ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Edit Dompet"
                onPress={onEditPress}
                style={[
                  styles.editCircleBtn,
                  { backgroundColor: contrast.pillBgHex, borderRadius: radii.full },
                ]}
              >
                <ArrowUpRight size={15} color={contrast.textHex} strokeWidth={2.2} />
              </Pressable>
            ) : null}
          </View>
        </View>

        <View style={styles.balanceSection}>
          <Text style={[styles.balanceAmount, { color: contrast.textHex }]}>
            {isBalanceVisible ? formatMoney(balanceMinor, currencyCode) : DEFAULT_BALANCE_MASK}
          </Text>
        </View>

        <View style={styles.footerRow}>
          {onQuickLogPress ? (
            <Pressable
              accessibilityRole="button"
              onPress={onQuickLogPress}
              style={[
                styles.quickLogPill,
                { backgroundColor: contrast.pillBgHex, borderRadius: radii.full },
              ]}
            >
              <Text style={[styles.quickLogText, { color: contrast.textHex }]}>
                {quickLogLabel}
              </Text>
            </Pressable>
          ) : (
            <View
              style={[
                styles.quickLogPill,
                { backgroundColor: contrast.pillBgHex, borderRadius: radii.full },
              ]}
            >
              <Text style={[styles.quickLogText, { color: contrast.textHex }]}>
                {quickLogLabel}
              </Text>
            </View>
          )}
          <Text style={[styles.currencyTag, { color: contrast.secondaryTextHex }]}>
            {currencyCode}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cardFrame: {
    width: '100%',
    aspectRatio: WALLET_CARD_ASPECT_RATIO,
    overflow: 'hidden',
    position: 'relative',
  },
  bgImage: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },
  scrimOverlay: {
    ...StyleSheet.absoluteFillObject,
  },
  innerContent: {
    flex: 1,
    padding: spacing.md,
    justifyContent: 'space-between',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  topRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  editCircleBtn: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  logoImage: {
    width: 30,
    height: 30,
  },
  logoFallback: {
    minWidth: 30,
    height: 30,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoFallbackText: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 10,
  },
  cardName: {
    flexShrink: 1,
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 15,
  },
  typeBadge: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 12,
  },
  balanceSection: {
    justifyContent: 'center',
  },
  balanceAmount: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 24,
    fontVariant: ['tabular-nums'],
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  quickLogPill: {
    minHeight: TOUCH_TARGET_MIN_PX - 8,
    paddingHorizontal: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  quickLogText: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 13,
  },
  currencyTag: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 12,
  },
});
