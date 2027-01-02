import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText, Button, Pill, Sheet } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import type { EvidenceSource } from '@/types/chat';
import { haptics } from '@/utils/haptics';

interface SourceDetailSheetProps {
  visible: boolean;
  sources: readonly EvidenceSource[];
  activeIndex: number;
  onSelectIndex: (index: number) => void;
  onClose: () => void;
  /** Hides in-app case navigation so mid-case consults never leave the active case. */
  disableCaseNavigation?: boolean;
}

/**
 * Expandable peer-reviewed source inspector for Pulse Consult showing PMID/DOI,
 * journal tier, verified abstract excerpt, and direct PubMed / in-app links.
 */
export function SourceDetailSheet({
  visible,
  sources,
  activeIndex,
  onSelectIndex,
  onClose,
  disableCaseNavigation = false,
}: SourceDetailSheetProps): React.JSX.Element {
  const { colors } = useTheme();
  const router = useRouter();
  const [copied, setCopied] = useState(false);

  const active = sources.find((s) => s.index === activeIndex) ?? sources[0] ?? null;

  const handleOpenSource = async (): Promise<void> => {
    if (!active) return;
    haptics.press();
    if (active.sourceType === 'guideline_bank' && active.url.startsWith('cardiopulse://case/')) {
      const caseId = active.url.replace('cardiopulse://case/', '');
      onClose();
      router.push(`/case/${caseId}`);
      return;
    }
    try {
      await Linking.openURL(active.url);
    } catch {
      // Ignore if device cannot open browser URL
    }
  };

  const handleCopyCitation = async (): Promise<void> => {
    if (!active) return;
    const citation = `${active.authors}. ${active.title}. ${active.journal} (${active.year}). ${active.id}. ${active.url}`;
    await Clipboard.setStringAsync(citation);
    setCopied(true);
    haptics.success();
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Verified Clinical Source"
      subtitle={active ? `Citation [${active.index}] of ${sources.length}` : undefined}
      footer={
        active ? (
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            {!(disableCaseNavigation && active.sourceType === 'guideline_bank') ? (
              <Button
                label={active.sourceType === 'guideline_bank' ? 'Open Case in App' : 'Open on PubMed'}
                icon={active.sourceType === 'guideline_bank' ? 'medical-outline' : 'open-outline'}
                size="sm"
                onPress={() => {
                  void handleOpenSource();
                }}
                style={{ flex: 1 }}
              />
            ) : null}
            <Button
              label={copied ? 'Copied' : 'Copy'}
              icon={copied ? 'checkmark' : 'copy-outline'}
              variant="outline"
              size="sm"
              fullWidth={disableCaseNavigation && active.sourceType === 'guideline_bank'}
              onPress={() => {
                void handleCopyCitation();
              }}
            />
          </View>
        ) : undefined
      }
    >
      {sources.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.md }}>
          <View style={{ flexDirection: 'row', gap: spacing.xs }}>
            {sources.map((src) => {
              const selected = active?.index === src.index;
              return (
                <Pressable
                  key={src.id}
                  onPress={() => {
                    haptics.select();
                    setCopied(false);
                    onSelectIndex(src.index);
                  }}
                  style={[
                    styles.tabPill,
                    {
                      backgroundColor: selected ? colors.primary : colors.surfaceAlt,
                      borderColor: selected ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <AppText
                    variant="caption"
                    color={selected ? colors.onPrimary : colors.textSecondary}
                    style={{ fontWeight: '700' }}
                  >
                    [{src.index}] {src.journal.slice(0, 18)}
                    {src.journal.length > 18 ? '…' : ''}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      ) : null}

      {active ? (
        <View style={{ gap: spacing.md, paddingBottom: spacing.lg }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            <Pill
              label={active.evidenceBadge}
              tone={active.sourceType === 'guideline_bank' ? 'accent' : 'success'}
              icon="shield-checkmark-outline"
            />
            {active.isHighImpactJournal ? <Pill label="High-Impact Journal" tone="gold" icon="star-outline" /> : null}
            <Pill label={active.year} tone="neutral" />
          </View>

          <AppText variant="subheading">{active.title}</AppText>

          <View style={[styles.metaBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
            <View style={styles.metaRow}>
              <Ionicons name="book-outline" size={14} color={colors.primary} />
              <AppText variant="smallStrong" style={{ flex: 1 }}>
                {active.journal} ({active.year})
              </AppText>
            </View>
            <View style={styles.metaRow}>
              <Ionicons name="people-outline" size={14} color={colors.textSecondary} />
              <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
                {active.authors}
              </AppText>
            </View>
            <View style={styles.metaRow}>
              <Ionicons name="finger-print-outline" size={14} color={colors.textMuted} />
              <AppText variant="caption" color={colors.textMuted} style={{ flex: 1 }}>
                {active.id}
                {active.doi ? ` · DOI: ${active.doi}` : ''}
              </AppText>
            </View>
          </View>

          <View>
            <AppText variant="label" color={colors.textSecondary} style={{ marginBottom: 6 }}>
              Verified Evidence Excerpt
            </AppText>
            <View style={[styles.excerptBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <AppText variant="small" color={colors.text}>
                {active.abstractExcerpt}
              </AppText>
            </View>
          </View>
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  tabPill: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  metaBox: {
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 6,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  excerptBox: {
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
