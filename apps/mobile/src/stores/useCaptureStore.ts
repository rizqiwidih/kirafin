import { create } from 'zustand';
import type { NotificationCaptureMode } from '../../modules/kirafin-notif-listener/src';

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

export const useCaptureStore = create<CaptureState>((set) => ({
  notificationListenerEnabled: false,
  notificationCaptureMode: 'draft_queue',
  lastAutoSaved: null,
  setListenerEnabled: (enabled) => set({ notificationListenerEnabled: enabled }),
  setCaptureMode: (mode) => set({ notificationCaptureMode: mode }),
  setLastAutoSaved: (banner) => set({ lastAutoSaved: banner }),
  resetCaptureState: () =>
    set({
      notificationListenerEnabled: false,
      notificationCaptureMode: 'draft_queue',
      lastAutoSaved: null,
    }),
}));
