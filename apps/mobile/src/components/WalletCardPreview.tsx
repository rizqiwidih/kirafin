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
  readonly onQuickLogPress?: (() => void) | undefined;
}

function getWalletTypeBadgeLabel(type: WalletType): string {
  switch (type) {
    case 'bank':
      return 'Bank';
    case 'e_wallet':
      return 'E-Wallet';
    case 'credit_card':
      return 'Credit';
    case 'paylater':
      return 'PayLater';
    case 'e_money':
      return 'E-Money';
    case 'investment':
      return 'Invest';
    default:
      return 'Cash';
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
  onQuickLogPress,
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
          <Text style={[styles.typeBadge, { color: contrast.secondaryTextHex }]}>
            {getWalletTypeBadgeLabel(type)}
            {cardLast4 ? ` · ••${cardLast4}` : ''}
          </Text>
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
              <Text style={[styles.quickLogText, { color: contrast.textHex }]}>+ Log</Text>
            </Pressable>
          ) : (
            <View
              style={[
                styles.quickLogPill,
                { backgroundColor: contrast.pillBgHex, borderRadius: radii.full },
              ]}
            >
              <Text style={[styles.quickLogText, { color: contrast.textHex }]}>+ Log</Text>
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
    fontSize: 10,
    fontWeight: '700',
  },
  cardName: {
    flexShrink: 1,
    fontSize: 15,
    fontWeight: '700',
  },
  typeBadge: {
    fontSize: 12,
    fontWeight: '600',
  },
  balanceSection: {
    justifyContent: 'center',
  },
  balanceAmount: {
    fontSize: 24,
    fontWeight: '700',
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
    fontSize: 13,
    fontWeight: '600',
  },
  currencyTag: {
    fontSize: 12,
    fontWeight: '600',
  },
});
