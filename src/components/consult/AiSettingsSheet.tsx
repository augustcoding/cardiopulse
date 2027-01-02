import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { AppText, Button, Chip, Pill, Sheet, TextField } from '@/components/ui';
import {
  AI_PROVIDERS,
  fetchProviderModels,
  getProviderMeta,
  type ProviderModelOption,
} from '@/engine/medicalChat';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import type { AiChatSettings, AiProvider } from '@/types/chat';
import { haptics } from '@/utils/haptics';

interface AiSettingsSheetProps {
  visible: boolean;
  settings: AiChatSettings;
  /** Optional provider to pre-select when opening (e.g. "gemini" from quick-connect CTA). */
  initialProvider?: AiProvider;
  onSave: (next: AiChatSettings) => void;
  onClose: () => void;
}

const ORDERED_PROVIDERS: readonly AiProvider[] = ['gemini', 'evidence_only', 'groq', 'openai', 'openrouter', 'custom'];

export function AiSettingsSheet({
  visible,
  settings,
  initialProvider,
  onSave,
  onClose,
}: AiSettingsSheetProps): React.JSX.Element {
  const { colors } = useTheme();
  const startingProvider = initialProvider ?? settings.provider;
  const [provider, setProvider] = useState<AiProvider>(startingProvider);
  const [apiKey, setApiKey] = useState(settings.apiKey);
  const [model, setModel] = useState(startingProvider === settings.provider ? settings.model : '');
  const [customEndpoint, setCustomEndpoint] = useState(settings.customEndpoint);
  // Visible by default when empty so Android long-press Paste works cleanly; toggleable anytime
  const [hideKey, setHideKey] = useState(settings.apiKey.trim().length > 0);
  const [pasteStatus, setPasteStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [modelFilter, setModelFilter] = useState('');
  const [liveModelsByProvider, setLiveModelsByProvider] = useState<
    Partial<Record<AiProvider, readonly ProviderModelOption[]>>
  >({});
  const [fetchingModels, setFetchingModels] = useState(false);
  const [fetchModelsError, setFetchModelsError] = useState<string | null>(null);
  const [customModelMode, setCustomModelMode] = useState(false);

  const activeMeta = getProviderMeta(provider);
  const orderedMetas = ORDERED_PROVIDERS.map((id) => AI_PROVIDERS.find((p) => p.id === id)!).filter(Boolean);

  const liveModels = liveModelsByProvider[provider];
  const hasLiveModels = Boolean(liveModels && liveModels.length > 0);
  const availableModels: readonly ProviderModelOption[] = useMemo(
    () => (liveModels && liveModels.length > 0 ? liveModels : activeMeta.models),
    [liveModels, activeMeta.models],
  );

  const effectiveModelId = model.trim().length > 0 ? model.trim() : activeMeta.defaultModel;
  const selectedOption = useMemo(
    () =>
      availableModels.find((m) => m.id === effectiveModelId) ??
      activeMeta.models.find((m) => m.id === effectiveModelId),
    [availableModels, activeMeta.models, effectiveModelId],
  );

  const filteredModels = useMemo(() => {
    const q = modelFilter.trim().toLowerCase();
    if (!q) return availableModels;
    return availableModels.filter(
      (m) =>
        m.id.toLowerCase().includes(q) ||
        m.label.toLowerCase().includes(q) ||
        (m.description?.toLowerCase().includes(q) ?? false) ||
        (m.badge?.toLowerCase().includes(q) ?? false),
    );
  }, [availableModels, modelFilter]);

  const canFetchLive =
    provider !== 'evidence_only' &&
    (provider === 'openrouter' ||
      (provider === 'custom' ? customEndpoint.trim().length > 0 : apiKey.trim().length > 0));

  const handlePasteKey = async (): Promise<void> => {
    try {
      const clip = (await Clipboard.getStringAsync()).trim();
      if (!clip) {
        setError('Your clipboard is empty. Copy your API key first, then tap Paste.');
        haptics.error();
        return;
      }
      setApiKey(clip);
      setHideKey(false);
      setError(null);
      setFetchModelsError(null);
      setPasteStatus('Pasted from clipboard!');
      haptics.success();
      setTimeout(() => setPasteStatus(null), 2200);
    } catch {
      setError('Could not read clipboard. Long-press inside the API key box to paste manually.');
      haptics.error();
    }
  };

  const handleFetchLiveModels = async (): Promise<void> => {
    if (fetchingModels || provider === 'evidence_only') return;
    haptics.tap();
    setFetchingModels(true);
    setFetchModelsError(null);
    const targetProvider = provider;

    try {
      const res = await fetchProviderModels({
        provider: targetProvider,
        apiKey,
        customEndpoint,
      });
      if (res.ok) {
        setLiveModelsByProvider((prev) => ({
          ...prev,
          [targetProvider]: res.models,
        }));
        setModelFilter('');
        setModelMenuOpen(true);
        haptics.success();
      } else {
        setFetchModelsError(res.error);
        setModelMenuOpen(true);
        haptics.error();
      }
    } finally {
      setFetchingModels(false);
    }
  };

  const handleSave = (): void => {
    if (provider === 'custom') {
      const ep = customEndpoint.trim();
      if (!/^https?:\/\/.+/i.test(ep)) {
        setError('Enter a valid https:// chat completions endpoint URL.');
        haptics.error();
        return;
      }
    }
    if (activeMeta.requiresKey && apiKey.trim().length === 0) {
      setError(`Paste your ${activeMeta.shortLabel} API key above, or select "Evidence Mode" for free zero-key lookup.`);
      haptics.error();
      return;
    }

    onSave({
      provider,
      apiKey: apiKey.trim(),
      model: model.trim(),
      customEndpoint: customEndpoint.trim(),
    });
    haptics.success();
    onClose();
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Pulse Consult Engine"
      subtitle="Grounded strictly in verified PubMed / Europe PMC sources"
      footer={<Button label="Save Engine Settings" icon="checkmark" onPress={handleSave} haptic={false} />}
    >
      <View style={{ gap: spacing.md, paddingBottom: spacing.xl }}>
        {/* Compact Provider Selector — keeps API key input immediately visible above the fold */}
        <View style={{ gap: spacing.xs }}>
          <AppText variant="label" color={colors.textSecondary}>
            Choose AI Provider
          </AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs + 2 }}>
            {orderedMetas.map((p) => (
              <Chip
                key={p.id}
                label={p.id === 'gemini' ? 'Google Gemini' : p.shortLabel}
                selected={p.id === provider}
                icon={p.id === 'evidence_only' ? 'shield-checkmark-outline' : 'sparkles-outline'}
                onPress={() => {
                  setProvider(p.id);
                  setModel(p.id === settings.provider ? settings.model : '');
                  setModelMenuOpen(false);
                  setModelFilter('');
                  setCustomModelMode(false);
                  setFetchModelsError(null);
                  setError(null);
                  setPasteStatus(null);
                }}
              />
            ))}
          </View>
          <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: 2 }}>
            {activeMeta.label} — {activeMeta.keyHint}
          </AppText>
        </View>

        {/* Direct API Key Entry with One-Tap Paste Button + Model Dropdown */}
        {provider !== 'evidence_only' ? (
          <View style={[styles.keyCard, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
            {provider === 'custom' ? (
              <TextField
                label="OpenAI-Compatible Endpoint URL"
                value={customEndpoint}
                onChangeText={(v) => {
                  setCustomEndpoint(v);
                  setError(null);
                  setFetchModelsError(null);
                }}
                placeholder="https://your-worker.workers.dev/v1/chat/completions"
                autoCapitalize="none"
                autoCorrect={false}
              />
            ) : null}

            <View>
              <View style={styles.fieldLabelRow}>
                <AppText variant="label" color={colors.textSecondary}>
                  {provider === 'gemini'
                    ? 'Gemini API Key'
                    : provider === 'custom'
                      ? 'API Key (Optional)'
                      : `${activeMeta.shortLabel} API Key`}
                </AppText>
                {provider === 'gemini' ? (
                  <Pressable
                    onPress={() => {
                      void Linking.openURL('https://aistudio.google.com/apikey');
                    }}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                  >
                    <AppText variant="caption" color={colors.primary} style={{ fontWeight: '700' }}>
                      Get free Gemini key
                    </AppText>
                    <Ionicons name="open-outline" size={13} color={colors.primary} />
                  </Pressable>
                ) : null}
              </View>

              <TextField
                value={apiKey}
                onChangeText={(v) => {
                  setApiKey(v);
                  setError(null);
                  setFetchModelsError(null);
                  setPasteStatus(null);
                }}
                placeholder={provider === 'gemini' ? 'Paste AIza... key here' : 'Paste API key here'}
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry={hideKey}
                selectTextOnFocus
              />

              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm }}>
                <Button
                  label="Paste from Clipboard"
                  icon="clipboard-outline"
                  variant="secondary"
                  size="sm"
                  onPress={() => {
                    void handlePasteKey();
                  }}
                  haptic={false}
                  style={{ flex: 1 }}
                />
                {apiKey.length > 0 ? (
                  <Button
                    label={hideKey ? 'Show' : 'Hide'}
                    icon={hideKey ? 'eye-outline' : 'eye-off-outline'}
                    variant="outline"
                    size="sm"
                    fullWidth={false}
                    onPress={() => setHideKey((h) => !h)}
                  />
                ) : null}
                {apiKey.length > 0 ? (
                  <Button
                    label="Clear"
                    variant="ghost"
                    size="sm"
                    fullWidth={false}
                    onPress={() => {
                      setApiKey('');
                      setHideKey(false);
                      setPasteStatus(null);
                      setFetchModelsError(null);
                    }}
                  />
                ) : null}
              </View>

              {pasteStatus ? (
                <AppText variant="caption" color={colors.success} style={{ marginTop: 6, fontWeight: '700' }}>
                  {pasteStatus} Tap &ldquo;Save Engine Settings&rdquo; below to activate.
                </AppText>
              ) : null}
            </View>

            {/* Model Dropdown Picker */}
            <View style={{ gap: 6 }}>
              <View style={styles.fieldLabelRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <AppText variant="label" color={colors.textSecondary}>
                    Model
                  </AppText>
                  {hasLiveModels && liveModels ? (
                    <Pill label={`Live (${liveModels.length})`} tone="success" />
                  ) : null}
                </View>

                <Pressable
                  onPress={() => {
                    void handleFetchLiveModels();
                  }}
                  disabled={fetchingModels}
                  hitSlop={6}
                  style={({ pressed }) => [
                    styles.fetchBtn,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                      opacity: pressed || fetchingModels ? 0.65 : 1,
                    },
                  ]}
                >
                  {fetchingModels ? (
                    <ActivityIndicator size="small" color={colors.primary} style={{ transform: [{ scale: 0.7 }] }} />
                  ) : (
                    <Ionicons
                      name={hasLiveModels ? 'refresh-outline' : 'cloud-download-outline'}
                      size={13}
                      color={colors.primary}
                    />
                  )}
                  <AppText variant="caption" color={colors.primary} style={{ fontWeight: '700' }}>
                    {fetchingModels ? 'Loading…' : hasLiveModels ? 'Refresh' : 'Fetch live models'}
                  </AppText>
                </Pressable>
              </View>

              {/* Dropdown Trigger */}
              <Pressable
                onPress={() => {
                  haptics.tap();
                  setModelMenuOpen((open) => !open);
                }}
                accessibilityRole="button"
                accessibilityLabel="Choose AI model"
                style={({ pressed }) => [
                  styles.dropdownTrigger,
                  {
                    backgroundColor: colors.inputBg,
                    borderColor: modelMenuOpen ? colors.primary : colors.border,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <View style={{ flex: 1, paddingRight: spacing.sm }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <AppText variant="smallStrong" color={colors.text} numberOfLines={1}>
                      {selectedOption?.label ?? effectiveModelId}
                    </AppText>
                    {selectedOption?.badge ? (
                      <Pill label={selectedOption.badge} tone={effectiveModelId === activeMeta.defaultModel ? 'primary' : 'neutral'} />
                    ) : !selectedOption ? (
                      <Pill label="Custom" tone="neutral" />
                    ) : null}
                  </View>
                  <AppText variant="caption" color={colors.textMuted} numberOfLines={1} style={{ marginTop: 2 }}>
                    {effectiveModelId}
                  </AppText>
                </View>
                <Ionicons
                  name={modelMenuOpen ? 'chevron-up' : 'chevron-down'}
                  size={18}
                  color={modelMenuOpen ? colors.primary : colors.textSecondary}
                />
              </Pressable>

              {/* Expandable Inline Dropdown Menu */}
              {modelMenuOpen ? (
                <View
                  style={[
                    styles.dropdownPanel,
                    { backgroundColor: colors.surface, borderColor: colors.borderStrong },
                  ]}
                >
                  {fetchModelsError ? (
                    <View
                      style={[
                        styles.dropdownBanner,
                        { backgroundColor: colors.dangerSoft, borderBottomColor: colors.border },
                      ]}
                    >
                      <Ionicons name="alert-circle-outline" size={14} color={colors.danger} />
                      <AppText variant="caption" color={colors.dangerText} style={{ flex: 1 }}>
                        {fetchModelsError} Showing preset models below.
                      </AppText>
                    </View>
                  ) : !hasLiveModels ? (
                    canFetchLive ? (
                      <Pressable
                        onPress={() => {
                          void handleFetchLiveModels();
                        }}
                        disabled={fetchingModels}
                        style={({ pressed }) => [
                          styles.dropdownBanner,
                          {
                            backgroundColor: colors.surfaceAlt,
                            borderBottomColor: colors.border,
                            opacity: pressed ? 0.78 : 1,
                          },
                        ]}
                      >
                        <Ionicons name="cloud-download-outline" size={14} color={colors.primary} />
                        <AppText variant="caption" color={colors.primary} style={{ flex: 1, fontWeight: '700' }}>
                          {fetchingModels ? 'Fetching models from provider…' : 'Load live models from your API key'}
                        </AppText>
                        <Ionicons name="arrow-forward" size={13} color={colors.primary} />
                      </Pressable>
                    ) : (
                      <View
                        style={[
                          styles.dropdownBanner,
                          { backgroundColor: colors.surfaceAlt, borderBottomColor: colors.border },
                        ]}
                      >
                        <Ionicons name="information-circle-outline" size={14} color={colors.textMuted} />
                        <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
                          Preset models · Paste API key above to fetch live list
                        </AppText>
                      </View>
                    )
                  ) : null}

                  {availableModels.length > 6 ? (
                    <View
                      style={[
                        styles.searchRow,
                        { backgroundColor: colors.inputBg, borderBottomColor: colors.border },
                      ]}
                    >
                      <Ionicons name="search-outline" size={15} color={colors.textMuted} />
                      <TextInput
                        value={modelFilter}
                        onChangeText={setModelFilter}
                        placeholder="Filter models…"
                        placeholderTextColor={colors.textMuted}
                        autoCapitalize="none"
                        autoCorrect={false}
                        style={[styles.searchInput, { color: colors.text }]}
                      />
                      {modelFilter.length > 0 ? (
                        <Pressable onPress={() => setModelFilter('')} hitSlop={8}>
                          <Ionicons name="close-circle" size={16} color={colors.textMuted} />
                        </Pressable>
                      ) : null}
                    </View>
                  ) : null}

                  <ScrollView
                    style={{ maxHeight: 240 }}
                    nestedScrollEnabled
                    keyboardShouldPersistTaps="handled"
                  >
                    {filteredModels.length === 0 ? (
                      <View style={{ padding: spacing.md, alignItems: 'center' }}>
                        <AppText variant="caption" color={colors.textMuted}>
                          No models match &ldquo;{modelFilter.trim()}&rdquo;.
                        </AppText>
                      </View>
                    ) : (
                      filteredModels.map((item, idx) => {
                        const isSelected = item.id === effectiveModelId;
                        return (
                          <Pressable
                            key={item.id}
                            onPress={() => {
                              setModel(item.id);
                              setCustomModelMode(false);
                              setModelMenuOpen(false);
                              setModelFilter('');
                              haptics.tap();
                            }}
                            style={({ pressed }) => [
                              styles.modelRow,
                              {
                                backgroundColor: isSelected
                                  ? colors.primarySoft
                                  : pressed
                                    ? colors.surfaceAlt
                                    : colors.surface,
                                borderTopColor: colors.border,
                                borderTopWidth: idx === 0 ? 0 : StyleSheet.hairlineWidth,
                              },
                            ]}
                          >
                            <View style={{ flex: 1, paddingRight: spacing.sm }}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                <AppText
                                  variant="smallStrong"
                                  color={isSelected ? colors.primarySoftText : colors.text}
                                  numberOfLines={1}
                                >
                                  {item.label}
                                </AppText>
                                {item.badge ? (
                                  <Pill
                                    label={item.badge}
                                    tone={isSelected ? 'primary' : 'neutral'}
                                  />
                                ) : null}
                              </View>
                              <AppText
                                variant="caption"
                                color={isSelected ? colors.primarySoftText : colors.textMuted}
                                numberOfLines={1}
                                style={{ marginTop: 1 }}
                              >
                                {item.id}
                              </AppText>
                              {item.description ? (
                                <AppText
                                  variant="caption"
                                  color={isSelected ? colors.primarySoftText : colors.textSecondary}
                                  numberOfLines={1}
                                  style={{ marginTop: 1, opacity: isSelected ? 0.85 : 1 }}
                                >
                                  {item.description}
                                </AppText>
                              ) : null}
                            </View>
                            {isSelected ? (
                              <Ionicons name="checkmark-circle" size={18} color={colors.primary} />
                            ) : null}
                          </Pressable>
                        );
                      })
                    )}
                  </ScrollView>

                  <Pressable
                    onPress={() => {
                      haptics.tap();
                      setCustomModelMode(true);
                      setModelMenuOpen(false);
                      setModelFilter('');
                    }}
                    style={({ pressed }) => [
                      styles.customRow,
                      {
                        borderTopColor: colors.border,
                        backgroundColor: pressed ? colors.surfaceAlt : colors.surface,
                      },
                    ]}
                  >
                    <Ionicons name="create-outline" size={15} color={colors.primary} />
                    <AppText variant="caption" color={colors.primary} style={{ fontWeight: '700' }}>
                      Enter custom model ID…
                    </AppText>
                  </Pressable>
                </View>
              ) : null}

              {customModelMode ? (
                <View style={{ gap: 6, marginTop: 4 }}>
                  <TextField
                    value={model}
                    onChangeText={setModel}
                    placeholder={activeMeta.defaultModel}
                    autoCapitalize="none"
                    autoCorrect={false}
                    hint={`Leave blank for default: ${activeMeta.defaultModel}`}
                  />
                  <Pressable
                    onPress={() => {
                      haptics.tap();
                      setCustomModelMode(false);
                      setModelMenuOpen(true);
                    }}
                    style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4 }}
                  >
                    <Ionicons name="list-outline" size={14} color={colors.primary} />
                    <AppText variant="caption" color={colors.primary} style={{ fontWeight: '700' }}>
                      Back to model list
                    </AppText>
                  </Pressable>
                </View>
              ) : null}
            </View>
          </View>
        ) : (
          <View style={[styles.guardCard, { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}>
            <Ionicons name="checkmark-circle" size={18} color={colors.primary} />
            <AppText variant="caption" color={colors.primarySoftText} style={{ flex: 1 }}>
              Verified Evidence Mode works right away with zero API key — searching PubMed & Europe PMC directly. Tap &ldquo;Google Gemini&rdquo; above anytime to paste a free Gemini API key for conversational cited answers.
            </AppText>
          </View>
        )}

        <View style={[styles.guardCard, { backgroundColor: colors.successSoft, borderColor: colors.success }]}>
          <Ionicons name="shield-checkmark" size={18} color={colors.success} />
          <AppText variant="caption" color={colors.successText} style={{ flex: 1 }}>
            Your API key is stored only on this device. Every answer retrieves verified peer-reviewed PubMed / Europe PMC literature first (preprints excluded).
          </AppText>
        </View>

        {error ? (
          <View style={[styles.errorBox, { backgroundColor: colors.dangerSoft, borderColor: colors.danger }]}>
            <AppText variant="caption" color={colors.dangerText}>
              {error}
            </AppText>
          </View>
        ) : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  keyCard: {
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    gap: spacing.md,
  },
  fieldLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
    gap: spacing.sm,
  },
  fetchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  dropdownTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  dropdownPanel: {
    borderRadius: radius.md,
    borderWidth: 1,
    overflow: 'hidden',
  },
  dropdownBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 4,
  },
  modelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  customRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  guardCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  errorBox: {
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
