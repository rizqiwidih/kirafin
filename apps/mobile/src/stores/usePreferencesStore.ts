import type { Locale, LocaleMode, ThemeMode, TonePersona } from '@kirafin/core';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { safeMobileAsyncStorage } from './storage';

export function detectDeviceLocale(): Locale {
  try {
    const tag = Intl.DateTimeFormat().resolvedOptions().locale.toLowerCase();
    // Android Java Locale uses legacy "in" or "in_ID" alongside BCP-47 "id".
    return tag.startsWith('id') || tag.startsWith('in') ? 'id' : 'en';
  } catch {
    return 'en';
  }
}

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
  remindDebts: boolean;
  remindInvestments: boolean;
  remindWeeklySummary: boolean;
  showAmountInReminderNotif: boolean;
  setHydrated: (hydrated: boolean) => void;
  setHasCompletedOnboarding: (completed: boolean) => void;
  setNickname: (nickname: string) => void;
  setThemeMode: (mode: ThemeMode) => void;
  setLocaleMode: (mode: LocaleMode, resolved: Locale) => void;
  syncSystemLocaleIfNeeded: () => void;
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
      remindDebts: boolean;
      remindInvestments: boolean;
      remindWeeklySummary: boolean;
      showAmountInReminderNotif: boolean;
    }>,
  ) => void;
}

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set, get) => ({
      isHydrated: false,
      hasCompletedOnboarding: false,
      nickname: '',
      themeMode: 'dark',
      localeMode: 'system',
      resolvedLocale: detectDeviceLocale(),
      tonePersona: 'casual_friendly',
      gamificationEnabled: true,
      fxTickerEnabled: true,
      autoNotifEnabled: false,
      autoNotifMode: 'draft_queue',
      reminderPromptDismissed: false,
      remindRecurringBillsH1: true,
      remindBudget80Pct: true,
      remindCreditDueH3: true,
      remindDebts: true,
      remindInvestments: true,
      remindWeeklySummary: true,
      showAmountInReminderNotif: false,
      setHydrated: (isHydrated) => set({ isHydrated }),
      setHasCompletedOnboarding: (hasCompletedOnboarding) => set({ hasCompletedOnboarding }),
      setNickname: (nickname) => set({ nickname }),
      setThemeMode: (themeMode) => set({ themeMode }),
      setLocaleMode: (localeMode, resolvedLocale) => set({ localeMode, resolvedLocale }),
      syncSystemLocaleIfNeeded: () => {
        if (get().localeMode === 'system') {
          const next = detectDeviceLocale();
          if (get().resolvedLocale !== next) {
            set({ resolvedLocale: next });
          }
        }
      },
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
      storage: createJSONStorage(() => safeMobileAsyncStorage),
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
        remindDebts: state.remindDebts,
        remindInvestments: state.remindInvestments,
        remindWeeklySummary: state.remindWeeklySummary,
        showAmountInReminderNotif: state.showAmountInReminderNotif,
      }),
      onRehydrateStorage: () => (state) => {
        state?.syncSystemLocaleIfNeeded();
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
