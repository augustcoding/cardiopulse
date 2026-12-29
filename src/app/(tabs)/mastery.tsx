import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CaseListCard } from '@/components/CaseListCard';
import { SpecialtyIcon } from '@/components/SpecialtyIcon';
import { AppText, Card, Chip, EmptyState, ProgressBar, TextField } from '@/components/ui';
import { SEED_CASES, flattenCases } from '@/data/seedCases';
import { SPECIALTIES, type ClinicalCase, type Difficulty, type Specialty } from '@/types/case';
import { MASTERY_THRESHOLD } from '@/engine/scoring';
import { useAppStore } from '@/store/useAppStore';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

type StatusFilter = 'all' | 'unattempted' | 'mastered' | 'review';
type SpecialtyFilter = 'all' | Specialty;
type DifficultyFilter = 'all' | Difficulty;

const DIFFICULTY_FILTERS: readonly DifficultyFilter[] = ['all', 'Intern', 'Resident', 'Attending'];
const STATUS_FILTERS: readonly { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'unattempted', label: 'Not attempted' },
  { value: 'mastered', label: 'Mastered' },
  { value: 'review', label: 'Needs review' },
];

function isSpecialty(value: string): value is Specialty {
  return (SPECIALTIES as readonly string[]).includes(value);
}

