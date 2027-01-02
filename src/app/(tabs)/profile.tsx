import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CaseImporter } from '@/components/profile/CaseImporter';
import { CloudAccountSection } from '@/components/profile/CloudAccountSection';
import { LeagueCard } from '@/components/profile/LeagueCard';
import { RankLadder } from '@/components/profile/RankLadder';
import { SettingsSection } from '@/components/profile/SettingsSection';
import { ShopSection } from '@/components/profile/ShopSection';
import { TrophyGrid } from '@/components/profile/TrophyGrid';
import { UpdatesSection } from '@/components/profile/UpdatesSection';
import { StatTile } from '@/components/StatTile';
import { AppText, Button, Card, IconBadge, IconButton, Pill, SectionHeader, Sheet, TextField } from '@/components/ui';
import { COSMETIC_MAP } from '@/data/shop';
import { TROPHIES } from '@/data/trophies';
import { getRankProgress } from '@/engine/ranks';
import { MASTERY_THRESHOLD } from '@/engine/scoring';
import { MAX_DISPLAY_NAME, useAppStore, useRootCases } from '@/store/useAppStore';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';
import { formatNumber } from '@/utils/format';
import { haptics } from '@/utils/haptics';

function initialsOf(name: string): string {
  const cleaned = name.replace(/^Dr\.?\s*/i, '').trim();
  const parts = cleaned.split(/\s+/).filter((p) => /[A-Za-z]/.test(p));
  const first = parts[0]?.[0] ?? 'C';
  const last = parts.length > 1 ? parts[parts.length - 1]?.[0] ?? '' : '';
  return (first + last).toUpperCase();
}

