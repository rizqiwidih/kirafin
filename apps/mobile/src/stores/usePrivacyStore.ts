import { create } from 'zustand';

interface PrivacyState {
  isBalanceVisible: boolean;
  toggleBalanceVisibility: () => void;
  hideBalance: () => void;
}

// Balance visibility must initialize hidden (••••••) on every cold start and re-lock (ADR-09).
export const usePrivacyStore = create<PrivacyState>((set) => ({
  isBalanceVisible: false,
  toggleBalanceVisibility: () => set((state) => ({ isBalanceVisible: !state.isBalanceVisible })),
  hideBalance: () => set({ isBalanceVisible: false }),
}));
