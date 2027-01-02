import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import React, { useMemo, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type TextInputInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AiSettingsSheet } from '@/components/consult/AiSettingsSheet';
import { ConsultComposer } from '@/components/consult/ConsultComposer';
import { ConsultLoadingBubble, ConsultMessageItem } from '@/components/consult/ConsultMessageItem';
import { SourceDetailSheet } from '@/components/consult/SourceDetailSheet';
import { AppText, IconBadge, IconButton, Pill } from '@/components/ui';
import { getCaseQuickPrompts } from '@/engine/caseConsult';
import { getProviderMeta, resolveModelName } from '@/engine/medicalChat';
import { useAppStore } from '@/store/useAppStore';
import { useTheme } from '@/theme/ThemeProvider';
import { cardShadow, radius, spacing } from '@/theme/tokens';
import type { CaseConsultContext, ChatMessage, EvidenceSource } from '@/types/chat';
import { haptics } from '@/utils/haptics';

export interface CaseConsultDrawerProps {
  visible: boolean;
  onClose: () => void;
  caseContext: CaseConsultContext;
  messages: readonly ChatMessage[];
  loading: boolean;
  loadingStatus: string;
  onSend: (text: string) => Promise<void>;
  onClear: () => void;
}

/**
 * Persistent Pulse Consult companion rendered as an in-window overlay bottom-sheet
 * (NOT a React Native <Modal>) so SourceDetailSheet and AiSettingsSheet stack cleanly
 * on Android without nested-modal bugs.
 */
