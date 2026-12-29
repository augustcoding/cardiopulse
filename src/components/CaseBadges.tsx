import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { DIFFICULTY_META, SPECIALTY_META } from '@/data/specialties';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';
import type { Difficulty, Specialty } from '@/types/case';
import { Pill } from './ui';

export function SpecialtyPill({ specialty, style }: { specialty: Specialty; style?: StyleProp<ViewStyle> }): React.JSX.Element {
  const meta = SPECIALTY_META[specialty];
  return <Pill label={specialty} color={meta.color} soft={meta.soft} style={style} />;
}

export function DifficultyPill({ difficulty, style }: { difficulty: Difficulty; style?: StyleProp<ViewStyle> }): React.JSX.Element {
  const meta = DIFFICULTY_META[difficulty];
  return <Pill label={difficulty} icon={meta.icon} color={meta.color} soft={meta.soft} style={style} />;
}

/** Compact row of pills: specialty · difficulty · optional Part 2 badge. */
export function CaseBadgeRow({
  specialty,
  difficulty,
  isFollowUp,
  style,
}: {
  specialty: Specialty;
  difficulty: Difficulty;
  isFollowUp?: boolean;
  style?: StyleProp<ViewStyle>;
}): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={[styles.badgeRow, style]}>
      <SpecialtyPill specialty={specialty} />
      <DifficultyPill difficulty={difficulty} />
      {isFollowUp ? <Pill label="Part 2" icon="arrow-redo-outline" color={colors.accent} soft={colors.accentSoft} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
});
