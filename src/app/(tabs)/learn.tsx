import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FlashcardsSection } from '@/components/learn/FlashcardsSection';
import { McqSection } from '@/components/learn/McqSection';
import { ModulesSection } from '@/components/learn/ModulesSection';
import { PearlsSection } from '@/components/learn/PearlsSection';
import { AppText, SegmentedControl, type SegmentOption } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

type LearnTab = 'cards' | 'mcqs' | 'modules' | 'pearls';

const SEGMENTS: readonly SegmentOption<LearnTab>[] = [
  { value: 'cards', label: 'Cards', icon: 'albums-outline' },
  { value: 'mcqs', label: 'MCQs', icon: 'help-circle-outline' },
  { value: 'modules', label: 'Modules', icon: 'construct-outline' },
  { value: 'pearls', label: 'Pearls', icon: 'bookmark-outline' },
];

const SUBTITLES: Record<LearnTab, string> = {
  cards: 'Spaced-repetition flashcards unlocked by the cases you complete.',
  mcqs: 'Rapid-fire questions with instant rationale and accuracy tracking.',
  modules: 'Your own playlists for focused revision.',
  pearls: 'Key learning points and pitfalls you bookmarked.',
};

export default function LearnScreen(): React.JSX.Element {
  const { colors } = useTheme();
  const [tab, setTab] = useState<LearnTab>('cards');

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.sm }}>
        <AppText variant="title">Learn</AppText>
        <AppText variant="small" color={colors.textSecondary} style={{ marginTop: 2, marginBottom: spacing.md }}>
          {SUBTITLES[tab]}
        </AppText>
        <SegmentedControl options={SEGMENTS} value={tab} onChange={setTab} accessibilityLabel="Learning tools" />
      </View>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xxxl }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {tab === 'cards' ? <FlashcardsSection /> : null}
        {tab === 'mcqs' ? <McqSection /> : null}
        {tab === 'modules' ? <ModulesSection /> : null}
        {tab === 'pearls' ? <PearlsSection /> : null}
      </ScrollView>
    </SafeAreaView>
  );
}
