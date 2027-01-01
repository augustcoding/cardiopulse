import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { AppText, Button, Pill, Sheet, TextField } from '@/components/ui';
import { AI_PROVIDERS, getProviderMeta } from '@/engine/medicalChat';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import type { AiChatSettings, AiProvider } from '@/types/chat';
import { haptics } from '@/utils/haptics';

interface AiSettingsSheetProps {
  visible: boolean;
  settings: AiChatSettings;
  onSave: (next: AiChatSettings) => void;
  onClose: () => void;
}

export function AiSettingsSheet({ visible, settings, onSave, onClose }: AiSettingsSheetProps): React.JSX.Element {
  const { colors } = useTheme();
  const [provider, setProvider] = useState<AiProvider>(settings.provider);
  const [apiKey, setApiKey] = useState(settings.apiKey);
  const [model, setModel] = useState(settings.model);
  const [customEndpoint, setCustomEndpoint] = useState(settings.customEndpoint);
  const [showKey, setShowKey] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeMeta = getProviderMeta(provider);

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
      setError(`Enter your ${activeMeta.shortLabel} API key, or choose "Verified Evidence Mode" for free zero-key lookup.`);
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
      title="Clinical Consult Engine"
      subtitle="All modes strictly retrieve and cite peer-reviewed PubMed / Europe PMC sources"
      footer={<Button label="Save Engine Settings" icon="checkmark" onPress={handleSave} haptic={false} />}
    >
      <View style={{ gap: spacing.md, paddingBottom: spacing.xl }}>
        <View style={[styles.guardCard, { backgroundColor: colors.successSoft, borderColor: colors.success }]}>
          <Ionicons name="shield-checkmark" size={18} color={colors.success} />
          <AppText variant="caption" color={colors.successText} style={{ flex: 1 }}>
            Every query first searches verified PubMed / Europe PMC peer-reviewed literature (preprints excluded) plus your verified case bank. API keys stay strictly on this device.
          </AppText>
        </View>

        <View style={{ gap: spacing.xs }}>
          <AppText variant="label" color={colors.textSecondary}>
            Synthesis Provider
          </AppText>
          {AI_PROVIDERS.map((p) => {
            const selected = p.id === provider;
            return (
              <Pressable
                key={p.id}
                onPress={() => {
                  haptics.select();
                  setProvider(p.id);
                  setError(null);
                }}
                style={[
                  styles.providerRow,
                  {
                    backgroundColor: selected ? colors.primarySoft : colors.surface,
                    borderColor: selected ? colors.primary : colors.border,
                  },
                ]}
              >
                <Ionicons
                  name={selected ? 'radio-button-on' : 'radio-button-off'}
                  size={19}
                  color={selected ? colors.primary : colors.textMuted}
                />
                <View style={{ flex: 1, marginLeft: spacing.sm }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <AppText variant="smallStrong" color={selected ? colors.primarySoftText : colors.text}>
                      {p.label}
                    </AppText>
                    {p.id === 'evidence_only' ? <Pill label="Free" tone="success" /> : null}
                  </View>
                  <AppText variant="caption" color={selected ? colors.primarySoftText : colors.textSecondary} style={{ marginTop: 2 }}>
                    {p.keyHint}
                  </AppText>
                </View>
              </Pressable>
            );
          })}
        </View>

        {provider !== 'evidence_only' ? (
          <View style={{ gap: spacing.md }}>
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
              <TextField
                label={provider === 'custom' ? 'API Key (Optional)' : `${activeMeta.shortLabel} API Key`}
                value={apiKey}
                onChangeText={(v) => {
                  setApiKey(v);
                  setError(null);
                }}
                placeholder={provider === 'gemini' ? 'AIza...' : 'sk-...'}
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry={!showKey}
                hint={activeMeta.keyHint}
              />
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 }}>
                <Pressable
                  onPress={() => setShowKey((s) => !s)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4 }}
                >
                  <Ionicons name={showKey ? 'eye-off-outline' : 'eye-outline'} size={15} color={colors.primary} />
                  <AppText variant="caption" color={colors.primary} style={{ fontWeight: '700' }}>
                    {showKey ? 'Hide key' : 'Show key'}
                  </AppText>
                </Pressable>
                {provider === 'gemini' ? (
                  <Pressable
                    onPress={() => {
                      void Linking.openURL('https://aistudio.google.com/apikey');
                    }}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4 }}
                  >
                    <AppText variant="caption" color={colors.primary} style={{ fontWeight: '700' }}>
                      Get free Gemini key
                    </AppText>
                    <Ionicons name="open-outline" size={13} color={colors.primary} />
                  </Pressable>
                ) : null}
              </View>
            </View>

            <TextField
              label="Model Override (Optional)"
              value={model}
              onChangeText={setModel}
              placeholder={activeMeta.defaultModel}
              autoCapitalize="none"
              autoCorrect={false}
              hint={`Leave blank to use default: ${activeMeta.defaultModel}`}
            />
          </View>
        ) : null}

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
  guardCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  providerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  errorBox: {
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
