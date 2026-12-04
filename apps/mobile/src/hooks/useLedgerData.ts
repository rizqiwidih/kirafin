import type { PaydayWeekendShift } from '@kirafin/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect } from 'react';
import { mobileRepository } from '../db/repository';
import { scheduleWorkspaceSync } from '../services/syncEngine';
import { usePreferencesStore, useSessionStore, useSyncStore } from '../stores';

export const mobileQueryKeys = {
  workspaces: ['local', 'workspaces'] as const,
  walletGroups: (wsId: string) => ['ws', wsId, 'walletGroups'] as const,
  wallets: (wsId: string) => ['ws', wsId, 'wallets'] as const,
  walletLocalMedia: ['local', 'walletLocalMedia'] as const,
  categories: (wsId: string) => ['ws', wsId, 'categories'] as const,
  transactions: (wsId: string) => ['ws', wsId, 'transactions'] as const,
  transactionSplits: (wsId: string) => ['ws', wsId, 'transactionSplits'] as const,
  budgets: (wsId: string, cycleKey: string) => ['ws', wsId, 'budgets', cycleKey] as const,
  autoRules: (wsId: string) => ['ws', wsId, 'autoRules'] as const,
  notificationRules: (wsId: string) => ['ws', wsId, 'notificationRules'] as const,
  notificationDrafts: (wsId: string) => ['ws', wsId, 'notificationDrafts'] as const,
  notificationRawDrafts: (wsId: string) => ['ws', wsId, 'notificationRawDrafts'] as const,
  notificationAppSettings: (wsId: string) => ['ws', wsId, 'notificationAppSettings'] as const,
  monthlyNote: (wsId: string, monthKey: string) => ['ws', wsId, 'monthlyNote', monthKey] as const,
  holdings: (wsId: string) => ['ws', wsId, 'holdings'] as const,
  goals: (wsId: string) => ['ws', wsId, 'goals'] as const,
  bills: (wsId: string) => ['ws', wsId, 'bills'] as const,
  debts: (wsId: string) => ['ws', wsId, 'debts'] as const,
  pockets: (wsId: string) => ['ws', wsId, 'pockets'] as const,
  marketRates: ['local', 'marketRates'] as const,
};

export function useBootstrapLocalWorkspace() {
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const setWorkspaces = useSessionStore((s) => s.setWorkspaces);
  const user = useSessionStore((s) => s.user);
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const setPendingOutboxCount = useSyncStore((s) => s.setPendingOutboxCount);

  useEffect(() => {
    let existing = mobileRepository.listWorkspaces();
    if (existing.length === 0) {
      mobileRepository.createWorkspaceWithDefaults({
        name: locale === 'id' ? 'Pribadi' : 'Personal',
        type: 'personal',
        locale,
        userId: user.id,
      });
      existing = mobileRepository.listWorkspaces();
    }

    const mapped = existing.map((ws) => ({
      id: ws.id,
      name: ws.name,
      type: ws.type as 'personal' | 'couple' | 'family',
      role: 'owner' as const,
      baseCurrency: ws.baseCurrency,
      paydayDay: ws.paydayDay,
      paydayWeekendShift: ws.paydayWeekendShift as PaydayWeekendShift,
    }));

    setWorkspaces(mapped, activeWorkspaceId ?? mapped[0]?.id);
    setPendingOutboxCount(mobileRepository.countPendingOutbox());
  }, [activeWorkspaceId, locale, setPendingOutboxCount, setWorkspaces, user.id]);
}

export function useInvalidateWorkspace() {
  const queryClient = useQueryClient();
  const setPendingOutboxCount = useSyncStore((s) => s.setPendingOutboxCount);

  return useCallback(
    async (workspaceId: string) => {
      const pending = mobileRepository.countPendingOutbox(workspaceId);
      setPendingOutboxCount(pending);
      await queryClient.invalidateQueries({ queryKey: ['ws', workspaceId] });
      if (pending > 0) {
        scheduleWorkspaceSync(workspaceId);
      }
    },
    [queryClient, setPendingOutboxCount],
  );
}

