import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { View } from 'react-native';

import { AppText, Card, EmptyState, IconButton, Pill } from '@/components/ui';
import { useAppStore } from '@/store/useAppStore';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';
import { haptics } from '@/utils/haptics';

/** Bookmarked key learning points and pitfalls from the Case Player summary. */
export function PearlsSection(): React.JSX.Element {
  const { colors } = useTheme();
  const router = useRouter();
  const bookmarks = useAppStore((s) => s.bookmarks);
  const toggleBookmark = useAppStore((s) => s.toggleBookmark);

  if (bookmarks.length === 0) {
    return (
      <Card tone="alt">
        <EmptyState
          icon="bookmark-outline"
          title="No saved pearls yet"
          message="In the Case Player summary, open Key Points or Pitfalls and tap the bookmark icon. Saved pearls are collected here for quick revision."
          actionLabel="Browse cases"
          actionIcon="layers-outline"
          onAction={() => router.push('/(tabs)/mastery')}
        />
      </Card>
    );
  }

  return (
    <View style={{ gap: spacing.sm }}>
      <AppText variant="small" color={colors.textSecondary}>
        {bookmarks.length} saved {bookmarks.length === 1 ? 'pearl' : 'pearls'} — tap the bin to remove one.
      </AppText>
      {bookmarks.map((b) => {
        const isPitfall = b.kind === 'pitfall';
        return (
          <Card key={b.id}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                <Pill
                  label={isPitfall ? 'Pitfall' : 'Key Point'}
                  tone={isPitfall ? 'danger' : 'primary'}
                  icon={isPitfall ? 'warning-outline' : 'bulb-outline'}
                />
                <AppText variant="caption" color={colors.textSecondary} numberOfLines={1} style={{ flex: 1, marginLeft: spacing.sm }}>
                  {b.caseTitle}
                </AppText>
              </View>
              <IconButton
                name="trash-outline"
                onPress={() => {
                  toggleBookmark({ id: b.id, caseId: b.caseId, caseTitle: b.caseTitle, kind: b.kind, text: b.text });
                  haptics.tap();
                }}
                accessibilityLabel="Remove saved pearl"
                size={34}
                iconSize={17}
                color={colors.textMuted}
                backgroundColor="transparent"
              />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
              <Ionicons
                name={isPitfall ? 'alert-circle-outline' : 'bulb-outline'}
                size={17}
                color={isPitfall ? colors.danger : colors.primary}
                style={{ marginTop: 2, marginRight: spacing.sm }}
              />
              <AppText variant="body" style={{ flex: 1 }}>
                {b.text}
              </AppText>
            </View>
          </Card>
        );
      })}
    </View>
  );
}
