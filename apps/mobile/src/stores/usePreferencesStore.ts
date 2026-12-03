import type { Locale, LocaleMode, ThemeMode, TonePersona } from '@kirafin/core';
import { create } from 'zustand';

interface PreferencesState {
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

export const usePreferencesStore = create<PreferencesState>((set) => ({
  themeMode: 'system',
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
  setThemeMode: (themeMode) => set({ themeMode }),
  setLocaleMode: (localeMode, resolvedLocale) => set({ localeMode, resolvedLocale }),
  setTonePersona: (tonePersona) => set({ tonePersona }),
  setGamificationEnabled: (gamificationEnabled) => set({ gamificationEnabled }),
  setFxTickerEnabled: (fxTickerEnabled) => set({ fxTickerEnabled }),
  setAutoNotifEnabled: (autoNotifEnabled) => set({ autoNotifEnabled }),
  setAutoNotifMode: (autoNotifMode) => set({ autoNotifMode }),
  setReminderPromptDismissed: (reminderPromptDismissed) => set({ reminderPromptDismissed }),
  setReminderSettings: (patch) => set((state) => ({ ...state, ...patch })),
}));
