import React from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Card, Pill } from '@/components/ui';
import { ExamFindingsList, VitalsGrid } from '@/components/Vitals';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import type { ClinicalCase } from '@/types/case';
import { MentorInsight } from './MentorInsight';
import { SectionCard } from './SectionCard';

export function BriefStep({ caseData }: { caseData: ClinicalCase }): React.JSX.Element {
  const { colors } = useTheme();
  const { brief } = caseData;
  const sexLabel = brief.sex === 'Male' ? 'man' : 'woman';

  return (
    <View style={{ gap: spacing.md }}>
      <Card>
        <View style={styles.topRow}>
          <AppText variant="label" color={colors.primary}>
            Case Brief
          </AppText>
          <Pill label={brief.setting} icon="business-outline" tone="neutral" />
        </View>
        <AppText variant="heading" style={{ marginTop: spacing.sm }}>
          {brief.age}-year-old {sexLabel}
        </AppText>
        <View style={[styles.complaintBox, { backgroundColor: colors.surfaceAlt }]}>
          <AppText variant="label" color={colors.textSecondary}>
            Chief complaint
          </AppText>
          <AppText variant="bodyStrong" style={{ marginTop: 4 }}>
            {brief.chiefComplaint}
          </AppText>
        </View>
        <AppText variant="caption" color={colors.textMuted} style={{ marginTop: spacing.sm }}>
          Review the vitals and examination, then tap &ldquo;Begin Workup&rdquo;. You can reopen the full chart at any time.
        </AppText>
      </Card>

      <SectionCard icon="document-text-outline" title="History of Presenting Illness">
        <AppText variant="body" color={colors.textSecondary}>
          {brief.hpi}
        </AppText>
      </SectionCard>

      <SectionCard icon="pulse-outline" title="Vital Signs" subtitle="Abnormal values are highlighted">
        <VitalsGrid vitals={brief.vitals} />
      </SectionCard>

      <SectionCard icon="body-outline" title="Physical Examination">
        <ExamFindingsList findings={brief.examFindings} />
      </SectionCard>

      <MentorInsight text={brief.mentorInsight} />
    </View>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  complaintBox: {
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.md,
  },
});
