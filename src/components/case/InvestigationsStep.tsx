import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Chip, IconBadge, Pill, TextField, type IoniconName } from '@/components/ui';
import { TEST_CATEGORIES, type Investigation, type TestCategory } from '@/types/case';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { haptics } from '@/utils/haptics';
import { shuffleWithSeed } from '@/utils/random';
import { ClinicalImageCard } from './ClinicalImageViewer';
import { SectionCard } from './SectionCard';

export const CATEGORY_ICON: Record<TestCategory, IoniconName> = {
  Bedside: 'pulse-outline',
  Labs: 'eyedrop-outline',
  Imaging: 'scan-outline',
  Microbiology: 'bug-outline',
};

const CATEGORY_HINT: Record<TestCategory, string> = {
  Bedside: 'At the bedside',
  Labs: 'Blood and body fluids',
  Imaging: 'X-ray, ultrasound, CT, MRI',
  Microbiology: 'Cultures, stains, antigens',
};

type CategoryFilter = 'All' | TestCategory;

export interface InvestigationsStepProps {
  caseId: string;
  investigations: Investigation[];
  orderedIds: string[];
  onOrder: (id: string) => void;
  revealedReports: Record<string, boolean>;
  onToggleRevealReport: (id: string) => void;
}

export function InvestigationsStep({
  caseId,
  investigations,
  orderedIds,
  onOrder,
  revealedReports,
  onToggleRevealReport,
}: InvestigationsStepProps): React.JSX.Element {
  const { colors } = useTheme();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('All');

  const toggleReport = (id: string): void => {
    onToggleRevealReport(id);
  };

  const byId = useMemo(() => new Map(investigations.map((t) => [t.id, t])), [investigations]);
  const ordered = useMemo(
    () => orderedIds.map((id) => byId.get(id)).filter((t): t is Investigation => t !== undefined),
    [orderedIds, byId],
  );
  const orderedSet = useMemo(() => new Set(orderedIds), [orderedIds]);

  // Only show category chips for categories this case actually uses.
  const presentCategories = useMemo(
    () => TEST_CATEGORIES.filter((cat) => investigations.some((t) => t.category === cat)),
    [investigations],
  );

  // Deterministic per-case order so the authored tier order never leaks.
  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    return presentCategories.map((cat) => {
      const items = shuffleWithSeed(
        investigations.filter((t) => t.category === cat && !orderedSet.has(t.id)),
        `${caseId}:tests:${cat}`,
      ).filter((t) => (category === 'All' || category === cat) && (q.length === 0 || `${t.name} ${t.category}`.toLowerCase().includes(q)));
      return { category: cat, items };
    }).filter((g) => g.items.length > 0);
  }, [caseId, investigations, orderedSet, category, query, presentCategories]);

  const totalAvailable = investigations.length - ordered.length;

  return (
    <View style={{ gap: spacing.md }}>
      <Card tone="alt" style={{ backgroundColor: colors.primarySoft, borderColor: 'transparent' }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
          <IconBadge name="shield-checkmark-outline" size={34} iconSize={17} color={colors.primarySoftText} soft="rgba(255,255,255,0.45)" />
          <View style={{ flex: 1, marginLeft: spacing.sm }}>
            <AppText variant="bodyStrong" color={colors.primarySoftText}>
              Diagnostic stewardship
            </AppText>
            <AppText variant="small" color={colors.primarySoftText} style={{ marginTop: 2, opacity: 0.9 }}>
              Order tests that change your management. Essential tests earn credit; unnecessary or harmful tests cost Stewardship points (30% of your score).
            </AppText>
          </View>
        </View>
      </Card>

      {ordered.length > 0 ? (
        <SectionCard
          icon="document-text-outline"
          title={`Results (${ordered.length})`}
          subtitle="Interpret imaging/ECG films yourself before revealing the official report"
        >
          <View style={{ gap: spacing.sm }}>
            {ordered.map((t, index) => {
              const hasImage = Boolean(t.image);
              const hideInitially = hasImage && t.image?.hideReportInitially !== false;
              const isRevealed = !hideInitially || revealedReports[t.id] === true;

              return (
                <View key={t.id} style={[styles.resultCard, { backgroundColor: colors.surfaceAlt, borderLeftColor: colors.primary }]}>
                  <View style={styles.resultHeader}>
                    <View style={styles.resultTitleRow}>
                      <Ionicons name={CATEGORY_ICON[t.category]} size={15} color={colors.primary} />
                      <AppText variant="bodyStrong" style={{ flex: 1, marginLeft: 6 }}>
                        {t.name}
                      </AppText>
                    </View>
                    <Pill label={`#${index + 1}`} tone="primary" />
                  </View>

                  {t.image ? (
                    <>
                      <ClinicalImageCard
                        image={t.image}
                        title={t.name}
                        report={t.result}
                        reportRevealed={isRevealed}
                        onToggleReport={() => toggleReport(t.id)}
                      />

                      {isRevealed ? (
                        <View style={[styles.revealedReportBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                            <AppText variant="label" color={colors.primary}>
                              Official Report
                            </AppText>
                            {hideInitially ? (
                              <Pressable
                                onPress={() => {
                                  haptics.tap();
                                  toggleReport(t.id);
                                }}
                                style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                              >
                                <Ionicons name="eye-off-outline" size={14} color={colors.textMuted} />
                                <AppText variant="caption" color={colors.textMuted} style={{ fontWeight: '700' }}>
                                  Hide
                                </AppText>
                              </Pressable>
                            ) : null}
                          </View>
                          <AppText variant="body" color={colors.textSecondary}>
                            {t.result}
                          </AppText>
                        </View>
                      ) : (
                        <View style={[styles.interpretBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
                            <Ionicons name="eye-outline" size={18} color={colors.primary} style={{ marginTop: 1 }} />
                            <View style={{ flex: 1 }}>
                              <AppText variant="smallStrong">Interpret the {t.image.modality} yourself first</AppText>
                              <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: 2 }}>
                                Tap the image to zoom in and read the key findings before checking the official report.
                              </AppText>
                            </View>
                          </View>
                          <Button
                            label="Reveal Official Report"
                            icon="eye-outline"
                            variant="secondary"
                            size="sm"
                            onPress={() => {
                              haptics.tap();
                              toggleReport(t.id);
                            }}
                            haptic={false}
                            style={{ marginTop: spacing.sm }}
                          />
                        </View>
                      )}
                    </>
                  ) : (
                    <AppText variant="body" color={colors.textSecondary} style={{ marginTop: 6 }}>
                      {t.result}
                    </AppText>
                  )}
                </View>
              );
            })}
          </View>
        </SectionCard>
      ) : null}

      <View>
        <View style={styles.listHeader}>
          <AppText variant="subheading">Order investigations</AppText>
          <AppText variant="caption" color={colors.textMuted}>
            {ordered.length} ordered · {totalAvailable} available
          </AppText>
        </View>

        <TextField
          value={query}
          onChangeText={setQuery}
          placeholder="Search tests, e.g. ECG, troponin, culture"
          leftIcon="search-outline"
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
        />

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: spacing.xs + 2, paddingVertical: spacing.md, paddingRight: spacing.md }}
        >
          <Chip label="All" selected={category === 'All'} onPress={() => setCategory('All')} count={totalAvailable} />
          {presentCategories.map((cat) => {
            const count = investigations.filter((t) => t.category === cat && !orderedSet.has(t.id)).length;
            return (
              <Chip
                key={cat}
                label={cat}
                icon={CATEGORY_ICON[cat]}
                selected={category === cat}
                onPress={() => setCategory(cat)}
                count={count}
              />
            );
          })}
        </ScrollView>
      </View>

      {grouped.length === 0 ? (
        <Card tone="alt" style={{ alignItems: 'center', paddingVertical: spacing.xl }}>
          <Ionicons name="search-outline" size={26} color={colors.textMuted} />
          <AppText variant="bodyStrong" style={{ marginTop: spacing.sm }}>
            {totalAvailable === 0 ? 'All investigations ordered' : 'No investigations match'}
          </AppText>
          <AppText variant="small" color={colors.textSecondary} align="center" style={{ marginTop: 2 }}>
            {totalAvailable === 0
              ? 'Review the results above, then continue to the diagnosis.'
              : 'Try a different search term or category.'}
          </AppText>
        </Card>
      ) : (
        grouped.map((group) => (
          <View key={group.category}>
            <View style={styles.groupHeader}>
              <Ionicons name={CATEGORY_ICON[group.category]} size={16} color={colors.primary} />
              <AppText variant="label" color={colors.textSecondary} style={{ marginLeft: 6 }}>
                {group.category}
              </AppText>
              <AppText variant="caption" color={colors.textMuted} style={{ marginLeft: 6, flex: 1 }}>
                · {CATEGORY_HINT[group.category]}
              </AppText>
            </View>
            <View style={{ gap: spacing.sm }}>
              {group.items.map((t) => (
                <Pressable
                  key={t.id}
                  onPress={() => {
                    haptics.press();
                    onOrder(t.id);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Order ${t.name}`}
                  style={({ pressed }) => [
                    styles.testRow,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <IconBadge name={CATEGORY_ICON[t.category]} size={36} iconSize={18} />
                  <View style={{ flex: 1, marginLeft: spacing.md }}>
                    <AppText variant="bodyStrong">{t.name}</AppText>
                    <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 3 }}>
                      <AppText variant="caption" color={colors.textMuted}>
                        {t.category} · tap to order
                      </AppText>
                      {t.image ? <Pill label={t.image.modality} tone="neutral" icon="image-outline" /> : null}
                    </View>
                  </View>
                  <Ionicons name="add-circle" size={24} color={colors.primary} />
                </Pressable>
              ))}
            </View>
          </View>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  resultCard: {
    borderRadius: radius.md,
    borderLeftWidth: 4,
    padding: spacing.md,
  },
  resultHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  resultTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  listHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.xs + 2,
    marginTop: spacing.xs,
  },
  testRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.md,
  },
  interpretBox: {
    marginTop: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  revealedReportBox: {
    marginTop: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
