import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText, Button, Chip, Pill, Sheet, TextField } from '@/components/ui';
import { SPECIALTIES } from '@/types/case';
import type { ClinicalCase } from '@/types/case';
import type { CaseRecord, CustomModule } from '@/types/progress';
import { MASTERY_THRESHOLD } from '@/engine/scoring';
import { useAppStore } from '@/store/useAppStore';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { haptics } from '@/utils/haptics';

export interface ModuleBuilderProps {
  visible: boolean;
  onClose: () => void;
  /** Pass a module to edit it; null creates a new one. */
  editing: CustomModule | null;
  allCases: ClinicalCase[];
  caseResults: Record<string, CaseRecord>;
}

const NAME_MAX = 48;

/** Bottom sheet for creating or editing a custom study module. */
export function ModuleBuilder({ visible, onClose, editing, allCases, caseResults }: ModuleBuilderProps): React.JSX.Element {
  const { colors } = useTheme();
  const createModule = useAppStore((s) => s.createModule);
  const updateModule = useAppStore((s) => s.updateModule);

  // Parents mount this component fresh each time the sheet opens, so initial state
  // is derived once from `editing` (no reset effect needed).
  const validIds = useMemo(() => new Set(allCases.map((c) => c.id)), [allCases]);
  const [name, setName] = useState(editing ? editing.name : '');
  const [selected, setSelected] = useState<string[]>(() => (editing ? editing.caseIds.filter((id) => validIds.has(id)) : []));
  const [touched, setTouched] = useState(false);

  const roots = useMemo(() => allCases.filter((c) => c.isFollowUp !== true), [allCases]);
  const followUps = useMemo(() => allCases.filter((c) => c.isFollowUp === true), [allCases]);
  const orderedCases = useMemo(() => [...roots, ...followUps], [followUps, roots]);
  const selectedSet = useMemo(() => new Set(selected), [selected]);

  const missedIds = useMemo(
    () => roots.filter((c) => (caseResults[c.id]?.attempts ?? 0) > 0 && (caseResults[c.id]?.bestScore ?? 0) < MASTERY_THRESHOLD).map((c) => c.id),
    [caseResults, roots],
  );
  const unattemptedIds = useMemo(() => roots.filter((c) => (caseResults[c.id]?.attempts ?? 0) === 0).map((c) => c.id), [caseResults, roots]);

  const toggle = (id: string): void => {
    haptics.select();
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const setGroup = (ids: string[]): void => {
    if (ids.length === 0) return;
    haptics.select();
    setSelected((prev) => {
      const allSelected = ids.every((id) => prev.includes(id));
      if (allSelected) return prev.filter((id) => !ids.includes(id));
      return Array.from(new Set([...prev, ...ids]));
    });
  };

  const groupSelected = (ids: string[]): boolean => ids.length > 0 && ids.every((id) => selectedSet.has(id));

  const trimmedName = name.trim();
  const nameError = touched && trimmedName.length === 0 ? 'Give your module a name.' : null;
  const selectionError = touched && selected.length === 0 ? 'Select at least one case.' : null;

  const save = (): void => {
    setTouched(true);
    if (trimmedName.length === 0 || selected.length === 0) {
      haptics.warning();
      return;
    }
    // Keep caseIds in case-bank order so the playlist reads consistently.
    const validSelected = new Set(selected);
    const orderedIds = orderedCases.filter((c) => validSelected.has(c.id)).map((c) => c.id);
    if (editing) updateModule(editing.id, { name: trimmedName, caseIds: orderedIds });
    else createModule(trimmedName, orderedIds);
    haptics.success();
    onClose();
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={editing ? 'Edit Study Module' : 'Create Study Module'}
      subtitle="Mix missed cases, specialties or tags into a focused playlist"
      maxHeightRatio={0.9}
      footer={
        <>
          {selectionError ? (
            <AppText variant="caption" color={colors.danger} style={{ marginBottom: 6 }}>
              {selectionError}
            </AppText>
          ) : null}
          <Button
            label={editing ? 'Save Changes' : `Create Module${selected.length > 0 ? ` (${selected.length} case${selected.length === 1 ? '' : 's'})` : ''}`}
            icon="checkmark"
            onPress={save}
            haptic={false}
          />
        </>
      }
    >
      <TextField
        label="Module name"
        value={name}
        onChangeText={setName}
        placeholder="e.g. Week 1 weak spots"
        maxLength={NAME_MAX}
        error={nameError}
        hint={`${name.length}/${NAME_MAX} characters`}
        returnKeyType="done"
      />

      {/* Quick picks */}
      <AppText variant="label" color={colors.textSecondary} style={{ marginTop: spacing.lg, marginBottom: spacing.sm }}>
        Quick picks
      </AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs + 2 }}>
        <Chip
          label={`Missed cases (${missedIds.length})`}
          icon="alert-circle-outline"
          selected={groupSelected(missedIds)}
          onPress={() => setGroup(missedIds)}
          style={{ borderColor: colors.border }}
        />
        <Chip
          label={`Not yet attempted (${unattemptedIds.length})`}
          icon="ellipse-outline"
          selected={groupSelected(unattemptedIds)}
          onPress={() => setGroup(unattemptedIds)}
        />
        {SPECIALTIES.map((spec) => {
          const ids = roots.filter((c) => c.specialty === spec).map((c) => c.id);
          if (ids.length === 0) return null;
          return (
            <Chip
              key={spec}
              label={`${spec} (${ids.length})`}
              selected={groupSelected(ids)}
              onPress={() => setGroup(ids)}
            />
          );
        })}
        {selected.length > 0 ? (
          <Chip
            label="Clear selection"
            icon="close"
            onPress={() => {
              haptics.tap();
              setSelected([]);
            }}
          />
        ) : null}
      </View>

      {/* Case checklist */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.xl, marginBottom: spacing.sm }}>
        <AppText variant="label" color={colors.textSecondary}>
          Choose cases
        </AppText>
        <Pill label={`${selected.length} selected`} tone="primary" icon="checkmark-circle-outline" />
      </View>

      <ScrollView style={{ maxHeight: 280 }} nestedScrollEnabled showsVerticalScrollIndicator={false}>
        <View style={{ gap: spacing.xs + 2 }}>
          {orderedCases.map((c) => {
            const isSelected = selectedSet.has(c.id);
            const rec = caseResults[c.id];
            const attempted = (rec?.attempts ?? 0) > 0;
            const mastered = attempted && (rec?.bestScore ?? 0) >= MASTERY_THRESHOLD;
            const status = mastered
              ? `Mastered · ${rec?.bestScore}`
              : attempted
                ? `Best ${rec?.bestScore} · needs work`
                : 'Not attempted';
            return (
              <Pressable
                key={c.id}
                onPress={() => toggle(c.id)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: isSelected }}
                accessibilityLabel={`${c.title}, ${status}`}
                style={({ pressed }) => [
                  styles.row,
                  {
                    backgroundColor: isSelected ? colors.primarySoft : colors.surfaceAlt,
                    borderColor: isSelected ? colors.primary : 'transparent',
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <Ionicons
                  name={isSelected ? 'checkbox' : 'square-outline'}
                  size={21}
                  color={isSelected ? colors.primary : colors.textMuted}
                />
                <View style={{ flex: 1, marginLeft: spacing.sm }}>
                  <AppText variant="smallStrong" color={isSelected ? colors.primarySoftText : colors.text} numberOfLines={2}>
                    {c.title}
                  </AppText>
                  <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
                    {c.specialty} · {c.difficulty} · {status}
                  </AppText>
                </View>
                {c.isFollowUp ? <Pill label="Part 2" tone="accent" /> : null}
                {c.createdBy === 'custom' ? <Pill label="Custom" tone="info" style={{ marginLeft: 4 }} /> : null}
              </Pressable>
            );
          })}
          {orderedCases.length === 0 ? (
            <AppText variant="small" color={colors.textMuted}>
              No cases available. Import cases in Profile → Case Bank Manager.
            </AppText>
          ) : null}
        </View>
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.md,
    borderWidth: 1.5,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.sm,
  },
});
