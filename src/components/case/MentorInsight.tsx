import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { haptics } from '@/utils/haptics';
import { AppText, IconBadge } from '../ui';

export interface MentorInsightProps {
  text: string;
}

/** Collapsible in-case nudge from a senior clinician. Hidden until tapped. */
export function MentorInsight({ text }: MentorInsightProps): React.JSX.Element {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: open ? colors.accent : colors.border }]}>
      <Pressable
        onPress={() => {
          haptics.select();
          setOpen((v) => !v);
        }}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={open ? 'Hide mentor insight' : 'Reveal mentor insight'}
        style={({ pressed }) => [styles.header, pressed ? { opacity: 0.8 } : null]}
      >
        <IconBadge name="bulb-outline" color={colors.accent} soft={colors.accentSoft} size={38} iconSize={19} />
        <View style={{ flex: 1, marginLeft: spacing.md }}>
          <AppText variant="bodyStrong">Mentor Insight</AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            {open ? 'A nudge from your senior clinician' : 'Stuck? Tap to reveal a clinical hint'}
          </AppText>
        </View>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={colors.textMuted} />
      </Pressable>
      {open ? (
        <View style={[styles.body, { backgroundColor: colors.accentSoft }]}>
          <AppText variant="body" color={colors.accentText} style={{ lineHeight: 22 }}>
            {text}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
  },
  body: {
    marginHorizontal: spacing.md,
    marginBottom: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
  },
});