export function CaseConsultDrawer({
  visible,
  onClose,
  caseContext,
  messages,
  loading,
  loadingStatus,
  onSend,
  onClear,
}: CaseConsultDrawerProps): React.JSX.Element | null {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const aiChatSettings = useAppStore((s) => s.settings.aiChat);
  const setAiChatSettings = useAppStore((s) => s.setAiChatSettings);

  const listRef = useRef<FlatList<ChatMessage>>(null);
  const inputRef = useRef<TextInputInstance>(null);
  const [draft, setDraft] = useState('');
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitialProvider, setSettingsInitialProvider] = useState<
    typeof aiChatSettings.provider | undefined
  >(undefined);

  const [activeSources, setActiveSources] = useState<readonly EvidenceSource[]>([]);
  const [activeSourceIndex, setActiveSourceIndex] = useState(1);
  const [sourceSheetOpen, setSourceSheetOpen] = useState(false);

  const providerMeta = useMemo(() => getProviderMeta(aiChatSettings.provider), [aiChatSettings.provider]);
  const isLlmActive =
    aiChatSettings.provider !== 'evidence_only' &&
    (aiChatSettings.provider === 'custom'
      ? aiChatSettings.customEndpoint.trim().length > 0
      : aiChatSettings.apiKey.trim().length > 0);

  const quickPrompts = useMemo(() => getCaseQuickPrompts(caseContext), [caseContext]);

  const orderedCount = caseContext.orderedResults.length;
  const hiddenImageCount = useMemo(
    () => caseContext.orderedResults.filter((r) => r.awaitingImageInterpretation).length,
    [caseContext.orderedResults],
  );

  if (!visible) return null;

  const isReview = caseContext.stage === 'review';

  const openEngineSettings = (preferredProvider?: typeof aiChatSettings.provider): void => {
    haptics.tap();
    setSettingsInitialProvider(preferredProvider);
    setSettingsOpen(true);
  };

  const openSource = (sources: readonly EvidenceSource[], index: number): void => {
    setActiveSources(sources);
    setActiveSourceIndex(index);
    setSourceSheetOpen(true);
  };

  const handleSend = async (overrideText?: string): Promise<void> => {
    const text = (overrideText ?? draft).trim();
    if (!text || loading) return;
    if (!overrideText) setDraft('');
    setTimeout(() => {
      listRef.current?.scrollToEnd({ animated: true });
    }, 80);
    await onSend(text);
    setTimeout(() => {
      listRef.current?.scrollToEnd({ animated: true });
    }, 100);
  };

  const handleCopyMessage = async (msg: ChatMessage): Promise<void> => {
    const refs =
      msg.sources && msg.sources.length > 0
        ? `\n\nSources:\n${msg.sources.map((s) => `[${s.index}] ${s.title} — ${s.journal} (${s.year}). ${s.url}`).join('\n')}`
        : '';
    await Clipboard.setStringAsync(`${msg.content}${refs}`);
    setCopiedMsgId(msg.id);
    haptics.success();
    setTimeout(() => setCopiedMsgId((curr) => (curr === msg.id ? null : curr)), 1800);
  };

  const handleClearConfirm = (): void => {
    if (messages.length === 0) return;
    Alert.alert('Clear this case chat?', 'Starts a fresh Pulse Consult thread for this case.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear Chat',
        style: 'destructive',
        onPress: () => {
          haptics.tap();
          onClear();
        },
      },
    ]);
  };

  const handleDefineTermShortcut = (): void => {
    haptics.tap();
    setDraft('Explain the medical term: ');
    setTimeout(() => {
      inputRef.current?.focus();
    }, 60);
  };

  const syncSummary = isReview
    ? 'Step 5/5 · Review · Full case debrief & guidelines unlocked'
    : `Step ${caseContext.step}/5 · ${caseContext.stepName} · ${
        orderedCount > 0 ? `${orderedCount} ${orderedCount === 1 ? 'result' : 'results'} synced` : 'Chart synced'
      }${hiddenImageCount > 0 ? ` · ${hiddenImageCount} image report${hiddenImageCount === 1 ? '' : 's'} hidden` : ''} · No spoilers`;

  return (
    <View style={[styles.overlayRoot, { zIndex: 40 }]}>
      <Pressable
        style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}
        onPress={() => {
          haptics.tap();
          onClose();
        }}
        accessibilityLabel="Close Pulse Consult drawer"
      />

      <View style={[styles.spacerTop, { height: insets.top + spacing.md }]} pointerEvents="none" />

      <View style={[styles.sheet, { backgroundColor: colors.bg, borderColor: colors.border }]}>
        <View style={[styles.handle, { backgroundColor: colors.borderStrong }]} />

        {/* Header */}
        <View style={[styles.header, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, minWidth: 0 }}>
            <IconBadge
              name={isReview ? 'shield-checkmark' : 'chatbubble-ellipses-outline'}
              size={36}
              iconSize={18}
              color={isReview ? colors.success : colors.primary}
              soft={isReview ? colors.successSoft : colors.primarySoft}
            />
            <View style={{ marginLeft: spacing.sm + 2, flex: 1, minWidth: 0 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <AppText variant="subheading" numberOfLines={1}>
                  Pulse Consult
                </AppText>
                <Pill
                  label={isReview ? 'Case Debrief' : 'No-Spoiler Tutor'}
                  tone={isReview ? 'success' : 'primary'}
                />
              </View>
              <Pressable
                onPress={() => openEngineSettings()}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}
              >
                <AppText variant="caption" color={colors.textSecondary} numberOfLines={1} style={{ flexShrink: 1 }}>
                  {isLlmActive
                    ? `${providerMeta.shortLabel} (${resolveModelName(aiChatSettings)})`
                    : 'Evidence Mode · Tap to paste Gemini API key'}
                </AppText>
                <Ionicons name="chevron-down" size={12} color={colors.textMuted} />
              </Pressable>
            </View>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: spacing.xs }}>
            {!isLlmActive ? (
              <Pressable
                onPress={() => openEngineSettings('gemini')}
                style={({ pressed }) => [
                  styles.apiKeyBtn,
                  {
                    backgroundColor: colors.primarySoft,
                    borderColor: colors.primary,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Ionicons name="key-outline" size={12} color={colors.primarySoftText} />
                <AppText variant="caption" color={colors.primarySoftText} style={{ fontWeight: '700', marginLeft: 3 }}>
                  Key
                </AppText>
              </Pressable>
            ) : null}
            {messages.length > 0 ? (
              <IconButton
                name="create-outline"
                onPress={handleClearConfirm}
                accessibilityLabel="Clear case chat"
                size={32}
                iconSize={17}
                color={colors.textSecondary}
              />
            ) : null}
            <IconButton
              name="options-outline"
              onPress={() => openEngineSettings()}
              accessibilityLabel="Configure AI provider"
              size={32}
              iconSize={17}
              color={colors.textSecondary}
            />
            <IconButton
              name="close"
              onPress={onClose}
              accessibilityLabel="Close Pulse Consult"
              size={32}
              iconSize={19}
              color={colors.text}
            />
          </View>
        </View>

        {/* Live Step-Sync Banner */}
        <View
          style={[
            styles.syncBanner,
            {
              backgroundColor: isReview ? colors.successSoft : colors.primarySoft,
              borderBottomColor: colors.border,
            },
          ]}
        >
          <Ionicons
            name={isReview ? 'checkmark-circle-outline' : 'eye-off-outline'}
            size={14}
            color={isReview ? colors.successText : colors.primarySoftText}
          />
          <AppText
            variant="caption"
            color={isReview ? colors.successText : colors.primarySoftText}
            style={{ fontWeight: '700', flex: 1 }}
            numberOfLines={2}
          >
            {syncSummary}
          </AppText>
        </View>

        {/* Body + Composer */}
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={0}
        >
          {messages.length === 0 ? (
            <ScrollView
              contentContainerStyle={styles.emptyContainer}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View
                style={[
                  styles.introCard,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                  isDark ? null : cardShadow,
                ]}
              >
                <AppText variant="bodyStrong">
                  {isReview ? 'Debrief this case with verified sources' : 'Ask freely without spoilers'}
                </AppText>
                <AppText variant="small" color={colors.textSecondary} style={{ marginTop: 4 }}>
                  {isReview
                    ? 'Ask about the confirmed diagnosis, why options scored the way they did, or deeper PubMed & Europe PMC guidelines.'
                    : 'Look up unfamiliar terms, explore abnormal findings, or brainstorm ideas. Only chart data and revealed results unlocked so far are shared.'}
                </AppText>

                <Pressable
                  onPress={handleDefineTermShortcut}
                  style={({ pressed }) => [
                    styles.defineBtn,
                    {
                      backgroundColor: colors.surfaceAlt,
                      borderColor: colors.border,
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <Ionicons name="search-outline" size={15} color={colors.primary} />
                  <AppText variant="smallStrong" color={colors.primary} style={{ marginLeft: 6, flex: 1 }}>
                    Define an unfamiliar term…
                  </AppText>
                  <Ionicons name="arrow-forward" size={14} color={colors.primary} />
                </Pressable>
              </View>

              {!isLlmActive ? (
                <Pressable
                  onPress={() => openEngineSettings('gemini')}
                  style={({ pressed }) => [
                    styles.upgradeHint,
                    {
                      backgroundColor: colors.accentSoft,
                      borderColor: colors.accent,
                      opacity: pressed ? 0.82 : 1,
                    },
                  ]}
                >
                  <IconBadge name="key-outline" size={32} iconSize={16} color={colors.accent} soft={colors.surface} />
                  <View style={{ flex: 1, marginLeft: spacing.sm + 2 }}>
                    <AppText variant="smallStrong" color={colors.accentText}>
                      Paste Gemini API Key for Socratic coaching
                    </AppText>
                    <AppText variant="caption" color={colors.accentText} style={{ marginTop: 2 }}>
                      Free Evidence Mode is active right now for PubMed term & concept lookups. Add a Gemini key for conversational brainstorming.
                    </AppText>
                  </View>
                  <Ionicons name="chevron-forward" size={15} color={colors.accent} />
                </Pressable>
              ) : null}

              <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
                <AppText variant="label" color={colors.textSecondary}>
                  {isReview ? 'Debrief Ideas' : `Prompts for Step ${caseContext.step}: ${caseContext.stepName}`}
                </AppText>
                {quickPrompts.map((item) => (
                  <Pressable
                    key={item.tag}
                    onPress={() => {
                      void handleSend(item.prompt);
                    }}
                    style={({ pressed }) => [
                      styles.promptCard,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.border,
                        opacity: pressed ? 0.8 : 1,
                      },
                      isDark ? null : cardShadow,
                    ]}
                  >
                    <IconBadge
                      name={item.icon}
                      size={32}
                      iconSize={16}
                      color={isReview ? colors.success : colors.primary}
                      soft={isReview ? colors.successSoft : colors.primarySoft}
                    />
                    <View style={{ flex: 1, marginLeft: spacing.sm + 2 }}>
                      <AppText
                        variant="caption"
                        color={isReview ? colors.successText : colors.primary}
                        style={{ fontWeight: '700' }}
                      >
                        {item.tag}
                      </AppText>
                      <AppText variant="smallStrong" style={{ marginTop: 1 }}>
                        {item.prompt}
                      </AppText>
                    </View>
                    <Ionicons name="arrow-forward" size={15} color={colors.textMuted} />
                  </Pressable>
                ))}
              </View>
            </ScrollView>
          ) : (
            <FlatList
              ref={listRef}
              data={messages}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => (
                <ConsultMessageItem
                  message={item}
                  copied={copiedMsgId === item.id}
                  onCopy={(msg) => {
                    void handleCopyMessage(msg);
                  }}
                  onOpenSource={openSource}
                />
              )}
              contentContainerStyle={styles.listContent}
              keyboardShouldPersistTaps="handled"
              onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
              ListFooterComponent={loading ? <ConsultLoadingBubble status={loadingStatus} /> : undefined}
            />
          )}

          <ConsultComposer
            inputRef={inputRef}
            value={draft}
            onChangeText={setDraft}
            onSend={() => {
              void handleSend();
            }}
            loading={loading}
            placeholder="Ask about a term, result, or brainstorm ideas…"
            disclaimer="Verified PubMed / Europe PMC · Follows you across all case steps"
            bottomPadding={insets.bottom}
          />
        </KeyboardAvoidingView>
      </View>

      <SourceDetailSheet
        visible={sourceSheetOpen}
        sources={activeSources}
        activeIndex={activeSourceIndex}
        onSelectIndex={setActiveSourceIndex}
        onClose={() => setSourceSheetOpen(false)}
        disableCaseNavigation
      />

      <AiSettingsSheet
        key={`${settingsOpen ? 'open' : 'closed'}-${settingsInitialProvider ?? 'default'}`}
        visible={settingsOpen}
        settings={aiChatSettings}
        initialProvider={settingsInitialProvider}
        onSave={setAiChatSettings}
        onClose={() => setSettingsOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  overlayRoot: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'flex-end',
  },
  spacerTop: {
    flexShrink: 0,
  },
  sheet: {
    flex: 1,
    borderTopLeftRadius: radius.xl + 4,
    borderTopRightRadius: radius.xl + 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  apiKeyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    height: 28,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  syncBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  emptyContainer: {
    padding: spacing.md,
    paddingBottom: spacing.xl,
  },
  introCard: {
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  defineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  upgradeHint: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: spacing.md,
  },
  promptCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  listContent: {
    padding: spacing.md,
    gap: spacing.md,
    paddingBottom: spacing.lg,
  },
});
