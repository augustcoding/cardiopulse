import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Alert, Switch, View } from 'react-native';

import { AppText, Button, Card, Chip, SegmentedControl, type SegmentOption } from '@/components/ui';
import { DAILY_GOAL_OPTIONS, useAppStore } from '@/store/useAppStore';
import { useTheme, type ThemeMode } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';
import { haptics } from '@/utils/haptics';

const THEME_OPTIONS: readonly SegmentOption<ThemeMode>[] = [
  { value: 'system', label: 'System', icon: 'contrast-outline' },
  { value: 'light', label: 'Light', icon: 'sunny-outline' },
  { value: 'dark', label: 'Dark', icon: 'moon-outline' },
];

export function SettingsSection(): React.JSX.Element {
  const { colors, mode, setMode } = useTheme();
  const settings = useAppStore((s) => s.settings);
  const setHapticsEnabled = useAppStore((s) => s.setHapticsEnabled);
  const setDailyGoalXp = useAppStore((s) => s.setDailyGoalXp);
  const resetProgress = useAppStore((s) => s.resetProgress);

  const confirmReset = (): void => {
    haptics.tap();
    Alert.alert(
      'Reset learning progress?',
      'This permanently clears your XP, coins, streak, league tier, trophies, case scores, flashcard reviews, MCQ stats, modules and bookmarks. Your custom cases and settings are kept.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset everything',
          style: 'destructive',
          onPress: () => {
            resetProgress();
            haptics.success();
          },
        },
      ],
    );
  };

  return (
    <View style={{ gap: spacing.md }}>
      <Card>
        <AppText variant="label" color={colors.textSecondary} style={{ marginBottom: spacing.sm }}>
          Appearance
        </AppText>
        <SegmentedControl options={THEME_OPTIONS} value={mode} onChange={setMode} accessibilityLabel="Theme mode" />
        <AppText variant="caption" color={colors.textMuted} style={{ marginTop: spacing.sm }}>
          System follows your Android dark-mode setting. You can also cycle light/dark with the icon on the Home header.
        </AppText>
      </Card>

      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Ionicons name="phone-portrait-outline" size={20} color={colors.primary} />
          <View style={{ flex: 1, marginLeft: spacing.sm }}>
            <AppText variant="bodyStrong">Haptic feedback</AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              Vibration on ordering tests, selecting answers, rating cards and earning trophies.
            </AppText>
          </View>
          <Switch
            value={settings.hapticsEnabled}
            onValueChange={(value) => {
              setHapticsEnabled(value);
              if (value) haptics.press();
            }}
            trackColor={{ false: colors.borderStrong, true: colors.primary }}
            thumbColor="#FFFFFF"
            accessibilityLabel="Toggle haptic feedback"
          />
        </View>
      </Card>

      <Card>
        <AppText variant="bodyStrong">Daily XP goal</AppText>
        <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: 2 }}>
          Sets the target for the ring on your Home dashboard. It does not limit how much you can study.
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs + 2, marginTop: spacing.md }}>
          {DAILY_GOAL_OPTIONS.map((xp) => (
            <Chip
              key={xp}
              label={`${xp} XP`}
              selected={settings.dailyGoalXp === xp}
              onPress={() => setDailyGoalXp(xp)}
            />
          ))}
        </View>
      </Card>

      <Card style={{ borderColor: colors.danger }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Ionicons name="warning-outline" size={20} color={colors.danger} />
          <AppText variant="bodyStrong" style={{ marginLeft: spacing.sm, flex: 1 }}>
            Reset learning progress
          </AppText>
        </View>
        <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: 4 }}>
          Start fresh while keeping imported custom cases and your settings. This cannot be undone.
        </AppText>
        <Button
          label="Reset Learning Progress"
          icon="trash-outline"
          variant="outline"
          size="sm"
          onPress={confirmReset}
          haptic={false}
          style={{ marginTop: spacing.md }}
        />
      </Card>
    </View>
  );
}
