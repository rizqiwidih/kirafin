import { getThemeTokens } from '@kirafin/ui';
import { type ColorProp, FlexWidget, TextWidget } from 'react-native-android-widget';
import { formatWidgetSafeToSpend, type WidgetSnapshot } from '../services/widgetData';

interface KirafinSafeToSpendWidgetProps {
  readonly snapshot: WidgetSnapshot;
}

const darkTokens = getThemeTokens('dark');

function toWidgetColor(token: string): ColorProp {
  return (token.startsWith('#') ? token : `#${token}`) as `#${string}`;
}

export function KirafinSafeToSpendWidget({ snapshot }: KirafinSafeToSpendWidgetProps) {
  const displayValue = formatWidgetSafeToSpend(snapshot);
  const daysLabel = `${snapshot.daysRemaining}d left`;

  return (
    <FlexWidget
      accessibilityLabel="Kirafin Safe to Spend widget"
      clickAction="OPEN_APP"
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: toWidgetColor(darkTokens.surface),
        borderRadius: 16,
        padding: 14,
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      <FlexWidget
        style={{
          width: 'match_parent',
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <TextWidget
          text={snapshot.workspaceName}
          truncate="END"
          maxLines={1}
          style={{
            fontSize: 13,
            fontWeight: '700',
            color: toWidgetColor(darkTokens.textSecondary),
          }}
        />
        <TextWidget
          text={snapshot.isVisible ? 'Hide' : 'Show'}
          clickAction="TOGGLE_VISIBILITY"
          accessibilityLabel={
            snapshot.isVisible ? 'Hide balance on widget' : 'Show balance on widget'
          }
          style={{
            fontSize: 12,
            fontWeight: '700',
            color: toWidgetColor(darkTokens.accent),
            backgroundColor: toWidgetColor(darkTokens.surfaceElevated),
            paddingHorizontal: 10,
            paddingVertical: 6,
            borderRadius: 8,
          }}
        />
      </FlexWidget>

      <FlexWidget
        style={{
          width: 'match_parent',
          flexDirection: 'column',
          flexGap: 2,
        }}
      >
        <TextWidget
          text={displayValue}
          style={{
            fontSize: 24,
            fontWeight: '700',
            color: toWidgetColor(darkTokens.textPrimary),
          }}
        />
        <TextWidget
          text={`Daily Safe-to-Spend | ${daysLabel}`}
          style={{
            fontSize: 12,
            color: toWidgetColor(darkTokens.textMuted),
          }}
        />
      </FlexWidget>

      <FlexWidget
        style={{
          width: 'match_parent',
          flexDirection: 'row',
          flexGap: 8,
        }}
      >
        <FlexWidget
          clickAction="OPEN_URI"
          clickActionData={{ uri: 'kirafin://quick-add/keypad' }}
          accessibilityLabel="Quick Add Transaction"
          style={{
            flex: 1,
            backgroundColor: toWidgetColor(darkTokens.accent),
            borderRadius: 8,
            paddingVertical: 8,
            alignItems: 'center',
          }}
        >
          <TextWidget
            text="Add"
            style={{
              fontSize: 12,
              fontWeight: '700',
              color: toWidgetColor(darkTokens.onAccent),
            }}
          />
        </FlexWidget>
        <FlexWidget
          clickAction="OPEN_URI"
          clickActionData={{ uri: 'kirafin://quick-add/voice' }}
          accessibilityLabel="Quick Voice Input"
          style={{
            flex: 1,
            backgroundColor: toWidgetColor(darkTokens.surfaceElevated),
            borderRadius: 8,
            paddingVertical: 8,
            alignItems: 'center',
          }}
        >
          <TextWidget
            text="Voice"
            style={{
              fontSize: 12,
              fontWeight: '600',
              color: toWidgetColor(darkTokens.textPrimary),
            }}
          />
        </FlexWidget>
        <FlexWidget
          clickAction="OPEN_URI"
          clickActionData={{ uri: 'kirafin://quick-add/scan' }}
          accessibilityLabel="Quick Scan Receipt"
          style={{
            flex: 1,
            backgroundColor: toWidgetColor(darkTokens.surfaceElevated),
            borderRadius: 8,
            paddingVertical: 8,
            alignItems: 'center',
          }}
        >
          <TextWidget
            text="Scan"
            style={{
              fontSize: 12,
              fontWeight: '600',
              color: toWidgetColor(darkTokens.textPrimary),
            }}
          />
        </FlexWidget>
      </FlexWidget>
    </FlexWidget>
  );
}