export function useWalletGroupsQuery(workspaceId: string | null) {
  return useQuery({
    queryKey: workspaceId
      ? mobileQueryKeys.walletGroups(workspaceId)
      : ['ws', 'none', 'walletGroups'],
    enabled: Boolean(workspaceId),
    queryFn: () => (workspaceId ? mobileRepository.listWalletGroups(workspaceId) : []),
  });
}

export function useWalletLocalMediaQuery() {
  return useQuery({
    queryKey: mobileQueryKeys.walletLocalMedia,
    queryFn: () => mobileRepository.listWalletLocalMediaMap(),
  });
}

export function useWalletsQuery(workspaceId: string | null) {
  const role = useSessionStore((s) => s.activeRole);
  const userId = useSessionStore((s) => s.user.id);

  return useQuery({
    queryKey: workspaceId ? mobileQueryKeys.wallets(workspaceId) : ['ws', 'none', 'wallets'],
    enabled: Boolean(workspaceId),
    queryFn: () => {
      if (!workspaceId) return [];
      return mobileRepository.listWallets({ workspaceId, role, userId });
    },
  });
}

export function useCategoriesQuery(workspaceId: string | null) {
  return useQuery({
    queryKey: workspaceId ? mobileQueryKeys.categories(workspaceId) : ['ws', 'none', 'categories'],
    enabled: Boolean(workspaceId),
    queryFn: () => {
      if (!workspaceId) return [];
      return mobileRepository.listCategories(workspaceId);
    },
  });
}

export function useTransactionsQuery(workspaceId: string | null) {
  const role = useSessionStore((s) => s.activeRole);
  const userId = useSessionStore((s) => s.user.id);

  return useQuery({
    queryKey: workspaceId
      ? mobileQueryKeys.transactions(workspaceId)
      : ['ws', 'none', 'transactions'],
    enabled: Boolean(workspaceId),
    queryFn: () => {
      if (!workspaceId) return [];
      return mobileRepository.listTransactions({ workspaceId, role, userId });
    },
  });
}

export function useTransactionSplitsQuery(workspaceId: string | null) {
  return useQuery({
    queryKey: workspaceId
      ? mobileQueryKeys.transactionSplits(workspaceId)
      : ['ws', 'none', 'transactionSplits'],
    enabled: Boolean(workspaceId),
    queryFn: () => {
      if (!workspaceId) return [];
      return mobileRepository.listTransactionSplits(workspaceId);
    },
  });
}

export function useBudgetsQuery(workspaceId: string | null, cycleKey: string) {
  return useQuery({
    queryKey: workspaceId
      ? mobileQueryKeys.budgets(workspaceId, cycleKey)
      : ['ws', 'none', 'budgets'],
    enabled: Boolean(workspaceId),
    queryFn: () => {
      if (!workspaceId) return [];
      return mobileRepository.listBudgets(workspaceId, cycleKey);
    },
  });
}

export function useAutoRulesQuery(workspaceId: string | null) {
  return useQuery({
    queryKey: workspaceId ? mobileQueryKeys.autoRules(workspaceId) : ['ws', 'none', 'autoRules'],
    enabled: Boolean(workspaceId),
    queryFn: () => {
      if (!workspaceId) return [];
      return mobileRepository.listAutoCategoryRules(workspaceId);
    },
  });
}

export function useNotificationRulesQuery(workspaceId: string | null) {
  return useQuery({
    queryKey: workspaceId
      ? mobileQueryKeys.notificationRules(workspaceId)
      : ['ws', 'none', 'notificationRules'],
    enabled: Boolean(workspaceId),
    queryFn: () => {
      if (!workspaceId) return [];
      return mobileRepository.listNotificationRules(workspaceId);
    },
  });
}

export function usePendingDraftsQuery(workspaceId: string | null) {
  return useQuery({
    queryKey: workspaceId
      ? mobileQueryKeys.notificationDrafts(workspaceId)
      : ['ws', 'none', 'notificationDrafts'],
    enabled: Boolean(workspaceId),
    queryFn: () => {
      if (!workspaceId) return [];
      return mobileRepository.listPendingNotificationDrafts(workspaceId);
    },
  });
}

