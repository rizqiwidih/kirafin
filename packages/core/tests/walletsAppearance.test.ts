import { describe, expect, it } from 'vitest';
import {
  computeRecordedTotalBalanceMinor,
  getDefaultIncludeInTotalBalance,
  INDONESIAN_WALLET_PRESETS,
  organizeWalletsForDisplay,
  PAYLATER_PROVIDER_PRESETS,
  resolveCardTextContrast,
  WALLET_CARD_ASPECT_RATIO,
  type WalletEntity,
  WalletEntitySchema,
  type WalletGroupEntity,
} from '../src';

const WS_ID = '0195a000-0000-7000-8000-000000000201';
const NOW = '2026-12-03T10:00:00.000Z';

function buildWallet(overrides: Partial<WalletEntity>): WalletEntity {
  return WalletEntitySchema.parse({
    id: overrides.id ?? '0195a000-0000-7000-8000-000000000301',
    workspaceId: WS_ID,
    name: overrides.name ?? 'Wallet',
    type: overrides.type ?? 'bank',
    openingBalanceMinor: overrides.openingBalanceMinor ?? 0,
    cachedBalanceMinor: overrides.cachedBalanceMinor ?? 0,
    includeInTotalBalance:
      overrides.includeInTotalBalance ?? getDefaultIncludeInTotalBalance(overrides.type ?? 'bank'),
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  });
}

describe('Wallet card appearance contrast & total balance filters', () => {
  it('resolves WCAG-compliant light text on dark swatches and dark text on light swatches in auto mode', () => {
    const onDark = resolveCardTextContrast({
      colorToken: 'cobalt',
      textColorMode: 'auto',
    });
    expect(onDark.resolvedMode).toBe('light');
    expect(onDark.textHex).toBe('#FFFFFF');
    expect(onDark.contrastRatio).toBeGreaterThanOrEqual(4.5);

    const onLight = resolveCardTextContrast({
      colorToken: 'ivory',
      textColorMode: 'auto',
    });
    expect(onLight.resolvedMode).toBe('dark');
    expect(onLight.textHex).toBe('#11161B');
    expect(onLight.contrastRatio).toBeGreaterThanOrEqual(4.5);
  });

  it('adds readability scrim when custom card photo luminance is provided or mid-tone contrast drops below 4.5:1', () => {
    const customBrightPhoto = resolveCardTextContrast({
      colorToken: 'cobalt',
      customLuminance: 0.72,
      textColorMode: 'auto',
    });
    expect(customBrightPhoto.resolvedMode).toBe('dark');
    expect(customBrightPhoto.needsScrim).toBe(true);

    const forcedLightOnAmber = resolveCardTextContrast({
      colorToken: 'amber',
      textColorMode: 'light',
    });
    expect(forcedLightOnAmber.resolvedMode).toBe('light');
    expect(forcedLightOnAmber.needsScrim).toBe(true);
  });

  it('defaults include_in_total_balance to true for liquid/e_money and false for credit_card/paylater', () => {
    expect(getDefaultIncludeInTotalBalance('cash')).toBe(true);
    expect(getDefaultIncludeInTotalBalance('bank')).toBe(true);
    expect(getDefaultIncludeInTotalBalance('e_wallet')).toBe(true);
    expect(getDefaultIncludeInTotalBalance('e_money')).toBe(true);
    expect(getDefaultIncludeInTotalBalance('credit_card')).toBe(false);
    expect(getDefaultIncludeInTotalBalance('paylater')).toBe(false);

    const wallets: WalletEntity[] = [
      buildWallet({
        id: '0195a000-0000-7000-8000-000000000301',
        type: 'bank',
        cachedBalanceMinor: 2_086_188,
      }),
      buildWallet({
        id: '0195a000-0000-7000-8000-000000000302',
        type: 'e_money',
        cachedBalanceMinor: 85_000,
      }),
      buildWallet({
        id: '0195a000-0000-7000-8000-000000000303',
        type: 'paylater',
        cachedBalanceMinor: -350_000,
      }),
    ];

    expect(computeRecordedTotalBalanceMinor(wallets)).toBe(2_171_188);
  });

  it('organizes e-money cards stack and wallet groups while hiding empty groups', () => {
    const groups: WalletGroupEntity[] = [
      {
        id: '0195a000-0000-7000-8000-000000000801',
        workspaceId: WS_ID,
        name: 'Daily Spending',
        iconKey: 'folder',
        sortOrder: 1,
        createdAt: NOW,
        updatedAt: NOW,
        deletedAt: null,
        version: 1,
        updatedByDeviceId: 'local',
      },
      {
        id: '0195a000-0000-7000-8000-000000000802',
        workspaceId: WS_ID,
        name: 'Empty Hidden Group',
        iconKey: 'folder',
        sortOrder: 2,
        createdAt: NOW,
        updatedAt: NOW,
        deletedAt: null,
        version: 1,
        updatedByDeviceId: 'local',
      },
    ];

    const sections = organizeWalletsForDisplay({
      groups,
      wallets: [
        buildWallet({
          id: '0195a000-0000-7000-8000-000000000301',
          name: 'BCA',
          type: 'bank',
          walletGroupId: groups[0]?.id ?? null,
          cachedBalanceMinor: 1_500_000,
        }),
        buildWallet({
          id: '0195a000-0000-7000-8000-000000000302',
          name: 'Mandiri e-money',
          type: 'e_money',
          emoneyIssuer: 'mandiri_emoney',
          cardLast4: '4321',
          cachedBalanceMinor: 75_000,
        }),
        buildWallet({
          id: '0195a000-0000-7000-8000-000000000303',
          name: 'SPayLater',
          type: 'paylater',
          cachedBalanceMinor: -200_000,
        }),
      ],
    });

    expect(sections.emoneyCards).toHaveLength(1);
    expect(sections.emoneyTotalMinor).toBe(75_000);
    expect(sections.groupedSections).toHaveLength(1);
    expect(sections.groupedSections[0]?.totalMinor).toBe(1_500_000);
    expect(sections.creditAndPaylater).toHaveLength(1);
    expect(WALLET_CARD_ASPECT_RATIO).toBeCloseTo(1.586, 3);
    expect(INDONESIAN_WALLET_PRESETS.some((p) => p.hasAutoNotification)).toBe(true);
    expect(PAYLATER_PROVIDER_PRESETS.every((p) => p.walletType === 'paylater')).toBe(true);
  });
});
