import { Ionicons } from '@expo/vector-icons';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Card, IconBadge, Pill } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import type { ClinicalCase } from '@/types/case';
import { haptics } from '@/utils/haptics';
import { shuffleWithSeed } from '@/utils/random';

export interface ManagementStepProps {
  caseData: ClinicalCase;
  selectedIds: string[];
  onToggle: (id: string) => void;
  onOpenChart: () => void;
}

export function ManagementStep({ caseData, selectedIds, onToggle, onOpenChart }: ManagementStepProps): React.JSX.Element {
  const { colors } = useTheme();
  const options = useMemo(
    () => shuffleWithSeed(caseData.management, `${caseData.id}:management`),
    [caseData.management, caseData.id],
  );
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  return (
    <View style={{ gap: spacing.md }}>
      <Card tone="alt">
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <IconBadge name="medkit-outline" size={36} iconSize={18} />
          <View style={{ flex: 1, marginLeft: spacing.md }}>
            <AppText variant="bodyStrong">Select all appropriate next steps</AppText>
            <AppText variant="small" color={colors.textSecondary} style={{ marginTop: 2 }}>
              Immediate stabilisation, first-line treatment and disposition. Contraindicated or wasteful actions will cost you — choose carefully.
            </AppText>
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.md }}>
          <Pill label={`${selectedIds.length} selected`} tone="primary" icon="checkmark-circle-outline" />
          <Pressable
            onPress={() => {
              haptics.tap();
              onOpenChart();
            }}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Open patient chart"
            style={{ flexDirection: 'row', alignItems: 'center' }}
          >
            <Ionicons name="clipboard-outline" size={15} color={colors.primary} />
            <AppText variant="smallStrong" color={colors.primary} style={{ marginLeft: 4 }}>
              Re-check patient chart
            </AppText>
          </Pressable>
        </View>
      </Card>

      <View style={{ gap: spacing.sm }}>
        {options.map((m) => {
          const selected = selectedSet.has(m.id);
          return (
            <Pressable
              key={m.id}
              onPress={() => {
                haptics.press();
                onToggle(m.id);
              }}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={m.label}
              style={({ pressed }) => [
                styles.option,
                {
                  backgroundColor: selected ? colors.primarySoft : colors.surface,
                  borderColor: selected ? colors.primary : colors.border,
                  borderWidth: selected ? 1.5 : StyleSheet.hairlineWidth,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <Ionicons
                name={selected ? 'checkbox' : 'square-outline'}
                size={22}
                color={selected ? colors.primary : colors.textMuted}
                style={{ marginTop: 1 }}
              />
              <View style={{ flex: 1, marginLeft: spacing.md }}>
                <AppText variant="bodyStrong" color={selected ? colors.primarySoftText : colors.text}>
                  {m.label}
                </AppText>
                {m.detail ? (
                  <AppText variant="small" color={selected ? colors.primarySoftText : colors.textSecondary} style={{ marginTop: 2, opacity: selected ? 0.9 : 1 }}>
                    {m.detail}
                  </AppText>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  option: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderRadius: radius.md,
    padding: spacing.md,
  },
});
