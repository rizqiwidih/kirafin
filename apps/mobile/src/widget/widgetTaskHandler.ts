import '../polyfills/crypto';
import { registerWidgetTaskHandler, requestWidgetUpdate } from 'react-native-android-widget';
import {
  readWidgetSnapshot,
  type WidgetSnapshot,
  writeWidgetSnapshot,
} from '../services/widgetData';
import { KirafinSafeToSpendWidget } from './KirafinSafeToSpendWidget';

export async function pushWidgetSnapshotUpdate(snapshot: WidgetSnapshot): Promise<void> {
  await writeWidgetSnapshot(snapshot);
  try {
    await requestWidgetUpdate({
      widgetName: 'KirafinSafeToSpendWidget',
      renderWidget: () => KirafinSafeToSpendWidget({ snapshot }),
    });
  } catch {
    // Native widget receiver is only registered inside Android builds.
  }
}

export function registerKirafinWidgetHandler(): void {
  try {
    registerWidgetTaskHandler(async ({ widgetAction, clickAction, renderWidget }) => {
      let snapshot = await readWidgetSnapshot();
      if (widgetAction === 'WIDGET_CLICK' && clickAction === 'TOGGLE_VISIBILITY') {
        snapshot = {
          ...snapshot,
          isVisible: !snapshot.isVisible,
          updatedAt: new Date().toISOString(),
        };
        await writeWidgetSnapshot(snapshot);
      }
      renderWidget(KirafinSafeToSpendWidget({ snapshot }));
    });
  } catch {
    // Ignore registration in unsupported runtime environments (web / vitest).
  }
}
