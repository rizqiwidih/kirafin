import type { WalletEntity, WalletGroupEntity } from '../schemas/entities';
import type { WalletTextColorMode, WalletType } from '../types/domain';

export const WALLET_CARD_ASPECT_RATIO = 1.586;
export const WALLET_CARD_MIN_WIDTH_PX = 632;
export const WALLET_CARD_MIN_HEIGHT_PX = 398;
export const WALLET_CARD_TARGET_WIDTH_PX = 1260;
export const WALLET_CARD_TARGET_HEIGHT_PX = 794;
export const WALLET_LOGO_MIN_SIZE_PX = 128;
export const WALLET_LOGO_TARGET_SIZE_PX = 256;

export interface WalletCardColorOption {
  readonly token: string;
  readonly label: string;
  readonly hex: string;
}

export const WALLET_CARD_COLOR_PALETTE: readonly WalletCardColorOption[] = [
  { token: 'cobalt', label: 'Cobalt Blue', hex: '#0056A6' },
  { token: 'azure', label: 'Azure', hex: '#2563EB' },
  { token: 'emerald', label: 'Emerald', hex: '#047857' },
  { token: 'amber', label: 'Amber Gold', hex: '#D97706' },
  { token: 'indigo', label: 'Indigo', hex: '#4F46E5' },
  { token: 'violet', label: 'Violet', hex: '#7C3AED' },
  { token: 'crimson', label: 'Crimson', hex: '#BE123C' },
  { token: 'cyan', label: 'Cyan Teal', hex: '#0891B2' },
  { token: 'magenta', label: 'Rose', hex: '#DB2777' },
  { token: 'slate', label: 'Graphite', hex: '#1E293B' },
  { token: 'ivory', label: 'Light Pearl', hex: '#E2E8F0' },
];

export interface WalletPresetDefinition {
  readonly id: string;
  readonly label: string;
  readonly shortCode: string;
  readonly institutionCode: string;
  readonly walletType: WalletType;
  readonly colorToken: string;
  readonly iconKey: string;
  readonly hasAutoNotification: boolean;
}

export const INDONESIAN_WALLET_PRESETS: readonly WalletPresetDefinition[] = [
  {
    id: 'bca',
    label: 'BCA',
    shortCode: 'BCA',
    institutionCode: 'bca',
    walletType: 'bank',
    colorToken: 'cobalt',
    iconKey: 'bank',
    hasAutoNotification: true,
  },
  {
    id: 'mandiri',
    label: 'Mandiri',
    shortCode: 'MDR',
    institutionCode: 'mandiri',
    walletType: 'bank',
    colorToken: 'azure',
    iconKey: 'bank',
    hasAutoNotification: true,
  },
  {
    id: 'bri',
    label: 'BRI',
    shortCode: 'BRI',
    institutionCode: 'bri',
    walletType: 'bank',
    colorToken: 'cobalt',
    iconKey: 'bank',
    hasAutoNotification: true,
  },
  {
    id: 'bni',
    label: 'BNI',
    shortCode: 'BNI',
    institutionCode: 'bni',
    walletType: 'bank',
    colorToken: 'amber',
    iconKey: 'bank',
    hasAutoNotification: true,
  },
  {
    id: 'bsi',
    label: 'BSI',
    shortCode: 'BSI',
    institutionCode: 'bsi',
    walletType: 'bank',
    colorToken: 'emerald',
    iconKey: 'bank',
    hasAutoNotification: true,
  },
  {
    id: 'jago',
    label: 'Jago',
    shortCode: 'JGO',
    institutionCode: 'jago',
    walletType: 'bank',
    colorToken: 'amber',
    iconKey: 'bank',
    hasAutoNotification: true,
  },
  {
    id: 'seabank',
    label: 'SeaBank',
    shortCode: 'SEA',
    institutionCode: 'seabank',
    walletType: 'bank',
    colorToken: 'crimson',
    iconKey: 'bank',
    hasAutoNotification: true,
  },
  {
    id: 'blu',
    label: 'blu by BCA',
    shortCode: 'BLU',
    institutionCode: 'blu',
    walletType: 'bank',
    colorToken: 'cyan',
    iconKey: 'bank',
    hasAutoNotification: true,
  },
  {
    id: 'gopay',
    label: 'GoPay',
    shortCode: 'GO',
    institutionCode: 'gopay',
    walletType: 'e_wallet',
    colorToken: 'cyan',
    iconKey: 'smartphone',
    hasAutoNotification: true,
  },
  {
    id: 'ovo',
    label: 'OVO',
    shortCode: 'OVO',
    institutionCode: 'ovo',
    walletType: 'e_wallet',
    colorToken: 'indigo',
    iconKey: 'smartphone',
    hasAutoNotification: true,
  },
  {
    id: 'dana',
    label: 'DANA',
    shortCode: 'DNA',
    institutionCode: 'dana',
    walletType: 'e_wallet',
    colorToken: 'azure',
    iconKey: 'smartphone',
    hasAutoNotification: true,
  },
  {
    id: 'shopeepay',
    label: 'ShopeePay',
    shortCode: 'SP',
    institutionCode: 'shopeepay',
    walletType: 'e_wallet',
    colorToken: 'crimson',
    iconKey: 'smartphone',
    hasAutoNotification: true,
  },
  {
    id: 'linkaja',
    label: 'LinkAja',
    shortCode: 'LA',
    institutionCode: 'linkaja',
    walletType: 'e_wallet',
    colorToken: 'crimson',
    iconKey: 'smartphone',
    hasAutoNotification: true,
  },
];

