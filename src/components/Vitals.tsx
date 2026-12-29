import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import type { ExamFinding, Vital } from '@/types/case';
import { AppText } from './ui';

export interface VitalsGridProps {
  vitals: Vital[];
  columns?: 2 | 3;
}

export function VitalsGrid({ vitals, columns = 2 }: VitalsGridProps): React.JSX.Element {
  const { colors } = useTheme();
  const width = columns === 3 ? '31.5%' : '48.4%';

  return (
    <View style={styles.grid}>
      {vitals.map((v) => {
        const abnormal = v.status === 'abnormal';
        const critical = v.status === 'critical';
        const bg = critical ? colors.dangerSoft : abnormal ? colors.warningSoft : colors.surfaceAlt;
        const valueColor = critical ? colors.dangerText : abnormal ? colors.warningText : colors.text;
        const labelColor = critical ? colors.dangerText : abnormal ? colors.warningText : colors.textMuted;
        return (
          <View
            key={v.label}
            style={[styles.tile, { width, backgroundColor: bg }]}
            accessibilityLabel={`${v.label} ${v.value} ${v.unit ?? ''} ${v.status}`}
          >
            <View style={styles.tileHeader}>
              <AppText variant="label" color={labelColor} numberOfLines={1} style={{ flex: 1, fontSize: 10 }}>
                {v.label}
              </AppText>
              {v.status !== 'normal' ? (
                <Ionicons
                  name={critical ? 'alert-circle' : 'warning'}
                  size={12}
                  color={critical ? colors.danger : colors.warning}
                />
              ) : null}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap' }}>
              <AppText
                variant={columns === 3 ? 'subheading' : 'heading'}
                color={valueColor}
                style={{ fontWeight: '800' }}
                numberOfLines={1}
              >
                {v.value}
              </AppText>
              {v.unit ? (
                <AppText variant="caption" color={labelColor} style={{ marginLeft: 4 }} numberOfLines={2}>
                  {v.unit}
                </AppText>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

export function ExamFindingsList({ findings }: { findings: ExamFinding[] }): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      {findings.map((f, idx) => (
        <View key={`${f.system}-${idx}`} style={styles.findingRow}>
          <View
            style={[
              styles.findingDot,
              { backgroundColor: f.abnormal ? colors.warning : colors.success, marginTop: 6 },
            ]}
          />
          <View style={{ flex: 1 }}>
            <AppText variant="smallStrong" color={colors.textSecondary}>
              {f.system}
            </AppText>
            <AppText variant="body" style={f.abnormal ? { fontWeight: '500' } : undefined}>
              {f.finding}
            </AppText>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  tile: {
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    minHeight: 64,
    justifyContent: 'space-between',
  },
  tileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  findingRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  findingDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
});
