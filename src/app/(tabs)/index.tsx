import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CaseListCard } from '@/components/CaseListCard';
import { SpecialtyIcon } from '@/components/SpecialtyIcon';
import { StatTile } from '@/components/StatTile';
import { AppText, Button, Card, IconBadge, IconButton, Pill, ProgressBar, Ring, SectionHeader } from '@/components/ui';
import { SEED_CASES, flattenCases } from '@/data/seedCases';
import { SPECIALTIES, type Specialty } from '@/types/case';
import { SPECIALTY_META } from '@/data/specialties';
import { getRankProgress } from '@/engine/ranks';
import { pickClinicalCase } from '@/engine/selection';
import { MASTERY_THRESHOLD } from '@/engine/scoring';
import { useAppStore } from '@/store/useAppStore';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { toDateKey } from '@/utils/date';
import { formatNumber, percentLabel } from '@/utils/format';
import { haptics } from '@/utils/haptics';

interface SpecialtyStat {
  id: Specialty;
  total: number;
  mastered: number;
  percent: number;
}

export default function HomeScreen(): React.JSX.Element {
  const { colors, isDark, toggle } = useTheme();
  const router = useRouter();

  const xp = useAppStore((s) => s.xp);
  const coins = useAppStore((s) => s.coins);
  const streak = useAppStore((s) => s.streak);
  const trophies = useAppStore((s) => s.trophies);
  const xpLog = useAppStore((s) => s.xpLog);
  const caseResults = useAppStore((s) => s.caseResults);
  const customCases = useAppStore((s) => s.customCases);
  const recentCaseIds = useAppStore((s) => s.recentCaseIds);
  const lastPlayedCaseId = useAppStore((s) => s.lastPlayedCaseId);
  const settings = useAppStore((s) => s.settings);
  const syncWithClock = useAppStore((s) => s.syncWithClock);

  const [now, setNow] = useState<Date>(() => new Date());

  useFocusEffect(
    useCallback(() => {
      syncWithClock();
      setNow(new Date());
    }, [syncWithClock]),
  );

  const allCases = useMemo(() => flattenCases([...SEED_CASES, ...customCases]), [customCases]);
  const trophyCount = Object.keys(trophies).length;
  const rank = getRankProgress(xp, trophyCount);

  const todayXp = xpLog[toDateKey(now)] ?? 0;
  const goal = settings.dailyGoalXp;
  const goalProgress = goal > 0 ? Math.min(1, todayXp / goal) : 0;
  const goalMet = todayXp >= goal;

  const specialtyStats = useMemo<SpecialtyStat[]>(() => {
    return SPECIALTIES.map((specialty) => {
      const cases = allCases.filter((c) => c.specialty === specialty && c.isFollowUp !== true);
      const mastered = cases.filter((c) => (caseResults[c.id]?.bestScore ?? 0) >= MASTERY_THRESHOLD).length;
      return {
        id: specialty,
        total: cases.length,
        mastered,
        percent: cases.length > 0 ? mastered / cases.length : 0,
      };
    });
  }, [allCases, caseResults]);

  const totalCases = allCases.filter((c) => c.isFollowUp !== true).length;
  const totalMastered = allCases.filter((c) => c.isFollowUp !== true && (caseResults[c.id]?.bestScore ?? 0) >= MASTERY_THRESHOLD).length;

  const recentCases = useMemo(
    () => recentCaseIds.slice(0, 3).map((id) => allCases.find((c) => c.id === id)).filter((c): c is NonNullable<typeof c> => c !== undefined),
    [allCases, recentCaseIds],
  );

  const continueCase = useMemo(() => {
    if (!lastPlayedCaseId) return undefined;
    const c = allCases.find((x) => x.id === lastPlayedCaseId);
    if (!c) return undefined;
    const best = caseResults[c.id]?.bestScore ?? 0;
    return best < MASTERY_THRESHOLD ? c : undefined;
  }, [allCases, caseResults, lastPlayedCaseId]);

  const openCase = useCallback(
    (caseId: string) => {
      router.push({ pathname: '/case/[id]', params: { id: caseId } });
    },
    [router],
  );

  const launchClinicalMode = useCallback(() => {
    const next = pickClinicalCase(allCases, caseResults, lastPlayedCaseId);
    if (!next) return;
    haptics.press();
    openCase(next.id);
  }, [allCases, caseResults, lastPlayedCaseId, openCase]);

  const launchQuickPractice = useCallback(() => {
    const next = pickClinicalCase(allCases, caseResults, lastPlayedCaseId);
    if (!next) return;
    haptics.press();
    openCase(next.id);
  }, [allCases, caseResults, lastPlayedCaseId, openCase]);

  const openMastery = useCallback(
    (specialty?: Specialty) => {
      if (specialty) router.push({ pathname: '/(tabs)/mastery', params: { specialty, t: String(Date.now()) } });
      else router.push('/(tabs)/mastery');
    },
    [router],
  );

  const openLearn = useCallback(() => {
    router.push('/(tabs)/learn');
  }, [router]);

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xxxl, gap: spacing.lg }}
        showsVerticalScrollIndicator={false}
      >
        {/* ------------------------------------------------------------ Brand header */}
        <View style={styles.brandRow}>
          <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
            <View style={[styles.logo, { backgroundColor: colors.primary }]}>
              <Ionicons name="pulse" size={21} color={colors.onPrimary} />
            </View>
            <View style={{ marginLeft: spacing.sm }}>
              <AppText variant="heading" style={{ letterSpacing: -0.5 }}>
                CardioPulse
              </AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                Clinical reasoning, 3 minutes at a time
              </AppText>
            </View>
          </View>
          <IconButton
            name={isDark ? 'sunny-outline' : 'moon-outline'}
            onPress={toggle}
            accessibilityLabel={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            size={38}
          />
        </View>

        {/* ------------------------------------------------------------ Rank + status */}
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
              <IconBadge name={rank.current.icon as keyof typeof Ionicons.glyphMap} size={46} iconSize={23} />
              <View style={{ marginLeft: spacing.md, flex: 1 }}>
                <AppText variant="label" color={colors.textSecondary}>
                  Current Rank
                </AppText>
                <AppText variant="subheading" numberOfLines={1}>
                  {rank.current.name}
                </AppText>
              </View>
            </View>
            <Pill label={`${trophyCount} trophies`} tone="gold" icon="trophy-outline" size="md" />
          </View>

          {rank.next ? (
            <View style={{ marginTop: spacing.md }}>
              <ProgressBar value={rank.progress} height={7} />
              <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: 6 }}>
                {rank.xpToNext > 0 ? `${formatNumber(rank.xpToNext)} XP` : 'XP goal met'}
                {rank.trophiesToNext > 0 ? ` · ${rank.trophiesToNext} more ${rank.trophiesToNext === 1 ? 'trophy' : 'trophies'}` : ''} to{' '}
                {rank.next.name}
              </AppText>
            </View>
          ) : (
            <AppText variant="caption" color={colors.success} style={{ marginTop: spacing.sm, fontWeight: '700' }}>
              Top rank achieved — you are a Super Specialist.
            </AppText>
          )}

          <View style={styles.statsRow}>
            <StatTile
              icon="flame"
              label="STREAK"
              value={`${streak.current} ${streak.current === 1 ? 'day' : 'days'}`}
              sub={`${streak.freezes} freeze${streak.freezes === 1 ? '' : 's'} held`}
              color={colors.flame}
              soft={colors.flameSoft}
            />
            <StatTile icon="flash" label="TOTAL XP" value={formatNumber(xp)} sub={`Level ${rank.index + 1} of 6`} color={colors.accent} soft={colors.accentSoft} />
            <StatTile icon="cash" label="COINS" value={formatNumber(coins)} sub="Spend in Profile" color={colors.gold} soft={colors.goldSoft} />
          </View>
        </Card>

        {/* ------------------------------------------------------------ Daily goal */}
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Ring size={92} stroke={9} progress={goalProgress} color={goalMet ? colors.success : colors.primary}>
              <View style={{ alignItems: 'center' }}>
                <AppText variant="subheading" style={{ fontWeight: '800' }}>
                  {todayXp}
                </AppText>
                <AppText variant="caption" color={colors.textMuted}>
                  of {goal} XP
                </AppText>
              </View>
            </Ring>
            <View style={{ flex: 1, marginLeft: spacing.lg }}>
              <AppText variant="label" color={colors.primary}>
                Daily Goal
              </AppText>
              <AppText variant="subheading" style={{ marginTop: 3 }}>
                {goalMet ? 'Goal complete!' : `${goal - todayXp} XP to go today`}
              </AppText>
              <AppText variant="small" color={colors.textSecondary} style={{ marginTop: 3 }}>
                {goalMet
                  ? 'Every extra case still earns XP and protects your streak.'
                  : 'Complete any case to earn XP. A few minutes is enough.'}
              </AppText>
            </View>
          </View>
          {continueCase ? (
            <Button
              label={`Continue: ${continueCase.title}`}
              icon="play"
              variant="secondary"
              onPress={() => openCase(continueCase.id)}
              style={{ marginTop: spacing.md }}
            />
          ) : null}
          <Button label="Quick Practice" icon="flash-outline" onPress={launchQuickPractice} style={{ marginTop: spacing.sm }} />
        </Card>

        {/* ------------------------------------------------------------ Mode hero cards */}
        <View style={{ gap: spacing.md }}>
          <Card onPress={launchClinicalMode} style={{ backgroundColor: colors.primary, borderColor: 'transparent' }} accessibilityLabel="Clinical Mode: start an unpredictable case">
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1, paddingRight: spacing.md }}>
                <AppText variant="label" color={colors.onPrimary} style={{ opacity: 0.8 }}>
                  Clinical Mode
                </AppText>
                <AppText variant="heading" color={colors.onPrimary} style={{ marginTop: 4 }}>
                  Take an unpredictable case
                </AppText>
                <AppText variant="small" color={colors.onPrimary} style={{ opacity: 0.9, marginTop: 4 }}>
                  One random unsolved case from any specialty. No two sessions are the same.
                </AppText>
                <View style={styles.modeCta}>
                  <AppText variant="smallStrong" color={colors.onPrimary} style={{ fontWeight: '800' }}>
                    Start now
                  </AppText>
                  <Ionicons name="arrow-forward" size={15} color={colors.onPrimary} style={{ marginLeft: 4 }} />
                </View>
              </View>
              <View style={[styles.modeIcon, { backgroundColor: 'rgba(255,255,255,0.16)' }]}>
                <Ionicons name="pulse" size={30} color={colors.onPrimary} />
              </View>
            </View>
          </Card>

          <Card onPress={() => openMastery()} accessibilityLabel="Mastery Mode: browse by specialty and condition">
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1, paddingRight: spacing.md }}>
                <AppText variant="label" color={colors.accent}>
                  Mastery Mode
                </AppText>
                <AppText variant="subheading" style={{ marginTop: 4 }}>
                  Browse by specialty & condition
                </AppText>
                <AppText variant="small" color={colors.textSecondary} style={{ marginTop: 3 }}>
                  Target your weak areas across difficulty tiers — {totalMastered}/{totalCases} cases mastered.
                </AppText>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.sm }}>
                  <AppText variant="smallStrong" color={colors.accent}>
                    Open Mastery Mode
                  </AppText>
                  <Ionicons name="arrow-forward" size={15} color={colors.accent} style={{ marginLeft: 4 }} />
                </View>
              </View>
              <IconBadge name="layers-outline" color={colors.accent} soft={colors.accentSoft} size={48} iconSize={24} />
            </View>
          </Card>
        </View>

        {/* ------------------------------------------------------------ Specialty mastery grid */}
        <View>
          <SectionHeader
            title="Specialty Mastery"
            subtitle={`Mastered = best score of ${MASTERY_THRESHOLD}+ · ${totalMastered}/${totalCases} complete`}
            actionLabel="All cases"
            onAction={() => openMastery()}
          />
          <View style={styles.grid}>
            {specialtyStats.map((stat) => {
              const meta = SPECIALTY_META[stat.id];
              return (
                <Card
                  key={stat.id}
                  onPress={() => openMastery(stat.id)}
                  padded={false}
                  style={{ width: '48.4%', padding: spacing.md }}
                  accessibilityLabel={`${stat.id}: ${stat.mastered} of ${stat.total} cases mastered`}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <SpecialtyIcon specialty={stat.id} size={34} />
                    <AppText variant="caption" color={colors.textMuted} style={{ fontWeight: '700' }}>
                      {stat.mastered}/{stat.total}
                    </AppText>
                  </View>
                  <AppText variant="smallStrong" numberOfLines={1} style={{ marginTop: spacing.sm }}>
                    {stat.id}
                  </AppText>
                  <ProgressBar value={stat.percent} color={meta.color} height={6} style={{ marginTop: spacing.sm }} />
                  <AppText variant="caption" color={colors.textSecondary} numberOfLines={1} style={{ marginTop: 6 }}>
                    {stat.total === 0 ? 'No cases yet' : stat.mastered === stat.total ? 'Specialty mastered' : `${percentLabel(stat.percent)} mastered`}
                  </AppText>
                </Card>
              );
            })}
          </View>
        </View>

        {/* ------------------------------------------------------------ Recently played */}
        {recentCases.length > 0 ? (
          <View>
            <SectionHeader title="Recently Played" subtitle="Jump back in and beat your best score" />
            <View style={{ gap: spacing.sm }}>
              {recentCases.map((c) => (
                <CaseListCard key={c.id} caseData={c} record={caseResults[c.id]} onPress={() => openCase(c.id)} />
              ))}
            </View>
          </View>
        ) : (
          <Card tone="alt" style={{ alignItems: 'center' }}>
            <IconBadge name="school-outline" size={44} iconSize={22} />
            <AppText variant="bodyStrong" style={{ marginTop: spacing.sm }}>
              New here? Start with a case.
            </AppText>
            <AppText variant="small" color={colors.textSecondary} align="center" style={{ marginTop: 2 }}>
              Each case takes 2–3 minutes: review the brief, order only the tests you need, commit to a diagnosis and manage the patient.
            </AppText>
            <Button label="Browse Learning Tools" icon="library-outline" variant="secondary" size="sm" fullWidth={false} onPress={openLearn} style={{ marginTop: spacing.md }} />
          </Card>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  logo: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  modeCta: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    marginTop: spacing.sm + 2,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  modeIcon: {
    width: 62,
    height: 62,
    borderRadius: 31,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
});
