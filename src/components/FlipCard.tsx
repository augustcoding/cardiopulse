import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { haptics } from '@/utils/haptics';

export interface FlipCardProps {
  front: string;
  back: string;
  revealed: boolean;
  onToggle: () => void;
  /** Small label above the front text, e.g. "Question" or the case title. */
  frontLabel?: string;
  backLabel?: string;
  /** Minimum card height. */
  height?: number;
  accent?: string;
  accentSoft?: string;
}

/** 3D flip card (rotateY) with front/back faces; controlled via `revealed`. */
export function FlipCard({
  front,
  back,
  revealed,
  onToggle,
  frontLabel = 'Question',
  backLabel = 'Answer',
  height = 210,
  accent,
  accentSoft,
}: FlipCardProps): React.JSX.Element {
  const { colors } = useTheme();
  const [anim] = useState<Animated.Value>(() => new Animated.Value(revealed ? 1 : 0));

  useEffect(() => {
    Animated.timing(anim, {
      toValue: revealed ? 1 : 0,
      duration: 360,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [anim, revealed]);

  const frontRotate = anim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });
  const backRotate = anim.interpolate({ inputRange: [0, 1], outputRange: ['180deg', '360deg'] });
  const faceBase: object = {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.lg,
    backfaceVisibility: 'hidden',
    justifyContent: 'space-between',
  };

  const accentColor = accent ?? colors.primary;
  const accentBg = accentSoft ?? colors.primarySoft;

  return (
    <Pressable
      onPress={() => {
        haptics.tap();
        onToggle();
      }}
      accessibilityRole="button"
      accessibilityLabel={revealed ? `${backLabel}: ${back}. Tap to show question.` : `${frontLabel}: ${front}. Tap to reveal answer.`}
      style={{ height }}
    >
      <Animated.View
        style={[
          faceBase,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            transform: [{ perspective: 1200 }, { rotateY: frontRotate }],
          },
        ]}
        pointerEvents={revealed ? 'none' : 'auto'}
      >
        <View style={[styles.labelPill, { backgroundColor: accentBg }]}>
          <AppText variant="label" color={accentColor} style={{ fontSize: 10 }}>
            {frontLabel}
          </AppText>
        </View>
        <AppText variant="subheading" style={{ flexShrink: 1 }} numberOfLines={7}>
          {front}
        </AppText>
        <View style={styles.footerRow}>
          <AppText variant="caption" color={colors.textMuted}>
            Tap to reveal answer
          </AppText>
          <Ionicons name="refresh" size={15} color={colors.textMuted} />
        </View>
      </Animated.View>

      <Animated.View
        style={[
          faceBase,
          {
            backgroundColor: accentBg,
            borderColor: accentColor,
            transform: [{ perspective: 1200 }, { rotateY: backRotate }],
          },
        ]}
        pointerEvents={revealed ? 'auto' : 'none'}
      >
        <View style={[styles.labelPill, { backgroundColor: colors.surface }]}>
          <AppText variant="label" color={accentColor} style={{ fontSize: 10 }}>
            {backLabel}
          </AppText>
        </View>
        <AppText variant="body" color={colors.text} style={{ flexShrink: 1 }} numberOfLines={9}>
          {back}
        </AppText>
        <View style={styles.footerRow}>
          <AppText variant="caption" color={colors.textSecondary}>
            Tap to flip back
          </AppText>
          <Ionicons name="refresh" size={15} color={colors.textSecondary} />
        </View>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  labelPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
