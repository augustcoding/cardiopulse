import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import React, { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { AppText, Button, Chip, Sheet, TextField } from '@/components/ui';
import { AI_PROVIDERS, getProviderMeta } from '@/engine/medicalChat';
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
  const [provider, setProvider] = useState<AiProvider>(initialProvider ?? settings.provider);
  const [apiKey, setApiKey] = useState(settings.apiKey);
  const [model, setModel] = useState(settings.model);
  const [customEndpoint, setCustomEndpoint] = useState(settings.customEndpoint);
  // Visible by default when empty so Android long-press Paste works cleanly; toggleable anytime
  const [hideKey, setHideKey] = useState(settings.apiKey.trim().length > 0);
  const [pasteStatus, setPasteStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeMeta = getProviderMeta(provider);
  const orderedMetas = ORDERED_PROVIDERS.map((id) => AI_PROVIDERS.find((p) => p.id === id)!).filter(Boolean);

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
      setPasteStatus('Pasted from clipboard!');
      haptics.success();
      setTimeout(() => setPasteStatus(null), 2200);
    } catch {
      setError('Could not read clipboard. Long-press inside the API key box to paste manually.');
      haptics.error();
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

        {/* Direct API Key Entry with One-Tap Paste Button */}
        {provider !== 'evidence_only' ? (
          <View style={[styles.keyCard, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
            {provider === 'custom' ? (
              <TextField
                label="OpenAI-Compatible Endpoint URL"
                value={customEndpoint}
                onChangeText={(v) => {
                  setCustomEndpoint(v);
                  setError(null);
                }}
                placeholder="https://your-worker.workers.dev/v1/chat/completions"
                autoCapitalize="none"
                autoCorrect={false}
              />
            ) : null}

            <View>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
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

            <TextField
              label="Model Override (Optional)"
              value={model}
              onChangeText={setModel}
              placeholder={activeMeta.defaultModel}
              autoCapitalize="none"
              autoCorrect={false}
              hint={`Leave blank for default: ${activeMeta.defaultModel}`}
            />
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
