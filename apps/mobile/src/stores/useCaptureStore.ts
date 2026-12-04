import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { NotificationCaptureMode } from '../../modules/kirafin-notif-listener/src';
import { safeMobileAsyncStorage } from './storage';

export interface AutoSavedUndoBanner {
  readonly transactionId: string;
  readonly summary: string;
}

interface CaptureState {
  readonly notificationListenerEnabled: boolean;
  readonly notificationCaptureMode: NotificationCaptureMode;
  readonly lastAutoSaved: AutoSavedUndoBanner | null;
  readonly setListenerEnabled: (enabled: boolean) => void;
  readonly setCaptureMode: (mode: NotificationCaptureMode) => void;
  readonly setLastAutoSaved: (banner: AutoSavedUndoBanner | null) => void;
  readonly resetCaptureState: () => void;
}

export const useCaptureStore = create<CaptureState>()(
  persist(
    (set) => ({
      notificationListenerEnabled: false,
      notificationCaptureMode: 'draft_queue',
      lastAutoSaved: null,
      setListenerEnabled: (notificationListenerEnabled) => set({ notificationListenerEnabled }),
      setCaptureMode: (notificationCaptureMode) => set({ notificationCaptureMode }),
      setLastAutoSaved: (lastAutoSaved) => set({ lastAutoSaved }),
      resetCaptureState: () =>
        set({
          notificationListenerEnabled: false,
          notificationCaptureMode: 'draft_queue',
          lastAutoSaved: null,
        }),
    }),
    {
      name: 'kirafin-capture-v1',
      storage: createJSONStorage(() => safeMobileAsyncStorage),
      partialize: (state) => ({
        notificationListenerEnabled: state.notificationListenerEnabled,
        notificationCaptureMode: state.notificationCaptureMode,
      }),
    },
  ),
);
