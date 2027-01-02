import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AiSettingsSheet } from '@/components/consult/AiSettingsSheet';
import { CitationText } from '@/components/consult/CitationText';
import { SourceDetailSheet } from '@/components/consult/SourceDetailSheet';
import { AppText, Card, IconBadge, IconButton, Pill } from '@/components/ui';
import { askMedicalAssistant, getProviderMeta, resolveModelName } from '@/engine/medicalChat';
import { useAllCases, useAppStore } from '@/store/useAppStore';
import { useTheme } from '@/theme/ThemeProvider';
import { cardShadow, radius, spacing } from '@/theme/tokens';
import type { ChatMessage, EvidenceSource } from '@/types/chat';
import { haptics } from '@/utils/haptics';

const STARTER_PROMPTS = [
  {
    icon: 'water-outline' as const,
    tag: 'Endocrinology',
    prompt: 'What are the 2024 ADA/EASD diagnostic criteria and insulin/fluid management for HHS?',
  },
  {
    icon: 'pulse-outline' as const,
    tag: 'Emergency',
    prompt: 'First-line management and calcium gluconate dosing for severe hyperkalaemia with ECG changes?',
  },
  {
    icon: 'heart-outline' as const,
    tag: 'Cardiology',
    prompt: 'First-line anticoagulation and thrombolysis indications in acute pulmonary embolism?',
  },
  {
    icon: 'medkit-outline' as const,
    tag: 'Infectious Disease',
    prompt: 'Surviving Sepsis Campaign first-hour bundle for septic shock and empiric antimicrobials?',
  },
] as const;

function createChatId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
}