export default function MasteryScreen(): React.JSX.Element {
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ specialty?: string; t?: string }>();

  const customCases = useAppStore((s) => s.customCases);
  const caseResults = useAppStore((s) => s.caseResults);

  const incomingSpecialty = params.specialty;
  const paramKey = `${incomingSpecialty ?? ''}|${params.t ?? ''}`;
  const initialSpecialty: SpecialtyFilter = incomingSpecialty && isSpecialty(incomingSpecialty) ? incomingSpecialty : 'all';

  const [specialty, setSpecialty] = useState<SpecialtyFilter>(initialSpecialty);
  const [difficulty, setDifficulty] = useState<DifficultyFilter>('all');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [query, setQuery] = useState('');
  const [appliedParamKey, setAppliedParamKey] = useState(paramKey);

  // Apply a specialty passed from the Home dashboard (timestamp `t` forces re-apply).
  // Adjusting state during render is React's recommended pattern for derived state on prop change.
  if (appliedParamKey !== paramKey) {
    setAppliedParamKey(paramKey);
    if (incomingSpecialty && isSpecialty(incomingSpecialty)) {
      setSpecialty(incomingSpecialty);
      setDifficulty('all');
      setStatus('all');
      setQuery('');
    }
  }

  const rootCases = useMemo(
    () => flattenCases([...SEED_CASES, ...customCases]).filter((c) => c.isFollowUp !== true),
    [customCases],
  );

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const recordFor = (c: ClinicalCase) => caseResults[c.id];
    return rootCases.filter((c) => {
      if (specialty !== 'all' && c.specialty !== specialty) return false;
      if (difficulty !== 'all' && c.difficulty !== difficulty) return false;
      const rec = recordFor(c);
      const attempted = (rec?.attempts ?? 0) > 0;
      const mastered = (rec?.bestScore ?? 0) >= MASTERY_THRESHOLD;
      if (status === 'unattempted' && attempted) return false;
      if (status === 'mastered' && !mastered) return false;
      if (status === 'review' && (!attempted || mastered)) return false;
      if (q.length > 0) {
        const haystack = `${c.title} ${c.subtitle} ${c.specialty} ${c.difficulty} ${c.tags.join(' ')}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [caseResults, difficulty, query, rootCases, specialty, status]);

  const groups = useMemo(() => {
    return SPECIALTIES.map((spec) => {
      const cases = matches.filter((c) => c.specialty === spec);
      const all = rootCases.filter((c) => c.specialty === spec);
      const mastered = all.filter((c) => (caseResults[c.id]?.bestScore ?? 0) >= MASTERY_THRESHOLD).length;
      return { specialty: spec, cases, total: all.length, mastered };
    }).filter((g) => g.cases.length > 0);
  }, [caseResults, matches, rootCases]);

  const filtersActive = specialty !== 'all' || difficulty !== 'all' || status !== 'all' || query.trim().length > 0;

  const clearFilters = (): void => {
    setSpecialty('all');
    setDifficulty('all');
    setStatus('all');
    setQuery('');
  };

  const openCase = (id: string): void => {
    router.push({ pathname: '/case/[id]', params: { id } });
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xxxl, gap: spacing.md }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View>
          <AppText variant="title">Mastery Mode</AppText>
          <AppText variant="small" color={colors.textSecondary} style={{ marginTop: 2 }}>
            Browse by specialty, difficulty and status. Mastered = best score of {MASTERY_THRESHOLD}+.
          </AppText>
        </View>

        <TextField
          value={query}
          onChangeText={setQuery}
          placeholder="Search cases, symptoms or tags"
          leftIcon="search-outline"
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
        />

        {/* Specialty chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.xs + 2, paddingRight: spacing.md }}>
          <Chip
            label="All specialties"
            selected={specialty === 'all'}
            onPress={() => setSpecialty('all')}
            count={rootCases.length}
          />
          {SPECIALTIES.map((spec) => (
            <Chip
              key={spec}
              label={spec}
              selected={specialty === spec}
              onPress={() => setSpecialty(spec)}
              count={rootCases.filter((c) => c.specialty === spec).length}
            />
          ))}
        </ScrollView>

        {/* Difficulty chips */}
        <View>
          <AppText variant="label" color={colors.textSecondary} style={{ marginBottom: 6 }}>
            Difficulty tier
          </AppText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.xs + 2, paddingRight: spacing.md }}>
            {DIFFICULTY_FILTERS.map((d) => (
              <Chip
                key={d}
                label={d === 'all' ? 'All levels' : d}
                selected={difficulty === d}
                onPress={() => setDifficulty(d)}
                count={rootCases.filter((c) => (d === 'all' || c.difficulty === d) && (specialty === 'all' || c.specialty === specialty)).length}
              />
            ))}
          </ScrollView>
        </View>

        {/* Status chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.xs + 2, paddingRight: spacing.md }}>
          {STATUS_FILTERS.map((s) => (
            <Chip key={s.value} label={s.label} selected={status === s.value} onPress={() => setStatus(s.value)} />
          ))}
        </ScrollView>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <AppText variant="small" color={colors.textSecondary}>
            Showing {matches.length} of {rootCases.length} cases
          </AppText>
          {filtersActive ? (
            <Chip label="Clear filters" icon="close" onPress={clearFilters} />
          ) : null}
        </View>

        {groups.length === 0 ? (
          <Card tone="alt" style={{ marginTop: spacing.sm }}>
            <EmptyState
              icon="search-outline"
              title="No cases match"
              message="Try removing a filter or searching for a different symptom, specialty or tag."
              actionLabel="Clear filters"
              onAction={clearFilters}
              compact
            />
          </Card>
        ) : (
          groups.map((group) => (
            <View key={group.specialty} style={{ marginTop: spacing.xs }}>
              <View style={styles.groupHeader}>
                <SpecialtyIcon specialty={group.specialty} size={34} />
                <View style={{ flex: 1, marginLeft: spacing.sm }}>
                  <AppText variant="subheading">{group.specialty}</AppText>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {group.mastered}/{group.total} mastered
                  </AppText>
                </View>
                <View style={{ width: 72 }}>
                  <ProgressBar value={group.total > 0 ? group.mastered / group.total : 0} height={6} />
                </View>
              </View>
              <View style={{ gap: spacing.sm }}>
                {group.cases.map((c) => (
                  <CaseListCard key={c.id} caseData={c} record={caseResults[c.id]} onPress={() => openCase(c.id)} />
                ))}
              </View>
            </View>
          ))
        )}

        <Card tone="alt" style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.sm }}>
          <Ionicons name="information-circle-outline" size={20} color={colors.textSecondary} />
          <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1, marginLeft: spacing.sm }}>
            Follow-up visits unlock inside their parent case — finish a case with a &ldquo;Follow-Up&rdquo; badge to continue the
            patient&rsquo;s story. Import your own cases in Profile → Case Bank Manager.
          </AppText>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
    marginTop: spacing.sm,
  },
});
