import { create } from 'zustand';

interface PrivacyState {
  isBalanceVisible: boolean;
  toggleBalanceVisibility: () => void;
  hideBalance: () => void;
}

// Hero balance visibility must initialize hidden (••••••) on every cold start and re-lock (ADR-09).
// Only the dashboard hero consumes this flag; list and ledger amounts are always shown.
export const usePrivacyStore = create<PrivacyState>((set) => ({
  isBalanceVisible: false,
  toggleBalanceVisibility: () => set((state) => ({ isBalanceVisible: !state.isBalanceVisible })),
  hideBalance: () => set({ isBalanceVisible: false }),
}));