export default function ConsultScreen(): React.JSX.Element {
  const { colors, isDark } = useTheme();
  const allCases = useAllCases();
  const chatMessages = useAppStore((s) => s.chatMessages);
  const aiChatSettings = useAppStore((s) => s.settings.aiChat);
  const setAiChatSettings = useAppStore((s) => s.setAiChatSettings);
  const appendChatMessages = useAppStore((s) => s.appendChatMessages);
  const clearChatMessages = useAppStore((s) => s.clearChatMessages);

  const listRef = useRef<FlatList<ChatMessage>>(null);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingStatus, setLoadingStatus] = useState('Searching PubMed & Europe PMC…');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitialProvider, setSettingsInitialProvider] = useState<typeof aiChatSettings.provider | undefined>(undefined);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  const [activeSources, setActiveSources] = useState<readonly EvidenceSource[]>([]);
  const [activeSourceIndex, setActiveSourceIndex] = useState(1);
  const [sourceSheetOpen, setSourceSheetOpen] = useState(false);

  const providerMeta = useMemo(() => getProviderMeta(aiChatSettings.provider), [aiChatSettings.provider]);
  const isLlmActive =
    aiChatSettings.provider !== 'evidence_only' &&
    (aiChatSettings.provider === 'custom'
      ? aiChatSettings.customEndpoint.trim().length > 0
      : aiChatSettings.apiKey.trim().length > 0);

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

    haptics.press();
    if (!overrideText) setDraft('');

    const userMsg: ChatMessage = {
      id: createChatId('user'),
      role: 'user',
      content: text,
      createdAt: new Date().toISOString(),
    };

    const historyBefore = chatMessages;
    appendChatMessages([userMsg]);
    setLoading(true);
    setLoadingStatus('Searching PubMed & Europe PMC…');

    setTimeout(() => {
      listRef.current?.scrollToEnd({ animated: true });
    }, 80);

    try {
      const assistantMsg = await askMedicalAssistant({
        question: text,
        history: historyBefore,
        allCases,
        settings: aiChatSettings,
        onStatus: setLoadingStatus,
      });
      appendChatMessages([assistantMsg]);
      if (assistantMsg.mode === 'no_evidence' || assistantMsg.mode === 'error') {
        haptics.tap();
      } else {
        haptics.success();
      }
    } catch {
      appendChatMessages([
        {
          id: createChatId('err'),
          role: 'assistant',
          createdAt: new Date().toISOString(),
          mode: 'error',
          providerLabel: 'Verified Source Guard',
          sources: [],
          content:
            '**Could Not Complete Evidence Lookup**\n\nAn unexpected error occurred while contacting verified medical literature services. Please check your connection and try again.',
        },
      ]);
      haptics.error();
    } finally {
      setLoading(false);
      setTimeout(() => {
        listRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  };

  const handleClearChat = (): void => {
    if (chatMessages.length === 0) return;
    Alert.alert('Start a new consult?', 'This clears the current conversation history from this device.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'New Consult',
        style: 'destructive',
        onPress: () => {
          haptics.tap();
          clearChatMessages();
        },
      },
    ]);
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

  const renderMessage = ({ item }: { item: ChatMessage }): React.JSX.Element => {
    if (item.role === 'user') {
      return (
        <View style={styles.userRow}>
          <View style={[styles.userBubble, { backgroundColor: colors.primary }]}>
            <AppText variant="body" color={colors.onPrimary}>
              {item.content}
            </AppText>
          </View>
        </View>
      );
    }

    const sources = item.sources ?? [];
    const isWarning = item.mode === 'no_evidence' || item.mode === 'error';

    return (
      <View style={styles.assistantRow}>
        <View
          style={[
            styles.assistantCard,
            { backgroundColor: colors.surface, borderColor: isWarning ? colors.warning : colors.border },
            isDark ? null : cardShadow,
          ]}
        >
          {/* Verification Header */}
          <View style={styles.msgHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
              <Ionicons
                name={isWarning ? 'alert-circle' : 'shield-checkmark'}
                size={16}
                color={isWarning ? colors.warning : colors.success}
              />
              <AppText variant="caption" color={isWarning ? colors.warningText : colors.successText} style={{ fontWeight: '700', flex: 1 }} numberOfLines={1}>
                {item.providerLabel ?? 'Verified Medical Evidence'}
              </AppText>
            </View>
            <Pressable
              onPress={() => {
                void handleCopyMessage(item);
              }}
              hitSlop={8}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
            >
              <Ionicons
                name={copiedMsgId === item.id ? 'checkmark' : 'copy-outline'}
                size={14}
                color={copiedMsgId === item.id ? colors.success : colors.textMuted}
              />
              <AppText variant="caption" color={copiedMsgId === item.id ? colors.success : colors.textMuted}>
                {copiedMsgId === item.id ? 'Copied' : 'Copy'}
              </AppText>
            </Pressable>
          </View>

          {/* Body with clickable inline citations */}
          <CitationText
            text={item.content}
            maxCitation={sources.length}
            onPressCitation={(idx) => openSource(sources, idx)}
          />

          {/* Interactive Verified Source Cards Strip */}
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
                        openSource(sources, src.index);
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

          {item.verificationNote ? (
            <AppText variant="caption" color={colors.textMuted} style={{ marginTop: spacing.xs }}>
              {item.verificationNote}
            </AppText>
          ) : null}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: colors.border, backgroundColor: colors.surface }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
          <IconBadge name="shield-checkmark" size={38} iconSize={20} color={colors.primary} soft={colors.primarySoft} />
          <View style={{ marginLeft: spacing.sm + 2, flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <AppText variant="subheading">Pulse Consult</AppText>
              <Pill label="Verified Only" tone="success" />
            </View>
            <Pressable
              onPress={() => openEngineSettings()}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}
            >
              <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
                {isLlmActive ? `${providerMeta.shortLabel} (${resolveModelName(aiChatSettings)})` : 'Evidence Mode · Tap to paste Gemini API key'}
              </AppText>
              <Ionicons name="chevron-down" size={12} color={colors.textMuted} />
            </Pressable>
          </View>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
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
              <Ionicons name="key-outline" size={13} color={colors.primarySoftText} />
              <AppText variant="caption" color={colors.primarySoftText} style={{ fontWeight: '700', marginLeft: 4 }}>
                API Key
              </AppText>
            </Pressable>
          ) : null}
          {chatMessages.length > 0 ? (
            <IconButton
              name="create-outline"
              onPress={handleClearChat}
              accessibilityLabel="New consult"
              size={34}
              iconSize={18}
              color={colors.textSecondary}
            />
          ) : null}
          <IconButton
            name="options-outline"
            onPress={() => openEngineSettings()}
            accessibilityLabel="Configure AI provider"
            size={34}
            iconSize={18}
            color={colors.textSecondary}
          />
        </View>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={0}
      >
        {chatMessages.length === 0 ? (
          <ScrollView contentContainerStyle={styles.emptyContainer} keyboardShouldPersistTaps="handled">
            <Card style={{ alignItems: 'center', paddingVertical: spacing.xl }}>
              <IconBadge name="library-outline" size={52} iconSize={26} color={colors.primary} soft={colors.primarySoft} />
              <AppText variant="heading" align="center" style={{ marginTop: spacing.md }}>
                Pulse Consult
              </AppText>
              <AppText variant="small" color={colors.textSecondary} align="center" style={{ marginTop: spacing.xs, maxWidth: 320 }}>
                Ask any clinical question. Every response is strictly grounded in live peer-reviewed PubMed & Europe PMC literature (preprints excluded) with clickable inline citations.
              </AppText>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginTop: spacing.md }}>
                <Pill label="PubMed / MEDLINE" tone="primary" icon="checkmark-circle-outline" />
                <Pill label="Europe PMC" tone="primary" icon="checkmark-circle-outline" />
                <Pill label="Inline Citations [1]" tone="success" icon="link-outline" />
              </View>
            </Card>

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
                <IconBadge name="key-outline" size={34} iconSize={17} color={colors.accent} soft={colors.surface} />
                <View style={{ flex: 1, marginLeft: spacing.sm + 2 }}>
                  <AppText variant="smallStrong" color={colors.accentText}>
                    Paste your Gemini API Key
                  </AppText>
                  <AppText variant="caption" color={colors.accentText} style={{ marginTop: 2 }}>
                    Tap here to paste a free Google Gemini key (with one-tap Paste) for conversational cited answers, or ask now in free Evidence Mode.
                  </AppText>
                </View>
                <Ionicons name="chevron-forward" size={16} color={colors.accent} />
              </Pressable>
            ) : null}

            <View style={{ marginTop: spacing.lg, gap: spacing.sm }}>
              <AppText variant="label" color={colors.textSecondary}>
                Try a Clinical Question
              </AppText>
              {STARTER_PROMPTS.map((item) => (
                <Pressable
                  key={item.tag}
                  onPress={() => {
                    void handleSend(item.prompt);
                  }}
                  style={({ pressed }) => [
                    styles.starterCard,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                      opacity: pressed ? 0.8 : 1,
                    },
                    isDark ? null : cardShadow,
                  ]}
                >
                  <IconBadge name={item.icon} size={34} iconSize={17} color={colors.primary} soft={colors.primarySoft} />
                  <View style={{ flex: 1, marginLeft: spacing.sm + 2 }}>
                    <AppText variant="caption" color={colors.primary} style={{ fontWeight: '700' }}>
                      {item.tag}
                    </AppText>
                    <AppText variant="smallStrong" style={{ marginTop: 1 }}>
                      {item.prompt}
                    </AppText>
                  </View>
                  <Ionicons name="arrow-forward" size={16} color={colors.textMuted} />
                </Pressable>
              ))}
            </View>
          </ScrollView>
        ) : (
          <FlatList
            ref={listRef}
            data={chatMessages}
            keyExtractor={(item) => item.id}
            renderItem={renderMessage}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
            onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
            ListFooterComponent={
              loading ? (
                <View style={[styles.loadingCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <ActivityIndicator size="small" color={colors.primary} />
                  <AppText variant="small" color={colors.textSecondary} style={{ marginLeft: spacing.sm, flex: 1 }}>
                    {loadingStatus}
                  </AppText>
                </View>
              ) : undefined
            }
          />
        )}

        {/* Composer */}
        <View style={[styles.composerWrap, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
          <View style={[styles.inputBox, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder="Ask a clinical question (guideline, workup, dosing)…"
              placeholderTextColor={colors.textMuted}
              multiline
              maxLength={800}
              editable={!loading}
              style={[styles.composerInput, { color: colors.text }]}
              onSubmitEditing={() => {
                if (Platform.OS === 'web') void handleSend();
              }}
            />
            <Pressable
              onPress={() => {
                void handleSend();
              }}
              disabled={loading || draft.trim().length === 0}
              accessibilityRole="button"
              accessibilityLabel="Send clinical question"
              style={({ pressed }) => [
                styles.sendBtn,
                {
                  backgroundColor: loading || draft.trim().length === 0 ? colors.surfaceAlt : colors.primary,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <Ionicons
                name="arrow-up"
                size={19}
                color={loading || draft.trim().length === 0 ? colors.textMuted : colors.onPrimary}
              />
            </Pressable>
          </View>
          <AppText variant="caption" color={colors.textMuted} align="center" style={{ marginTop: 4, fontSize: 10 }}>
            Educational decision support grounded in PubMed / Europe PMC — verify sources before bedside care.
          </AppText>
        </View>
      </KeyboardAvoidingView>

      <SourceDetailSheet
        visible={sourceSheetOpen}
        sources={activeSources}
        activeIndex={activeSourceIndex}
        onSelectIndex={setActiveSourceIndex}
        onClose={() => setSourceSheetOpen(false)}
      />

      <AiSettingsSheet
        key={`${settingsOpen ? 'open' : 'closed'}-${settingsInitialProvider ?? 'default'}`}
        visible={settingsOpen}
        settings={aiChatSettings}
        initialProvider={settingsInitialProvider}
        onSave={setAiChatSettings}
        onClose={() => setSettingsOpen(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  apiKeyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm + 2,
    height: 30,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  emptyContainer: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  starterCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  upgradeHint: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: spacing.lg,
  },
  listContent: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xl,
  },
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
  composerWrap: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderRadius: radius.xl,
    borderWidth: 1,
    paddingLeft: spacing.md,
    paddingRight: 6,
    paddingVertical: 6,
    gap: spacing.sm,
  },
  composerInput: {
    flex: 1,
    fontSize: 15,
    maxHeight: 110,
    paddingVertical: 6,
  },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
