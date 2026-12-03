import {
  BottomSheetBackdrop,
  type BottomSheetBackdropProps,
  BottomSheetModal,
  BottomSheetScrollView,
  BottomSheetView,
} from '@gorhom/bottom-sheet';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { X } from 'lucide-react-native';
import { type ReactNode, useCallback, useEffect, useMemo, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../hooks/useAppTheme';

export interface WhiteBottomSheetProps {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly title?: string;
  readonly subtitle?: string;
  readonly snapPoints?: ReadonlyArray<string | number>;
  readonly scrollable?: boolean;
  readonly children: ReactNode;
}

export function WhiteBottomSheet({
  visible,
  onClose,
  title,
  subtitle,
  snapPoints,
  scrollable = true,
  children,
}: WhiteBottomSheetProps) {
  const { tokens } = useAppTheme();
  const insets = useSafeAreaInsets();
  const modalRef = useRef<BottomSheetModal>(null);

  const resolvedSnapPoints = useMemo(
    () => (snapPoints ? [...snapPoints] : ['65%', '90%']),
    [snapPoints],
  );

  useEffect(() => {
    if (visible) {
      modalRef.current?.present();
    } else {
      modalRef.current?.dismiss();
    }
  }, [visible]);

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        opacity={0.72}
        pressBehavior="close"
      />
    ),
    [],
  );

  const headerNode =
    title || subtitle ? (
      <View style={styles.header}>
        <View style={styles.headerTextCol}>
          {title ? (
            <Text style={[styles.title, { color: tokens.sheetTextPrimary }]}>{title}</Text>
          ) : null}
          {subtitle ? (
            <Text style={[styles.subtitle, { color: tokens.sheetTextSecondary }]}>{subtitle}</Text>
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Tutup"
          onPress={onClose}
          style={({ pressed }) => [
            styles.closeButton,
            {
              backgroundColor: tokens.sheetSurface,
              borderRadius: radii.full,
              opacity: pressed ? 0.75 : 1,
            },
          ]}
        >
          <X size={18} color={tokens.sheetTextPrimary} strokeWidth={2} />
        </Pressable>
      </View>
    ) : null;

  return (
    <BottomSheetModal
      ref={modalRef}
      snapPoints={resolvedSnapPoints}
      onDismiss={onClose}
      enablePanDownToClose
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
      android_keyboardInputMode="adjustResize"
      backdropComponent={renderBackdrop}
      backgroundStyle={[
        styles.sheetBackground,
        {
          backgroundColor: tokens.sheetBg,
          borderTopLeftRadius: radii.sheet,
          borderTopRightRadius: radii.sheet,
        },
      ]}
      handleIndicatorStyle={[styles.handleIndicator, { backgroundColor: tokens.sheetHandle }]}
    >
      {scrollable ? (
        <BottomSheetScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 24) + 16 },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          {headerNode}
          {children}
        </BottomSheetScrollView>
      ) : (
        <BottomSheetView
          style={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom, 24) + 16 }]}
        >
          {headerNode}
          {children}
        </BottomSheetView>
      )}
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  sheetBackground: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  handleIndicator: {
    width: 40,
    height: 4,
    borderRadius: 9999,
  },
  scrollContent: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    gap: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingBottom: spacing.xs,
  },
  headerTextCol: {
    flex: 1,
    gap: 4,
  },
  title: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 20,
    fontWeight: '700',
  },
  subtitle: {
    fontFamily: 'PlusJakartaSans_400Regular',
    fontSize: 13,
    lineHeight: 19,
  },
  closeButton: {
    width: TOUCH_TARGET_MIN_PX,
    height: TOUCH_TARGET_MIN_PX,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
