import type { Locale, LocaleMode, ThemeMode, TonePersona } from '@kirafin/core';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';

const memoryFallbackStore = new Map<string, string>();

const safeAsyncStorage: StateStorage = {
  getItem: async (name) => {
    try {
      return await AsyncStorage.getItem(name);
    } catch {
      return memoryFallbackStore.get(name) ?? null;
    }
  },
  setItem: async (name, value) => {
    memoryFallbackStore.set(name, value);
    try {
      await AsyncStorage.setItem(name, value);
    } catch {
      // Node test environment fallback already updated above.
    }
  },
  removeItem: async (name) => {
    memoryFallbackStore.delete(name);
    try {
      await AsyncStorage.removeItem(name);
    } catch {
      // Node test environment fallback already updated above.
    }
  },
};

interface PreferencesState {
  isHydrated: boolean;
  hasCompletedOnboarding: boolean;
  nickname: string;
  themeMode: ThemeMode;
  localeMode: LocaleMode;
  resolvedLocale: Locale;
  tonePersona: TonePersona;
  gamificationEnabled: boolean;
  fxTickerEnabled: boolean;
  autoNotifEnabled: boolean;
  autoNotifMode: 'auto_save' | 'draft_queue';
  reminderPromptDismissed: boolean;
  remindRecurringBillsH1: boolean;
  remindBudget80Pct: boolean;
  remindCreditDueH3: boolean;
  showAmountInReminderNotif: boolean;
  setHydrated: (hydrated: boolean) => void;
  setHasCompletedOnboarding: (completed: boolean) => void;
  setNickname: (nickname: string) => void;
  setThemeMode: (mode: ThemeMode) => void;
  setLocaleMode: (mode: LocaleMode, resolved: Locale) => void;
  setTonePersona: (tone: TonePersona) => void;
  setGamificationEnabled: (enabled: boolean) => void;
  setFxTickerEnabled: (enabled: boolean) => void;
  setAutoNotifEnabled: (enabled: boolean) => void;
  setAutoNotifMode: (mode: 'auto_save' | 'draft_queue') => void;
  setReminderPromptDismissed: (dismissed: boolean) => void;
  setReminderSettings: (
    patch: Partial<{
      remindRecurringBillsH1: boolean;
      remindBudget80Pct: boolean;
      remindCreditDueH3: boolean;
      showAmountInReminderNotif: boolean;
    }>,
  ) => void;
}

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set) => ({
      isHydrated: false,
      hasCompletedOnboarding: false,
      nickname: '',
      themeMode: 'dark',
      localeMode: 'system',
      resolvedLocale: 'id',
      tonePersona: 'casual_friendly',
      gamificationEnabled: true,
      fxTickerEnabled: true,
      autoNotifEnabled: false,
      autoNotifMode: 'draft_queue',
      reminderPromptDismissed: false,
      remindRecurringBillsH1: true,
      remindBudget80Pct: true,
      remindCreditDueH3: true,
      showAmountInReminderNotif: false,
      setHydrated: (isHydrated) => set({ isHydrated }),
      setHasCompletedOnboarding: (hasCompletedOnboarding) => set({ hasCompletedOnboarding }),
      setNickname: (nickname) => set({ nickname }),
      setThemeMode: (themeMode) => set({ themeMode }),
      setLocaleMode: (localeMode, resolvedLocale) => set({ localeMode, resolvedLocale }),
      setTonePersona: (tonePersona) => set({ tonePersona }),
      setGamificationEnabled: (gamificationEnabled) => set({ gamificationEnabled }),
      setFxTickerEnabled: (fxTickerEnabled) => set({ fxTickerEnabled }),
      setAutoNotifEnabled: (autoNotifEnabled) => set({ autoNotifEnabled }),
      setAutoNotifMode: (autoNotifMode) => set({ autoNotifMode }),
      setReminderPromptDismissed: (reminderPromptDismissed) => set({ reminderPromptDismissed }),
      setReminderSettings: (patch) => set((state) => ({ ...state, ...patch })),
    }),
    {
      name: 'kirafin-preferences-v1',
      storage: createJSONStorage(() => safeAsyncStorage),
      partialize: (state) => ({
        hasCompletedOnboarding: state.hasCompletedOnboarding,
        nickname: state.nickname,
        themeMode: state.themeMode,
        localeMode: state.localeMode,
        resolvedLocale: state.resolvedLocale,
        tonePersona: state.tonePersona,
        gamificationEnabled: state.gamificationEnabled,
        fxTickerEnabled: state.fxTickerEnabled,
        autoNotifEnabled: state.autoNotifEnabled,
        autoNotifMode: state.autoNotifMode,
        reminderPromptDismissed: state.reminderPromptDismissed,
        remindRecurringBillsH1: state.remindRecurringBillsH1,
        remindBudget80Pct: state.remindBudget80Pct,
        remindCreditDueH3: state.remindCreditDueH3,
        showAmountInReminderNotif: state.showAmountInReminderNotif,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHydrated(true);
      },
    },
  ),
);

export function getNicknameInitials(
  nickname: string | null | undefined,
  fallbackName?: string,
): string {
  const source = (nickname ?? '').trim() || (fallbackName ?? '').trim();
  if (!source) return 'KF';
  const words = source.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0]?.[0] ?? ''}${words[1]?.[0] ?? ''}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}
