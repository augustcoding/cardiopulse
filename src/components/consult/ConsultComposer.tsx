import { Ionicons } from '@expo/vector-icons';
import React, { type RefObject } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View, type TextInputInstance } from 'react-native';

import { AppText } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

export interface ConsultComposerProps {
  value: string;
  onChangeText: (text: string) => void;
  onSend: () => void;
  loading: boolean;
  placeholder: string;
  disclaimer: string;
  bottomPadding?: number;
  inputRef?: RefObject<TextInputInstance | null>;
}

/** Shared multiline clinical question composer for Pulse Consult surfaces. */
export function ConsultComposer({
  value,
  onChangeText,
  onSend,
  loading,
  placeholder,
  disclaimer,
  bottomPadding,
  inputRef,
}: ConsultComposerProps): React.JSX.Element {
  const { colors } = useTheme();
  const canSend = !loading && value.trim().length > 0;

  return (
    <View
      style={[
        styles.composerWrap,
        {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          paddingBottom: bottomPadding !== undefined ? Math.max(bottomPadding, spacing.sm) : spacing.sm,
        },
      ]}
    >
      <View style={[styles.inputBox, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
        <TextInput
          ref={inputRef}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          multiline
          maxLength={800}
          editable={!loading}
          style={[styles.composerInput, { color: colors.text }]}
          onSubmitEditing={() => {
            if (Platform.OS === 'web') onSend();
          }}
        />
        <Pressable
          onPress={onSend}
          disabled={!canSend}
          accessibilityRole="button"
          accessibilityLabel="Send clinical question"
          style={({ pressed }) => [
            styles.sendBtn,
            {
              backgroundColor: canSend ? colors.primary : colors.surfaceAlt,
              opacity: pressed ? 0.8 : 1,
            },
          ]}
        >
          <Ionicons
            name="arrow-up"
            size={19}
            color={canSend ? colors.onPrimary : colors.textMuted}
          />
        </Pressable>
      </View>
      <AppText variant="caption" color={colors.textMuted} align="center" style={{ marginTop: 4, fontSize: 10 }}>
        {disclaimer}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  composerWrap: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderRadius: radius.xl,
    borderWidth: 1,
    paddingLeft: spacing.md,
    paddingRight: 6,
    paddingVertical: 6,
    gap: spacing.sm,
  },
  composerInput: {
    flex: 1,
    fontSize: 15,
    maxHeight: 110,
    paddingVertical: 6,
  },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
