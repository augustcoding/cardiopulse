import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { ExamFindingsList, VitalsGrid } from '@/components/Vitals';
import { AppText, Pill, Sheet } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import type { PatientBrief } from '@/types/case';

export interface PatientChartSheetProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  brief: PatientBrief;
}

function ChartSection({
  icon,
  title,
  children,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  children: React.ReactNode;
}): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={{ marginTop: spacing.xl }}>
      <View style={styles.sectionTitle}>
        <Ionicons name={icon} size={16} color={colors.primary} />
        <AppText variant="label" color={colors.textSecondary} style={{ marginLeft: 6 }}>
          {title}
        </AppText>
      </View>
      {children}
    </View>
  );
}

function BulletList({ items, emptyLabel }: { items: string[]; emptyLabel: string }): React.JSX.Element {
  const { colors } = useTheme();
  if (items.length === 0) {
    return (
      <AppText variant="small" color={colors.textMuted}>
        {emptyLabel}
      </AppText>
    );
  }
  return (
    <View style={{ gap: 6 }}>
      {items.map((item, i) => (
        <View key={`${item}-${i}`} style={{ flexDirection: 'row' }}>
          <AppText variant="body" color={colors.textMuted} style={{ marginRight: 8 }}>
            •
          </AppText>
          <AppText variant="body" style={{ flex: 1 }}>
            {item}
          </AppText>
        </View>
      ))}
    </View>
  );
}

/** Persistent "View Patient Chart" bottom sheet available at every step of the case. */
export function PatientChartSheet({ visible, onClose, title, brief }: PatientChartSheetProps): React.JSX.Element {
  const { colors } = useTheme();
  const notes = brief.chartNotes;

  return (
    <Sheet visible={visible} onClose={onClose} title="Patient Chart" subtitle={title}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs + 2, marginBottom: spacing.md }}>
        <Pill label={`${brief.age}-year-old ${brief.sex.toLowerCase()}`} tone="primary" icon="person-outline" size="md" />
        <Pill label={brief.setting} tone="neutral" icon="business-outline" size="md" />
      </View>

      <View style={[styles.ccBox, { backgroundColor: colors.surfaceAlt }]}>
        <AppText variant="label" color={colors.textSecondary}>
          Chief complaint
        </AppText>
        <AppText variant="bodyStrong" style={{ marginTop: 4 }}>
          {brief.chiefComplaint}
        </AppText>
      </View>

      <ChartSection icon="document-text-outline" title="History of presenting illness">
        <AppText variant="body" color={colors.textSecondary}>
          {brief.hpi}
        </AppText>
      </ChartSection>

      <ChartSection icon="pulse-outline" title="Vital signs">
        <VitalsGrid vitals={brief.vitals} columns={3} />
      </ChartSection>

      <ChartSection icon="body-outline" title="Examination">
        <ExamFindingsList findings={brief.examFindings} />
      </ChartSection>

      <ChartSection icon="alert-circle-outline" title="Allergies">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs + 2 }}>
          {notes.allergies.map((a) => (
            <Pill key={a} label={a} tone={a.toLowerCase().includes('no known') ? 'success' : 'danger'} icon={a.toLowerCase().includes('no known') ? 'checkmark-circle-outline' : 'warning-outline'} />
          ))}
        </View>
      </ChartSection>

      <ChartSection icon="medkit-outline" title="Medications">
        <BulletList items={notes.medications} emptyLabel="No regular medications." />
      </ChartSection>

      <ChartSection icon="time-outline" title="Past history">
        <BulletList items={notes.pastHistory} emptyLabel="No significant past history." />
      </ChartSection>

      {notes.socialHistory.length > 0 ? (
        <ChartSection icon="people-outline" title="Social history">
          <AppText variant="body" color={colors.textSecondary}>
            {notes.socialHistory}
          </AppText>
        </ChartSection>
      ) : null}

      <View style={{ height: spacing.lg }} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sectionTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  ccBox: {
    borderRadius: radius.md,
    padding: spacing.md,
  },
});