export default function ProfileScreen(): React.JSX.Element {
  const { colors } = useTheme();

  const xp = useAppStore((s) => s.xp);
  const streak = useAppStore((s) => s.streak);
  const trophies = useAppStore((s) => s.trophies);
  const xpLog = useAppStore((s) => s.xpLog);
  const league = useAppStore((s) => s.league);
  const caseResults = useAppStore((s) => s.caseResults);
  const rootCases = useRootCases();
  const settings = useAppStore((s) => s.settings);
  const syncWithClock = useAppStore((s) => s.syncWithClock);
  const setDisplayName = useAppStore((s) => s.setDisplayName);
  const equippedBadge = useAppStore((s) => s.equippedBadge);

  const [now, setNow] = useState<Date>(() => new Date());
  const [refreshing, setRefreshing] = useState(false);
  const [nameSheetOpen, setNameSheetOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState(settings.displayName);

  const refresh = useCallback(() => {
    syncWithClock();
    setNow(new Date());
  }, [syncWithClock]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  const onPullRefresh = (): void => {
    setRefreshing(true);
    haptics.tap();
    refresh();
    setRefreshing(false);
  };

  const trophyCount = Object.keys(trophies).length;
  const rank = getRankProgress(xp, trophyCount);

  const { masteredRoots, totalRoots } = useMemo(() => {
    return {
      totalRoots: rootCases.length,
      masteredRoots: rootCases.filter((c) => (caseResults[c.id]?.bestScore ?? 0) >= MASTERY_THRESHOLD).length,
    };
  }, [caseResults, rootCases]);

  const badge = equippedBadge ? COSMETIC_MAP[equippedBadge] : undefined;

  const openNameSheet = (): void => {
    setNameDraft(settings.displayName);
    setNameSheetOpen(true);
  };

  const saveName = (): void => {
    setDisplayName(nameDraft);
    setNameSheetOpen(false);
    haptics.success();
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xxxl, gap: spacing.lg }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onPullRefresh} colors={[colors.primary]} tintColor={colors.primary} progressBackgroundColor={colors.surface} />
        }
      >
        <View>
          <AppText variant="title">Profile & Progress</AppText>
          <AppText variant="small" color={colors.textSecondary} style={{ marginTop: 2 }}>
            Your clinical journey, cloud sync, trophies and weekly league.
          </AppText>
        </View>

        {/* ------------------------------------------------------------ Identity card */}
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
              <AppText variant="heading" color={colors.onPrimary} style={{ fontWeight: '800' }}>
                {initialsOf(settings.displayName)}
              </AppText>
            </View>
            <View style={{ flex: 1, marginLeft: spacing.md }}>
              <AppText variant="subheading" numberOfLines={1}>
                {settings.displayName}
              </AppText>
              <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                <Pill label={rank.current.name} tone="primary" icon={rank.current.icon as keyof typeof Ionicons.glyphMap} />
                {streak.current > 0 ? <Pill label={`${streak.current}-day streak`} tone="flame" icon="flame" /> : null}
              </View>
              {badge ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6 }}>
                  <Ionicons name={badge.icon} size={14} color={badge.color} />
                  <AppText variant="caption" color={badge.color} style={{ marginLeft: 4, fontWeight: '700' }}>
                    {badge.name}
                  </AppText>
                </View>
              ) : (
                <AppText variant="caption" color={colors.textMuted} style={{ marginTop: 6 }}>
                  No profile badge equipped — visit the Coin Shop below.
                </AppText>
              )}
            </View>
            <IconButton name="pencil" onPress={openNameSheet} accessibilityLabel="Edit display name" size={36} iconSize={17} color={colors.textSecondary} />
          </View>

          <View style={styles.statsRow}>
            <StatTile icon="flash" label="TOTAL XP" value={formatNumber(xp)} color={colors.accent} soft={colors.accentSoft} />
            <StatTile icon="trophy" label="TROPHIES" value={`${trophyCount}/${TROPHIES.length}`} color={colors.gold} soft={colors.goldSoft} />
            <StatTile icon="school" label="MASTERED" value={`${masteredRoots}/${totalRoots}`} color={colors.primary} soft={colors.primarySoft} />
          </View>
        </Card>

        {/* ------------------------------------------------------------ Cloud Account & Admin Studio */}
        <View>
          <SectionHeader title="Cloud Account & Sync" subtitle="Sign in to sync progress, published cases and admin studio" />
          <CloudAccountSection />
        </View>

        {/* ------------------------------------------------------------ Rank ladder */}
        <View>
          <SectionHeader title="Medical Rank Progression" subtitle="Ranks unlock with both XP and trophies" />
          <RankLadder xp={xp} trophyCount={trophyCount} />
        </View>

        {/* ------------------------------------------------------------ Trophies */}
        <View>
          <SectionHeader title="Trophies & Achievements" subtitle={`${trophyCount} of ${TROPHIES.length} unlocked`} />
          <TrophyGrid unlocked={trophies} />
        </View>

        {/* ------------------------------------------------------------ League */}
        <View>
          <SectionHeader title="Weekly League" subtitle="Offline simulation · resets Monday · pull down to refresh" />
          <LeagueCard xpLog={xpLog} league={league} now={now} />
        </View>

        {/* ------------------------------------------------------------ Shop */}
        <View>
          <SectionHeader title="Coin Shop" subtitle="Spend coins on streak protection and cosmetic badges" />
          <ShopSection />
        </View>

        {/* ------------------------------------------------------------ Updates & GitHub sync */}
        <View>
          <SectionHeader title="Updates & GitHub Sync" subtitle="Download new Android APK releases and import new cases from GitHub" />
          <UpdatesSection />
        </View>

        {/* ------------------------------------------------------------ Case importer */}
        <View>
          <SectionHeader title="Case Bank Manager" subtitle="Import custom cases as JSON — validated and stored on-device" />
          <CaseImporter />
        </View>

        {/* ------------------------------------------------------------ Settings */}
        <View>
          <SectionHeader title="Settings" subtitle="Appearance, haptics, daily goal and reset" />
          <SettingsSection />
        </View>

        <View style={{ alignItems: 'center', paddingTop: spacing.sm }}>
          <IconBadge name="pulse" size={34} iconSize={17} />
          <AppText variant="caption" color={colors.textMuted} style={{ marginTop: 6 }}>
            CardioPulse · 100% offline clinical reasoning practice
          </AppText>
        </View>
      </ScrollView>

      {/* ------------------------------------------------------------ Rename sheet */}
      <Sheet
        visible={nameSheetOpen}
        onClose={() => setNameSheetOpen(false)}
        title="Edit Display Name"
        subtitle="Shown on your profile and league card"
        footer={<Button label="Save Name" icon="checkmark" onPress={saveName} haptic={false} />}
      >
        <TextField
          label="Display name"
          value={nameDraft}
          onChangeText={setNameDraft}
          placeholder="Dr. Jordan Lee"
          maxLength={MAX_DISPLAY_NAME}
          autoFocus
          returnKeyType="done"
          onSubmitEditing={saveName}
          hint={`${nameDraft.length}/${MAX_DISPLAY_NAME} characters`}
        />
        <View style={{ height: spacing.lg }} />
      </Sheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  avatar: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
});
