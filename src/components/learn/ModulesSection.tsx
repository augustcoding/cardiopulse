import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Alert, View } from 'react-native';

import { AppText, Button, Card, EmptyState, IconBadge, IconButton, Pill, ProgressBar } from '@/components/ui';
import { SEED_CASES, flattenCases } from '@/data/seedCases';
import { SPECIALTY_META } from '@/data/specialties';
import { MASTERY_THRESHOLD } from '@/engine/scoring';
import { useAppStore } from '@/store/useAppStore';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';
import type { CustomModule } from '@/types/progress';
import { formatDateTime } from '@/utils/date';
import { haptics } from '@/utils/haptics';
import { ModuleBuilder } from './ModuleBuilder';

export function ModulesSection(): React.JSX.Element {
  const { colors } = useTheme();
  const router = useRouter();

  const modules = useAppStore((s) => s.modules);
  const customCases = useAppStore((s) => s.customCases);
  const caseResults = useAppStore((s) => s.caseResults);
  const deleteModule = useAppStore((s) => s.deleteModule);

  const [builderOpen, setBuilderOpen] = useState(false);
  const [editing, setEditing] = useState<CustomModule | null>(null);

  const allCases = useMemo(() => flattenCases([...SEED_CASES, ...customCases]), [customCases]);
  const byId = useMemo(() => new Map(allCases.map((c) => [c.id, c])), [allCases]);

  const openCreate = (): void => {
    setEditing(null);
    setBuilderOpen(true);
  };

  const openEdit = (mod: CustomModule): void => {
    setEditing(mod);
    setBuilderOpen(true);
  };

  const confirmDelete = (mod: CustomModule): void => {
    haptics.tap();
    Alert.alert('Delete module?', `"${mod.name}" will be removed. Your case scores and flashcards are not affected.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deleteModule(mod.id);
        },
      },
    ]);
  };

  return (
    <View style={{ gap: spacing.md }}>
      <Card tone="alt">
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <IconBadge name="construct-outline" size={40} iconSize={20} />
          <View style={{ flex: 1, marginLeft: spacing.md }}>
            <AppText variant="bodyStrong">Create your own module</AppText>
            <AppText variant="small" color={colors.textSecondary} style={{ marginTop: 2 }}>
              Build a named playlist from missed cases, unattempted cases, specialties or hand-picked cases, then replay it as a focused session.
            </AppText>
          </View>
        </View>
        <Button label="New Module" icon="add" onPress={openCreate} style={{ marginTop: spacing.md }} />
      </Card>

      {modules.length === 0 ? (
        <Card tone="alt">
          <EmptyState
            icon="albums-outline"
            title="No modules yet"
            message="Tap New Module to combine missed cases or a specialty into a playlist. Master every case in a module to complete it."
            actionLabel="Create your first module"
            actionIcon="add"
            onAction={openCreate}
            compact
          />
        </Card>
      ) : (
        modules.map((mod) => {
          const cases = mod.caseIds.map((id) => byId.get(id)).filter((c): c is NonNullable<typeof c> => c !== undefined);
          const mastered = cases.filter((c) => (caseResults[c.id]?.bestScore ?? 0) >= MASTERY_THRESHOLD).length;
          const progress = cases.length > 0 ? mastered / cases.length : 0;
          const complete = cases.length > 0 && mastered === cases.length;
          const specialtySet = Array.from(new Set(cases.map((c) => c.specialty))).slice(0, 3);
          return (
            <Card key={mod.id} style={{ gap: 0 }}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                    <AppText variant="subheading" style={{ flexShrink: 1 }}>
                      {mod.name}
                    </AppText>
                    {complete ? <Pill label="Complete" tone="success" icon="checkmark-circle-outline" /> : null}
                  </View>
                  <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: 2 }}>
                    {cases.length} {cases.length === 1 ? 'case' : 'cases'} · updated {formatDateTime(mod.updatedAt)}
                  </AppText>
                </View>
                <IconButton
                  name="create-outline"
                  onPress={() => openEdit(mod)}
                  accessibilityLabel={`Edit ${mod.name}`}
                  size={36}
                  iconSize={18}
                  color={colors.textSecondary}
                />
                <IconButton
                  name="trash-outline"
                  onPress={() => confirmDelete(mod)}
                  accessibilityLabel={`Delete ${mod.name}`}
                  size={36}
                  iconSize={18}
                  color={colors.danger}
                />
              </View>

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing.sm }}>
                {specialtySet.map((spec) => (
                  <Pill key={spec} label={spec} color={SPECIALTY_META[spec].color} soft={SPECIALTY_META[spec].soft} />
                ))}
                {new Set(cases.map((c) => c.specialty)).size > 3 ? (
                  <Pill label={`+${new Set(cases.map((c) => c.specialty)).size - 3} more`} tone="neutral" />
                ) : null}
              </View>

              <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.md }}>
                <ProgressBar value={progress} color={complete ? colors.success : colors.primary} height={7} style={{ flex: 1 }} />
                <AppText variant="caption" color={complete ? colors.success : colors.textSecondary} style={{ marginLeft: spacing.sm, fontWeight: '700' }}>
                  {mastered}/{cases.length} mastered
                </AppText>
              </View>

              <View style={{ gap: 4, marginTop: spacing.sm }}>
                {cases.slice(0, 3).map((c, i) => (
                  <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <AppText variant="caption" color={colors.textMuted} style={{ width: 20 }}>
                      {i + 1}.
                    </AppText>
                    <AppText variant="small" color={colors.textSecondary} numberOfLines={1} style={{ flex: 1 }}>
                      {c.title}
                    </AppText>
                    {(caseResults[c.id]?.bestScore ?? 0) >= MASTERY_THRESHOLD ? (
                      <Ionicons name="checkmark-circle" size={15} color={colors.success} />
                    ) : null}
                  </View>
                ))}
                {cases.length > 3 ? (
                  <AppText variant="caption" color={colors.textMuted} style={{ marginLeft: 20 }}>
                    + {cases.length - 3} more
                  </AppText>
                ) : null}
              </View>

              <Button
                label={complete ? 'Replay Module' : mastered > 0 ? 'Continue Module' : 'Start Module'}
                icon="play"
                variant="secondary"
                onPress={() => router.push({ pathname: '/module/[id]', params: { id: mod.id } })}
                style={{ marginTop: spacing.md }}
              />
            </Card>
          );
        })
      )}

      {builderOpen ? (
        <ModuleBuilder
          visible
          onClose={() => setBuilderOpen(false)}
          editing={editing}
          allCases={allCases}
          caseResults={caseResults}
        />
      ) : null}
    </View>
  );
}