export const PAYLATER_PROVIDER_PRESETS: readonly WalletPresetDefinition[] = [
  {
    id: 'gopay_later',
    label: 'GoPay Later',
    shortCode: 'GPL',
    institutionCode: 'gopay_later',
    walletType: 'paylater',
    colorToken: 'cyan',
    iconKey: 'clock',
    hasAutoNotification: false,
  },
  {
    id: 'kredivo',
    label: 'Kredivo',
    shortCode: 'KRD',
    institutionCode: 'kredivo',
    walletType: 'paylater',
    colorToken: 'azure',
    iconKey: 'clock',
    hasAutoNotification: false,
  },
  {
    id: 'spaylater',
    label: 'SPayLater',
    shortCode: 'SPL',
    institutionCode: 'spaylater',
    walletType: 'paylater',
    colorToken: 'crimson',
    iconKey: 'clock',
    hasAutoNotification: false,
  },
];

function linearizeChannel(channel255: number): number {
  const srgb = channel255 / 255;
  return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

export function computeHexRelativeLuminance(hex: string): number {
  const cleaned = hex.replace('#', '').trim();
  const normalized =
    cleaned.length === 3
      ? cleaned
          .split('')
          .map((ch) => `${ch}${ch}`)
          .join('')
      : cleaned.padEnd(6, '0').slice(0, 6);
  const r = Number.parseInt(normalized.slice(0, 2), 16) || 0;
  const g = Number.parseInt(normalized.slice(2, 4), 16) || 0;
  const b = Number.parseInt(normalized.slice(4, 6), 16) || 0;
  return 0.2126 * linearizeChannel(r) + 0.7152 * linearizeChannel(g) + 0.0722 * linearizeChannel(b);
}

export function computeContrastRatio(l1: number, l2: number): number {
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function getWalletCardHex(colorToken: string): string {
  return WALLET_CARD_COLOR_PALETTE.find((c) => c.token === colorToken)?.hex ?? '#047857';
}

export interface CardTextContrastResult {
  readonly resolvedMode: 'light' | 'dark';
  readonly textHex: string;
  readonly secondaryTextHex: string;
  readonly pillBgHex: string;
  readonly needsScrim: boolean;
  readonly scrimColor: string;
  readonly contrastRatio: number;
}

export function resolveCardTextContrast(params: {
  readonly colorToken: string;
  readonly customLuminance?: number | null;
  readonly textColorMode: WalletTextColorMode;
}): CardTextContrastResult {
  const bgHex = getWalletCardHex(params.colorToken);
  const bgLuminance =
    typeof params.customLuminance === 'number' &&
    params.customLuminance >= 0 &&
    params.customLuminance <= 1
      ? params.customLuminance
      : computeHexRelativeLuminance(bgHex);

  const whiteRatio = computeContrastRatio(1, bgLuminance);
  const darkRatio = computeContrastRatio(bgLuminance, computeHexRelativeLuminance('#11161B'));

  const resolvedMode: 'light' | 'dark' =
    params.textColorMode === 'light'
      ? 'light'
      : params.textColorMode === 'dark'
        ? 'dark'
        : whiteRatio >= darkRatio
          ? 'light'
          : 'dark';

  const rawRatio = resolvedMode === 'light' ? whiteRatio : darkRatio;
  const hasPhotoLuminance = typeof params.customLuminance === 'number';
  const needsScrim = hasPhotoLuminance || rawRatio < 4.5;

  if (resolvedMode === 'light') {
    return {
      resolvedMode: 'light',
      textHex: '#FFFFFF',
      secondaryTextHex: '#E2E8F0',
      pillBgHex: 'rgba(15, 23, 42, 0.36)',
      needsScrim,
      scrimColor: 'rgba(10, 14, 18, 0.45)',
      contrastRatio: Math.round(rawRatio * 100) / 100,
    };
  }

  return {
    resolvedMode: 'dark',
    textHex: '#11161B',
    secondaryTextHex: '#334155',
    pillBgHex: 'rgba(255, 255, 255, 0.55)',
    needsScrim,
    scrimColor: 'rgba(248, 250, 252, 0.48)',
    contrastRatio: Math.round(rawRatio * 100) / 100,
  };
}

export function getDefaultIncludeInTotalBalance(type: WalletType): boolean {
  return type !== 'credit_card' && type !== 'paylater';
}

// Invariant: every wallet passed here is denominated in the workspace base
// currency. App wallet creation is restricted to that currency until explicit
// FX entry exists, so cached balances can be summed without conversion.
export function computeRecordedTotalBalanceMinor(
  wallets: readonly Pick<
    WalletEntity,
    'cachedBalanceMinor' | 'includeInTotalBalance' | 'deletedAt' | 'isArchived' | 'currencyCode'
  >[],
  baseCurrency = 'IDR',
): number {
  // Amounts are minor units of their own currency. Summing raw minor units from
  // different currencies would be wrong, so wallets outside the workspace base
  // currency are excluded from this base-currency total.
  const normalizedBase = baseCurrency.toUpperCase();
  let total = 0;
  for (const w of wallets) {
    if (w.deletedAt || w.isArchived || !w.includeInTotalBalance) continue;
    if (w.currencyCode.toUpperCase() !== normalizedBase) continue;
    total += w.cachedBalanceMinor;
  }
  return total;
}

export interface WalletDisplaySections<T extends WalletEntity = WalletEntity> {
  readonly emoneyCards: readonly T[];
  readonly emoneyTotalMinor: number;
  readonly groupedSections: ReadonlyArray<{
    readonly group: WalletGroupEntity;
    readonly wallets: readonly T[];
    readonly totalMinor: number;
  }>;
  readonly ungroupedLiquid: readonly T[];
  readonly creditAndPaylater: readonly T[];
  readonly investmentWallets: readonly T[];
}

export function organizeWalletsForDisplay<T extends WalletEntity>(params: {
  readonly wallets: readonly T[];
  readonly groups: readonly WalletGroupEntity[];
}): WalletDisplaySections<T> {
  const activeWallets = params.wallets.filter((w) => !w.deletedAt && !w.isArchived);
  const activeGroups = [...params.groups]
    .filter((g) => !g.deletedAt)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const validGroupIds = new Set(activeGroups.map((g) => g.id));

  const emoneyCards = activeWallets.filter((w) => w.type === 'e_money');
  const emoneyTotalMinor = emoneyCards.reduce((sum, w) => sum + w.cachedBalanceMinor, 0);

  const nonEmoney = activeWallets.filter((w) => w.type !== 'e_money');
  const groupedSections = activeGroups
    .map((group) => {
      const members = nonEmoney.filter((w) => w.walletGroupId === group.id);
      return {
        group,
        wallets: members,
        totalMinor: members.reduce((sum, w) => sum + w.cachedBalanceMinor, 0),
      };
    })
    .filter((section) => section.wallets.length > 0);

  const ungrouped = nonEmoney.filter(
    (w) => !w.walletGroupId || !validGroupIds.has(w.walletGroupId),
  );
  const creditAndPaylater = ungrouped.filter(
    (w) => w.type === 'credit_card' || w.type === 'paylater',
  );
  const investmentWallets = ungrouped.filter((w) => w.type === 'investment');
  const ungroupedLiquid = ungrouped.filter(
    (w) => w.type === 'cash' || w.type === 'bank' || w.type === 'e_wallet',
  );

  return {
    emoneyCards,
    emoneyTotalMinor,
    groupedSections,
    ungroupedLiquid,
    creditAndPaylater,
    investmentWallets,
  };
}
