import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { SpecialtyIcon } from '@/components/SpecialtyIcon';
import { AppText, Card, Pill, ProgressBar } from '@/components/ui';
import { DIFFICULTY_META } from '@/data/specialties';
import { MASTERY_THRESHOLD } from '@/engine/scoring';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';
import type { ClinicalCase } from '@/types/case';
import type { CaseRecord } from '@/types/progress';

export interface CaseListCardProps {
  caseData: ClinicalCase;
  record?: CaseRecord;
  onPress: () => void;
  /** Optional trailing label, e.g. "#2" in a module playlist. */
  indexLabel?: string;
}

/** Row card for a case with mastery bar — shared by Mastery, Home recents and modules. */
export function CaseListCard({ caseData, record, onPress, indexLabel }: CaseListCardProps): React.JSX.Element {
  const { colors } = useTheme();
  const attempts = record?.attempts ?? 0;
  const best = record?.bestScore ?? 0;
  const attempted = attempts > 0;
  const mastered = attempted && best >= MASTERY_THRESHOLD;
  const diffMeta = DIFFICULTY_META[caseData.difficulty];

  const barColor = mastered ? colors.success : attempted ? colors.warning : colors.borderStrong;
  const statusLabel = mastered
    ? `Mastered · best ${best}/100`
    : attempted
      ? `Best ${best}/100 · mastery needs ${MASTERY_THRESHOLD}`
      : 'Not attempted yet';

  return (
    <Card onPress={onPress} padded={false} style={{ padding: spacing.md }} accessibilityLabel={`${caseData.title}. ${statusLabel}`}>
      <View style={styles.row}>
        <SpecialtyIcon specialty={caseData.specialty} size={42} />
        <View style={{ flex: 1, marginLeft: spacing.md }}>
          <View style={styles.titleRow}>
            <AppText variant="bodyStrong" numberOfLines={2} style={{ flex: 1 }}>
              {caseData.title}
            </AppText>
            {indexLabel ? (
              <AppText variant="caption" color={colors.textMuted} style={{ marginLeft: 6, fontWeight: '700' }}>
                {indexLabel}
              </AppText>
            ) : null}
          </View>
          <View style={styles.metaRow}>
            <AppText variant="caption" color={colors.textSecondary} numberOfLines={1} style={{ flexShrink: 1 }}>
              {caseData.specialty}
            </AppText>
            <View style={[styles.metaDot, { backgroundColor: colors.textMuted }]} />
            <AppText variant="caption" color={diffMeta.color} style={{ fontWeight: '700' }}>
              {caseData.difficulty}
            </AppText>
            <View style={[styles.metaDot, { backgroundColor: colors.textMuted }]} />
            <AppText variant="caption" color={colors.textSecondary}>
              ~{caseData.estimatedMinutes} min
            </AppText>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.xs + 2 }}>
            <ProgressBar value={attempted ? best / 100 : 0} color={barColor} height={6} style={{ flex: 1 }} />
            <AppText variant="caption" color={mastered ? colors.success : colors.textSecondary} style={{ marginLeft: spacing.sm, fontWeight: '700' }}>
              {attempted ? `${best}` : '—'}
            </AppText>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6, alignItems: 'center' }}>
            <AppText variant="caption" color={mastered ? colors.success : colors.textSecondary} style={{ flexShrink: 1 }}>
              {statusLabel}
            </AppText>
            {caseData.followUp ? <Pill label="+ Follow-Up" tone="accent" icon="arrow-redo-outline" /> : null}
            {caseData.isFollowUp ? <Pill label="Part 2" tone="accent" /> : null}
            {caseData.createdBy === 'custom' ? <Pill label="Custom" tone="info" /> : null}
          </View>
        </View>
        <Ionicons
          name={mastered ? 'checkmark-circle' : 'chevron-forward'}
          size={20}
          color={mastered ? colors.success : colors.textMuted}
          style={{ marginLeft: spacing.xs }}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 3,
  },
  metaDot: {
    width: 3,
    height: 3,
    borderRadius: 2,
    marginHorizontal: 2,
  },
});
