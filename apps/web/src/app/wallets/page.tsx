'use client';

import {
  computeRecordedTotalBalanceMinor,
  DEFAULT_BALANCE_MASK,
  formatMoney,
  getDefaultIncludeInTotalBalance,
  getWalletCardHex,
  INDONESIAN_WALLET_PRESETS,
  organizeWalletsForDisplay,
  PAYLATER_PROVIDER_PRESETS,
  resolveCardTextContrast,
  WALLET_CARD_COLOR_PALETTE,
  type WalletEntity,
  type WalletGroupEntity,
  type WalletTextColorMode,
  type WalletType,
} from '@kirafin/core';
import Link from 'next/link';
import { type ChangeEvent, useCallback, useEffect, useState } from 'react';
import { createWebRepository } from '../../db/repository';
import type { WalletLocalMediaRecord } from '../../db/schema';

const LOCAL_USER_ID = 'local-owner';

async function cropImageFileToDataUrl(
  file: File,
  targetW: number,
  targetH: number,
  minW: number,
  minH: number,
): Promise<{ dataUrl: string; luminance: number }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image file.'));
      el.src = objectUrl;
    });
    if (img.width < minW || img.height < minH) {
      throw new Error(`Image must be at least ${minW} x ${minH} px.`);
    }
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');

    const srcRatio = img.width / img.height;
    const targetRatio = targetW / targetH;
    let sx = 0;
    let sy = 0;
    let sw = img.width;
    let sh = img.height;
    if (srcRatio > targetRatio) {
      sw = img.height * targetRatio;
      sx = (img.width - sw) / 2;
    } else {
      sh = img.width / targetRatio;
      sy = (img.height - sh) / 2;
    }

    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
    const pixels = ctx.getImageData(0, 0, targetW, targetH).data;
    let lumSum = 0;
    let samples = 0;
    for (let i = 0; i < pixels.length; i += 4 * 64) {
      const r = (pixels[i] ?? 0) / 255;
      const g = (pixels[i + 1] ?? 0) / 255;
      const b = (pixels[i + 2] ?? 0) / 255;
      lumSum += 0.2126 * r + 0.7152 * g + 0.0722 * b;
      samples += 1;
    }
    return {
      dataUrl: canvas.toDataURL('image/jpeg', 0.85),
      luminance: samples > 0 ? lumSum / samples : 0.35,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export default function WebWalletsPage() {
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [wallets, setWallets] = useState<WalletEntity[]>([]);
  const [groups, setGroups] = useState<WalletGroupEntity[]>([]);
  const [mediaMap, setMediaMap] = useState<Record<string, WalletLocalMediaRecord>>({});
  const [isBalanceVisible, setIsBalanceVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<WalletType>('bank');
  const [newBalance, setNewBalance] = useState('0');
  const [newColor, setNewColor] = useState('cobalt');
  const [newGroupName, setNewGroupName] = useState('');

  const [editingWallet, setEditingWallet] = useState<WalletEntity | null>(null);
  const [editTab, setEditTab] = useState<'general' | 'appearance'>('appearance');
  const [editName, setEditName] = useState('');
  const [editGroupId, setEditGroupId] = useState<string | null>(null);
  const [editIncludeInTotal, setEditIncludeInTotal] = useState(true);
  const [editColorToken, setEditColorToken] = useState('cobalt');
  const [editTextMode, setEditTextMode] = useState<WalletTextColorMode>('auto');
  const [editShowName, setEditShowName] = useState(true);
  const [editShowLogo, setEditShowLogo] = useState(true);
  const [editCardImage, setEditCardImage] = useState<string | null>(null);
  const [editLogoImage, setEditLogoImage] = useState<string | null>(null);
  const [editLuminance, setEditLuminance] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const repo = createWebRepository();
      const wsList = await repo.listWorkspaces();
      const ws = wsList[0] ?? null;
      setWorkspaceId(ws?.id ?? null);
      if (ws) {
        const [wRows, gRows, mMap] = await Promise.all([
          repo.listWallets({ workspaceId: ws.id, role: 'owner', userId: LOCAL_USER_ID }),
          repo.listWalletGroups(ws.id),
          repo.listWalletLocalMediaMap(),
        ]);
        setWallets(wRows);
        setGroups(gRows);
        setMediaMap(mMap);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to load wallets.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function openEditor(wallet: WalletEntity) {
    const localMedia = mediaMap[wallet.id];
    setEditingWallet(wallet);
    setEditTab('appearance');
    setEditName(wallet.name);
    setEditGroupId(wallet.walletGroupId);
    setEditIncludeInTotal(wallet.includeInTotalBalance);
    setEditColorToken(wallet.colorToken);
    setEditTextMode(wallet.textColorMode);
    setEditShowName(wallet.showNameOnCard);
    setEditShowLogo(wallet.showLogoOnCard);
    setEditCardImage(localMedia?.cardImageUri ?? null);
    setEditLogoImage(localMedia?.logoImageUri ?? null);
    setEditLuminance(localMedia?.computedLuminance ?? null);
    setStatusMessage(null);
  }

  async function handleAddWallet() {
    if (!workspaceId || !newName.trim()) return;
    const repo = createWebRepository();
    await repo.createWallet({
      workspaceId,
      name: newName.trim(),
      type: newType,
      openingBalanceMinor: Number.parseInt(newBalance.replace(/[^0-9-]/g, ''), 10) || 0,
      colorToken: newColor,
      includeInTotalBalance: getDefaultIncludeInTotalBalance(newType),
    });
    setNewName('');
    setNewBalance('0');
    setStatusMessage('Wallet saved locally and queued for sync.');
    await loadData();
  }

  async function handleAddGroup() {
    if (!workspaceId || !newGroupName.trim()) return;
    const repo = createWebRepository();
    await repo.upsertWalletGroupWithOutbox({ workspaceId, name: newGroupName.trim() });
    setNewGroupName('');
    await loadData();
  }

  async function handleCardImageUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await cropImageFileToDataUrl(file, 1260, 794, 632, 398);
      setEditCardImage(res.dataUrl);
      setEditLuminance(res.luminance);
      setStatusMessage('Cropped card image saved in browser storage only (1260 x 794 px).');
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Card image crop failed.');
    }
  }

  async function handleLogoImageUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await cropImageFileToDataUrl(file, 256, 256, 128, 128);
      setEditLogoImage(res.dataUrl);
      setEditShowLogo(true);
      setStatusMessage('Logo resized to 256 x 256 px in local browser storage only.');
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Logo upload failed.');
    }
  }

  async function handleSaveEdit() {
    if (!workspaceId || !editingWallet || !editName.trim()) return;
    const repo = createWebRepository();
    await repo.updateWalletWithOutbox({
      workspaceId,
      walletId: editingWallet.id,
      name: editName.trim(),
      walletGroupId: editGroupId,
      includeInTotalBalance: editIncludeInTotal,
      colorToken: editColorToken,
      textColorMode: editTextMode,
      showNameOnCard: editShowName,
      showLogoOnCard: editShowLogo,
    });
    if (editCardImage || editLogoImage) {
      await repo.upsertWalletLocalMedia({
        walletId: editingWallet.id,
        cardImageUri: editCardImage,
        logoImageUri: editLogoImage,
        computedLuminance: editLuminance,
      });
    } else {
      await repo.deleteWalletLocalMedia(editingWallet.id);
    }
    setEditingWallet(null);
    setStatusMessage('Wallet customization saved.');
    await loadData();
  }

  async function handleDeleteWallet() {
    if (!workspaceId || !editingWallet) return;
    const repo = createWebRepository();
    await repo.deleteWalletWithOutbox({ workspaceId, walletId: editingWallet.id });
    setEditingWallet(null);
    await loadData();
  }

  const sections = organizeWalletsForDisplay({ wallets, groups });
  const recordedTotalMinor = computeRecordedTotalBalanceMinor(wallets);

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-5 px-5 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-serif-accent text-lg text-[var(--accent-text)]">
            Cards that feel like yours.
          </p>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">
            Wallets, Cards &amp; Groups
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Customize card appearance locally while syncing balances, groups, and color tokens.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsBalanceVisible((p) => !p)}
            aria-pressed={isBalanceVisible}
            className="min-h-[44px] cursor-pointer rounded-[16px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]"
          >
            {isBalanceVisible ? 'Hide Balance' : 'Show Balance'}
          </button>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center rounded-[16px] border border-[var(--border-control)] px-4 text-sm font-semibold text-[var(--text-primary)]"
          >
            Dashboard
          </Link>
        </div>
      </div>

      {statusMessage ? (
        <div className="rounded-[24px] border border-[var(--border-control)] bg-[var(--surface)] p-3 text-sm text-[var(--text-secondary)]">
          {statusMessage}
        </div>
      ) : null}

      {loading ? (
        <section className="rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] p-6 text-sm text-[var(--text-secondary)]">
          Loading wallets and local card media...
        </section>
      ) : null}

      {!loading && errorMessage ? (
        <section className="rounded-[24px] border border-[var(--danger)] bg-[var(--surface)] p-6">
          <p className="text-sm text-[var(--danger)]">{errorMessage}</p>
          <button
            type="button"
            onClick={() => void loadData()}
            className="mt-3 min-h-[44px] cursor-pointer rounded-[16px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]"
          >
            Retry
          </button>
        </section>
      ) : null}

      {!loading && !errorMessage ? (
        <>
          <section className="rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5">
            <p className="text-xs font-semibold uppercase text-[var(--text-muted)]">
              Recorded Balance Total (Included Wallets)
            </p>
            <p className="tabular-nums mt-1 text-3xl font-bold text-[var(--text-primary)]">
              {isBalanceVisible ? formatMoney(recordedTotalMinor, 'IDR') : DEFAULT_BALANCE_MASK}
            </p>
          </section>

          <section className="rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5">
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              Add Wallet Preset or Group
            </h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {INDONESIAN_WALLET_PRESETS.slice(0, 8).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setNewName(preset.label);
                    setNewType(preset.walletType);
                    setNewColor(preset.colorToken);
                  }}
                  className="min-h-[44px] cursor-pointer rounded-full border border-[var(--border-control)] bg-[var(--surface-elevated)] px-3 text-xs font-semibold text-[var(--text-primary)]"
                >
                  {preset.label}
                </button>
              ))}
              {PAYLATER_PROVIDER_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setNewName(preset.label);
                    setNewType('paylater');
                    setNewColor(preset.colorToken);
                  }}
                  className="min-h-[44px] cursor-pointer rounded-full border border-[var(--border-control)] bg-[var(--surface-elevated)] px-3 text-xs font-semibold text-[var(--text-primary)]"
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-4">
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Wallet name"
                className="min-h-[44px] rounded-[16px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]"
              />
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as WalletType)}
                className="min-h-[44px] rounded-[16px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]"
              >
                <option value="bank">Bank</option>
                <option value="e_wallet">E-Wallet</option>
                <option value="cash">Cash</option>
                <option value="credit_card">Credit Card</option>
                <option value="paylater">PayLater</option>
                <option value="e_money">E-Money Card</option>
              </select>
              <input
                value={newBalance}
                onChange={(e) => setNewBalance(e.target.value)}
                placeholder="Opening balance"
                className="min-h-[44px] rounded-[16px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]"
              />
              <button
                type="button"
                onClick={() => void handleAddWallet()}
                className="min-h-[44px] cursor-pointer rounded-[16px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]"
              >
                Create Wallet
              </button>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <input
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                placeholder="New wallet group name"
                className="min-h-[44px] flex-1 rounded-[16px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]"
              />
              <button
                type="button"
                onClick={() => void handleAddGroup()}
                className="min-h-[44px] cursor-pointer rounded-[16px] border border-[var(--border-control)] bg-[var(--surface-elevated)] px-4 text-sm font-semibold text-[var(--text-primary)]"
              >
                Add Group
              </button>
            </div>
          </section>

          {sections.emoneyCards.length > 0 ? (
            <section className="rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5">
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                E-Money Cards ({sections.emoneyCards.length})
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Contactless chip scans run via Android NFC in the mobile app.
              </p>
            </section>
          ) : null}

          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {wallets.map((wallet) => {
              const localMedia = mediaMap[wallet.id];
              const contrast = resolveCardTextContrast({
                colorToken: wallet.colorToken,
                customLuminance: localMedia?.cardImageUri
                  ? (localMedia.computedLuminance ?? 0.35)
                  : null,
                textColorMode: wallet.textColorMode,
              });
              return (
                <div
                  key={wallet.id}
                  className="flex flex-col gap-2 rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] p-4"
                >
                  <div
                    className="relative flex aspect-[1.586/1] flex-col justify-between overflow-hidden rounded-[16px] p-4"
                    style={{
                      backgroundColor: getWalletCardHex(wallet.colorToken),
                      backgroundImage: localMedia?.cardImageUri
                        ? `url(${localMedia.cardImageUri})`
                        : undefined,
                      backgroundSize: 'cover',
                      backgroundPosition: 'center',
                      color: contrast.textHex,
                    }}
                  >
                    {contrast.needsScrim ? (
                      <div
                        className="pointer-events-none absolute inset-0"
                        style={{ backgroundColor: contrast.scrimColor }}
                      />
                    ) : null}
                    <div className="relative flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {wallet.showLogoOnCard && localMedia?.logoImageUri ? (
                          <div
                            role="img"
                            aria-label={`${wallet.name} logo`}
                            className="h-7 w-7 rounded-[6px] bg-cover bg-center"
                            style={{ backgroundImage: `url(${localMedia.logoImageUri})` }}
                          />
                        ) : null}
                        {wallet.showNameOnCard ? (
                          <span className="text-sm font-bold">{wallet.name}</span>
                        ) : null}
                      </div>
                      <span
                        className="text-xs font-semibold uppercase"
                        style={{ color: contrast.secondaryTextHex }}
                      >
                        {wallet.type}
                      </span>
                    </div>
                    <p className="tabular-nums relative text-2xl font-bold">
                      {formatMoney(wallet.cachedBalanceMinor, wallet.currencyCode)}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
                    <span>
                      {wallet.includeInTotalBalance ? 'Included in total' : 'Excluded from total'}
                    </span>
                    <button
                      type="button"
                      onClick={() => openEditor(wallet)}
                      className="min-h-[44px] cursor-pointer rounded-[16px] border border-[var(--border-control)] px-3 text-xs font-semibold text-[var(--text-primary)]"
                    >
                      Edit Card
                    </button>
                  </div>
                </div>
              );
            })}
          </section>

          {editingWallet ? (
            <section className="rounded-[24px] border border-[var(--accent)] bg-[var(--surface)] p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-[var(--text-primary)]">
                  Edit Wallet: {editingWallet.name}
                </h2>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditTab('general')}
                    className="min-h-[44px] cursor-pointer rounded-[16px] border border-[var(--border-control)] px-3 text-sm font-semibold text-[var(--text-primary)]"
                  >
                    General
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditTab('appearance')}
                    className="min-h-[44px] cursor-pointer rounded-[16px] border border-[var(--border-control)] px-3 text-sm font-semibold text-[var(--text-primary)]"
                  >
                    Appearance
                  </button>
                </div>
              </div>

              {editTab === 'appearance' ? (
                <div className="mt-4 flex flex-col gap-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="flex cursor-pointer flex-col gap-1 text-sm text-[var(--text-primary)]">
                      Card Image (min 632x398, stored locally at 1260x794)
                      <input type="file" accept="image/*" onChange={handleCardImageUpload} />
                    </label>
                    <label className="flex cursor-pointer flex-col gap-1 text-sm text-[var(--text-primary)]">
                      Square Logo (min 128x128, stored locally at 256x256)
                      <input type="file" accept="image/*" onChange={handleLogoImageUpload} />
                    </label>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {WALLET_CARD_COLOR_PALETTE.map((swatch) => (
                      <button
                        key={swatch.token}
                        type="button"
                        aria-label={`Select color ${swatch.label}`}
                        onClick={() => setEditColorToken(swatch.token)}
                        style={{ backgroundColor: swatch.hex }}
                        className={`h-11 w-11 cursor-pointer rounded-full border-2 ${
                          editColorToken === swatch.token
                            ? 'border-[var(--text-primary)]'
                            : 'border-[var(--border-control)]'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    {(['auto', 'light', 'dark'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setEditTextMode(mode)}
                        className={`min-h-[44px] cursor-pointer rounded-[16px] border px-4 text-sm font-semibold ${
                          editTextMode === mode
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]'
                            : 'border-[var(--border-control)] text-[var(--text-primary)]'
                        }`}
                      >
                        Text: {mode}
                      </button>
                    ))}
                    <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={editShowName}
                        onChange={(e) => setEditShowName(e.target.checked)}
                      />
                      Show name on card
                    </label>
                    <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={editShowLogo}
                        onChange={(e) => setEditShowLogo(e.target.checked)}
                      />
                      Show logo on card
                    </label>
                  </div>
                </div>
              ) : (
                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  <input
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="min-h-[44px] rounded-[16px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]"
                  />
                  <select
                    value={editGroupId ?? ''}
                    onChange={(e) => setEditGroupId(e.target.value || null)}
                    className="min-h-[44px] rounded-[16px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]"
                  >
                    <option value="">No Group</option>
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                  <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={editIncludeInTotal}
                      onChange={(e) => setEditIncludeInTotal(e.target.checked)}
                    />
                    Include in recorded total balance
                  </label>
                </div>
              )}

              <div className="mt-4 flex flex-wrap justify-between gap-2">
                <button
                  type="button"
                  onClick={() => void handleDeleteWallet()}
                  className="min-h-[44px] cursor-pointer rounded-[16px] border border-[var(--danger)] px-4 text-sm font-semibold text-[var(--danger)]"
                >
                  Delete Wallet
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingWallet(null)}
                    className="min-h-[44px] cursor-pointer rounded-[16px] border border-[var(--border-control)] px-4 text-sm font-semibold text-[var(--text-primary)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSaveEdit()}
                    className="min-h-[44px] cursor-pointer rounded-[16px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]"
                  >
                    Save Changes
                  </button>
                </div>
              </div>
            </section>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
