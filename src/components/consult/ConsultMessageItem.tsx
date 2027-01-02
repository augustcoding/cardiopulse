import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { cardShadow, radius, spacing } from '@/theme/tokens';
import type { ChatMessage, EvidenceSource } from '@/types/chat';
import { haptics } from '@/utils/haptics';
import { CitationText } from './CitationText';

export interface ConsultMessageItemProps {
  message: ChatMessage;
  copied: boolean;
  onCopy: (message: ChatMessage) => void;
  onOpenSource: (sources: readonly EvidenceSource[], index: number) => void;
}

/**
 * Shared chat message renderer for both the standalone Pulse Consult tab and
 * the in-case Pulse Consult Companion drawer.
 */
export function ConsultMessageItem({
  message,
  copied,
  onCopy,
  onOpenSource,
}: ConsultMessageItemProps): React.JSX.Element {
  const { colors, isDark } = useTheme();

  if (message.role === 'user') {
    return (
      <View style={styles.userRow}>
        <View style={[styles.userBubble, { backgroundColor: colors.primary }]}>
          <AppText variant="body" color={colors.onPrimary}>
            {message.content}
          </AppText>
        </View>
      </View>
    );
  }

  const sources = message.sources ?? [];
  const isWarning = message.mode === 'no_evidence' || message.mode === 'error';

  return (
    <View style={styles.assistantRow}>
      <View
        style={[
          styles.assistantCard,
          { backgroundColor: colors.surface, borderColor: isWarning ? colors.warning : colors.border },
          isDark ? null : cardShadow,
        ]}
      >
        <View style={styles.msgHeader}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
            <Ionicons
              name={isWarning ? 'alert-circle' : 'shield-checkmark'}
              size={16}
              color={isWarning ? colors.warning : colors.success}
            />
            <AppText
              variant="caption"
              color={isWarning ? colors.warningText : colors.successText}
              style={{ fontWeight: '700', flex: 1 }}
              numberOfLines={1}
            >
              {message.providerLabel ?? 'Verified Medical Evidence'}
            </AppText>
          </View>
          <Pressable
            onPress={() => onCopy(message)}
            hitSlop={8}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
          >
            <Ionicons
              name={copied ? 'checkmark' : 'copy-outline'}
              size={14}
              color={copied ? colors.success : colors.textMuted}
            />
            <AppText variant="caption" color={copied ? colors.success : colors.textMuted}>
              {copied ? 'Copied' : 'Copy'}
            </AppText>
          </Pressable>
        </View>

        <CitationText
          text={message.content}
          maxCitation={sources.length}
          onPressCitation={(idx) => onOpenSource(sources, idx)}
        />

        {sources.length > 0 ? (
          <View style={[styles.sourcesSection, { borderTopColor: colors.border }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.xs }}>
              <AppText variant="label" color={colors.textSecondary}>
                Verified Sources ({sources.length})
              </AppText>
              <AppText variant="caption" color={colors.textMuted}>
                Tap to inspect & open PubMed
              </AppText>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={{ flexDirection: 'row', gap: spacing.xs + 2 }}>
                {sources.map((src) => (
                  <Pressable
                    key={src.id}
                    onPress={() => {
                      haptics.tap();
                      onOpenSource(sources, src.index);
                    }}
                    style={({ pressed }) => [
                      styles.sourceChip,
                      {
                        backgroundColor: colors.surfaceAlt,
                        borderColor: src.isHighImpactJournal ? colors.primary : colors.border,
                        opacity: pressed ? 0.78 : 1,
                      },
                    ]}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <View style={[styles.citeNumBadge, { backgroundColor: colors.primarySoft }]}>
                        <AppText variant="caption" color={colors.primarySoftText} style={{ fontWeight: '800', fontSize: 10 }}>
                          {src.index}
                        </AppText>
                      </View>
                      <AppText variant="caption" color={colors.text} style={{ fontWeight: '700', flex: 1 }} numberOfLines={1}>
                        {src.journal}
                      </AppText>
                      <AppText variant="caption" color={colors.textMuted}>
                        {src.year}
                      </AppText>
                    </View>
                    <AppText variant="caption" color={colors.textSecondary} numberOfLines={2} style={{ marginTop: 4 }}>
                      {src.title}
                    </AppText>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 5 }}>
                      <Ionicons
                        name={src.sourceType === 'guideline_bank' ? 'medical-outline' : 'link-outline'}
                        size={11}
                        color={colors.primary}
                      />
                      <AppText variant="caption" color={colors.primary} style={{ fontWeight: '700', fontSize: 10 }}>
                        {src.evidenceBadge}
                      </AppText>
                    </View>
                  </Pressable>
                ))}
              </View>
            </ScrollView>
          </View>
        ) : null}

        {message.verificationNote ? (
          <AppText variant="caption" color={colors.textMuted} style={{ marginTop: spacing.xs }}>
            {message.verificationNote}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

export function ConsultLoadingBubble({ status }: { status: string }): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={[styles.loadingCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <ActivityIndicator size="small" color={colors.primary} />
      <AppText variant="small" color={colors.textSecondary} style={{ marginLeft: spacing.sm, flex: 1 }}>
        {status}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  userRow: {
    alignItems: 'flex-end',
  },
  userBubble: {
    maxWidth: '84%',
    paddingHorizontal: spacing.md + 2,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.lg,
    borderBottomRightRadius: 4,
  },
  assistantRow: {
    alignItems: 'stretch',
  },
  assistantCard: {
    padding: spacing.md + 2,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  msgHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  sourcesSection: {
    marginTop: spacing.md,
    paddingTop: spacing.sm + 2,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  sourceChip: {
    width: 210,
    padding: spacing.sm + 2,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  citeNumBadge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  loadingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
