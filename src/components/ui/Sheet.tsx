import React, { type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { AppText } from './AppText';
import { IconButton } from './Button';

export interface SheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: ReactNode;
  /** Optional sticky footer rendered below the scroll area. */
  footer?: ReactNode;
  /** Fraction of screen height the sheet may occupy (0..1). */
  maxHeightRatio?: number;
  scroll?: boolean;
}

/**
 * Bottom-sheet modal used for the Patient Chart drawer, module builder, rename
 * dialog and other secondary surfaces. Handles Android back via onRequestClose.
 */
export function Sheet({
  visible,
  onClose,
  title,
  subtitle,
  children,
  footer,
  maxHeightRatio = 0.86,
  scroll = true,
}: SheetProps): React.JSX.Element {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const maxHeight = `${Math.round(maxHeightRatio * 100)}%` as const;

  const body = scroll ? (
    <ScrollView
      style={{ flexShrink: 1 }}
      contentContainerStyle={{ paddingBottom: spacing.lg }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      nestedScrollEnabled
    >
      {children}
    </ScrollView>
  ) : (
    <View style={{ flexShrink: 1 }}>{children}</View>
  );

  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose} hardwareAccelerated>
      <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]} onPress={onClose} accessibilityLabel="Close" />
        <View style={{ height: spacing.xxl }} pointerEvents="none" />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              maxHeight,
              paddingBottom: Math.max(insets.bottom, spacing.lg),
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.borderStrong }]} />
          {title ? (
            <View style={styles.header}>
              <View style={{ flex: 1, paddingRight: spacing.md }}>
                <AppText variant="heading" numberOfLines={1}>
                  {title}
                </AppText>
                {subtitle ? (
                  <AppText variant="small" color={colors.textSecondary} numberOfLines={2} style={{ marginTop: 2 }}>
                    {subtitle}
                  </AppText>
                ) : null}
              </View>
              <IconButton name="close" onPress={onClose} accessibilityLabel="Close sheet" size={36} iconSize={20} />
            </View>
          ) : null}
          <View style={{ flexShrink: 1, paddingHorizontal: spacing.xl }}>{body}</View>
          {footer ? <View style={{ paddingHorizontal: spacing.xl, paddingTop: spacing.md }}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: radius.xl + 4,
    borderTopRightRadius: radius.xl + 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing.sm,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    marginBottom: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: spacing.xs,
    paddingBottom: spacing.md,
  },
});