export function useMonthlyEvaluationNoteQuery(workspaceId: string | null, monthKey: string) {
  return useQuery({
    queryKey: workspaceId
      ? mobileQueryKeys.monthlyNote(workspaceId, monthKey)
      : ['ws', 'none', 'monthlyNote', monthKey],
    enabled: Boolean(workspaceId),
    queryFn: () => {
      if (!workspaceId) return null;
      return mobileRepository.getMonthlyEvaluationNote(workspaceId, monthKey) ?? null;
    },
  });
}

export function useNotificationAppSettingsQuery(workspaceId: string | null) {
  return useQuery({
    queryKey: workspaceId
      ? mobileQueryKeys.notificationAppSettings(workspaceId)
      : ['ws', 'none', 'notificationAppSettings'],
    enabled: Boolean(workspaceId),
    queryFn: () => {
      if (!workspaceId) return [];
      return mobileRepository.listNotificationAppSettings(workspaceId);
    },
  });
}

export function usePendingRawDraftsQuery(workspaceId: string | null) {
  return useQuery({
    queryKey: workspaceId
      ? mobileQueryKeys.notificationRawDrafts(workspaceId)
      : ['ws', 'none', 'notificationRawDrafts'],
    enabled: Boolean(workspaceId),
    queryFn: () => {
      if (!workspaceId) return [];
      return mobileRepository.listPendingRawNotificationDrafts(workspaceId);
    },
  });
}

export function useHoldingsQuery(workspaceId: string | null) {
  return useQuery({
    queryKey: workspaceId ? mobileQueryKeys.holdings(workspaceId) : ['ws', 'none', 'holdings'],
    enabled: Boolean(workspaceId),
    queryFn: () => (workspaceId ? mobileRepository.listHoldings(workspaceId) : []),
  });
}

export function useGoalsQuery(workspaceId: string | null) {
  return useQuery({
    queryKey: workspaceId ? mobileQueryKeys.goals(workspaceId) : ['ws', 'none', 'goals'],
    enabled: Boolean(workspaceId),
    queryFn: () => (workspaceId ? mobileRepository.listGoals(workspaceId) : []),
  });
}

export function useBillsQuery(workspaceId: string | null) {
  return useQuery({
    queryKey: workspaceId ? mobileQueryKeys.bills(workspaceId) : ['ws', 'none', 'bills'],
    enabled: Boolean(workspaceId),
    queryFn: () => (workspaceId ? mobileRepository.listBills(workspaceId) : []),
  });
}

export function useDebtsQuery(workspaceId: string | null) {
  return useQuery({
    queryKey: workspaceId ? mobileQueryKeys.debts(workspaceId) : ['ws', 'none', 'debts'],
    enabled: Boolean(workspaceId),
    queryFn: () => (workspaceId ? mobileRepository.listDebts(workspaceId) : []),
  });
}

export function usePocketsQuery(workspaceId: string | null) {
  return useQuery({
    queryKey: workspaceId ? mobileQueryKeys.pockets(workspaceId) : ['ws', 'none', 'pockets'],
    enabled: Boolean(workspaceId),
    queryFn: () => (workspaceId ? mobileRepository.listAllocationPockets(workspaceId) : []),
  });
}

export function useMarketRatesQuery() {
  return useQuery({
    queryKey: mobileQueryKeys.marketRates,
    queryFn: () => mobileRepository.listMarketRates(),
  });
}

export function useMergeTransferMutation(workspaceId: string | null) {
  const invalidate = useInvalidateWorkspace();
  return useMutation({
    mutationFn: async (params: {
      outflowTxId: string;
      inflowTxId: string;
      sourceWalletId: string;
      targetWalletId: string;
      transferAmountMinor: number;
      impliedFeeMinor: number;
    }) => {
      if (!workspaceId) return;
      mobileRepository.mergeTransferPairWithOutbox({
        workspaceId,
        ...params,
      });
    },
    onSuccess: async () => {
      if (workspaceId) {
        await invalidate(workspaceId);
      }
    },
  });
}
