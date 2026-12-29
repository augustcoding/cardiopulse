import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CaseListCard } from '@/components/CaseListCard';
import { ModuleBuilder } from '@/components/learn/ModuleBuilder';
import { AppText, Button, Card, EmptyState, IconBadge, IconButton, ProgressBar } from '@/components/ui';
import { SEED_CASES, flattenCases } from '@/data/seedCases';
import { MASTERY_THRESHOLD } from '@/engine/scoring';
import { pickNextInModule } from '@/engine/selection';
import { useAppStore } from '@/store/useAppStore';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';
import type { ClinicalCase } from '@/types/case';
import { formatDateTime } from '@/utils/date';
import { haptics } from '@/utils/haptics';

export default function ModuleDetailScreen(): React.JSX.Element {
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const moduleId = typeof params.id === 'string' ? params.id : '';

  const modules = useAppStore((s) => s.modules);
  const customCases = useAppStore((s) => s.customCases);
  const caseResults = useAppStore((s) => s.caseResults);
  const deleteModule = useAppStore((s) => s.deleteModule);

  const [editOpen, setEditOpen] = useState(false);

  const mod = useMemo(() => modules.find((m) => m.id === moduleId), [moduleId, modules]);
  const allCases = useMemo(() => flattenCases([...SEED_CASES, ...customCases]), [customCases]);
  const byId = useMemo(() => new Map(allCases.map((c) => [c.id, c])), [allCases]);

  const cases = useMemo(
    () => (mod ? mod.caseIds.map((id) => byId.get(id)).filter((c): c is ClinicalCase => c !== undefined) : []),
    [byId, mod],
  );

  const goBack = (): void => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/learn');
  };

  if (!mod) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm }}>
          <IconButton name="chevron-back" onPress={goBack} accessibilityLabel="Go back" />
        </View>
        <View style={{ flex: 1, justifyContent: 'center', padding: spacing.xl }}>
          <EmptyState
            icon="albums-outline"
            title="Module not found"
            message="This module may have been deleted, or all of its cases were removed from your case bank."
            actionLabel="Back to Learn"
            onAction={goBack}
          />
        </View>
      </SafeAreaView>
    );
  }

  const mastered = cases.filter((c) => (caseResults[c.id]?.bestScore ?? 0) >= MASTERY_THRESHOLD).length;
  const progress = cases.length > 0 ? mastered / cases.length : 0;
  const complete = cases.length > 0 && mastered === cases.length;
  const nextCase = pickNextInModule(mod.caseIds, byId, caseResults);

  const openCase = (caseId: string): void => {
    router.push({ pathname: '/case/[id]', params: { id: caseId } });
  };

  const startModule = (): void => {
    if (!nextCase) return;
    haptics.press();
    openCase(nextCase.id);
  };

  const confirmDelete = (): void => {
    haptics.tap();
    Alert.alert('Delete module?', `"${mod.name}" will be removed. Your case scores and flashcards are not affected.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deleteModule(mod.id);
          goBack();
        },
      },
    ]);
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      {/* Header */}
      <View style={styles.header}>
        <IconButton name="chevron-back" onPress={goBack} accessibilityLabel="Go back" />
        <View style={{ flex: 1, marginHorizontal: spacing.sm }}>
          <AppText variant="label" color={colors.textSecondary}>
            Study Module
          </AppText>
          <AppText variant="bodyStrong" numberOfLines={1}>
            {mod.name}
          </AppText>
        </View>
        <IconButton name="create-outline" onPress={() => setEditOpen(true)} accessibilityLabel="Edit module" />
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xxxl, gap: spacing.md }}
        showsVerticalScrollIndicator={false}
      >
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <IconBadge name={complete ? 'trophy-outline' : 'construct-outline'} size={46} iconSize={23} color={complete ? colors.success : colors.primary} soft={complete ? colors.successSoft : colors.primarySoft} />
            <View style={{ flex: 1, marginLeft: spacing.md }}>
              <AppText variant="subheading">{mod.name}</AppText>
              <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: 2 }}>
                {cases.length} {cases.length === 1 ? 'case' : 'cases'} · updated {formatDateTime(mod.updatedAt)}
              </AppText>
            </View>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.lg }}>
            <ProgressBar value={progress} color={complete ? colors.success : colors.primary} height={9} style={{ flex: 1 }} />
            <AppText variant="bodyStrong" color={complete ? colors.success : colors.text} style={{ marginLeft: spacing.sm }}>
              {mastered}/{cases.length} mastered
            </AppText>
          </View>
          <AppText variant="small" color={colors.textSecondary} style={{ marginTop: spacing.sm }}>
            {complete
              ? 'Every case in this module is mastered (best score 70+). Replay any case to keep it sharp.'
              : nextCase
                ? `Up next: ${nextCase.title}`
                : 'This module is empty — edit it to add cases.'}
          </AppText>

          <Button
            label={complete ? 'Replay Module' : mastered > 0 ? 'Continue Module' : 'Start Module'}
            icon="play"
            onPress={startModule}
            disabled={!nextCase}
            style={{ marginTop: spacing.md }}
          />
        </Card>

        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button label="Edit Module" icon="create-outline" variant="outline" onPress={() => setEditOpen(true)} style={{ flex: 1 }} />
          <Button label="Delete" icon="trash-outline" variant="outline" onPress={confirmDelete} style={{ flex: 0.7 }} />
        </View>

        <View>
          <AppText variant="subheading" style={{ marginBottom: spacing.sm }}>
            Playlist ({cases.length})
          </AppText>
          <View style={{ gap: spacing.sm }}>
            {cases.map((c, i) => (
              <CaseListCard key={c.id} caseData={c} record={caseResults[c.id]} onPress={() => openCase(c.id)} indexLabel={`#${i + 1}`} />
            ))}
          </View>
        </View>

        {cases.length === 0 ? (
          <Card tone="alt">
            <EmptyState
              icon="albums-outline"
              title="No cases in this module"
              message="Edit the module to add cases from the seed bank or your imported custom cases."
              actionLabel="Edit Module"
              actionIcon="create-outline"
              onAction={() => setEditOpen(true)}
              compact
            />
          </Card>
        ) : (
          <Card tone="alt" style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Ionicons name="information-circle-outline" size={18} color={colors.textSecondary} />
            <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1, marginLeft: spacing.sm }}>
              A case counts as mastered when your best score is {MASTERY_THRESHOLD} or higher. Finishing a case returns you here automatically.
            </AppText>
          </Card>
        )}
      </ScrollView>

      {editOpen ? (
        <ModuleBuilder
          visible
          onClose={() => setEditOpen(false)}
          editing={mod}
          allCases={allCases}
          caseResults={caseResults}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
  },
});
