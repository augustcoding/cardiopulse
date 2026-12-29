import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import React, { useMemo, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';

import { AppText, Button, Card, EmptyState, IconButton, Pill, TextField } from '@/components/ui';
import { EXAMPLE_CUSTOM_CASE } from '@/data/exampleCase';
import { SEED_CASES, flattenCases } from '@/data/seedCases';
import { parseCasesJson } from '@/engine/caseValidator';
import { useAppStore } from '@/store/useAppStore';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';
import { haptics } from '@/utils/haptics';

/** Case Bank Manager: import validated JSON cases, store them locally, remove them later. */
export function CaseImporter(): React.JSX.Element {
  const { colors } = useTheme();

  const customCases = useAppStore((s) => s.customCases);
  const addCustomCases = useAppStore((s) => s.addCustomCases);
  const removeCustomCase = useAppStore((s) => s.removeCustomCase);

  const [text, setText] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const existingIds = useMemo(() => flattenCases([...SEED_CASES, ...customCases]).map((c) => c.id), [customCases]);

  const exampleJson = useMemo(() => JSON.stringify(EXAMPLE_CUSTOM_CASE, null, 2), []);

  const clearFeedback = (): void => {
    setErrors([]);
    setWarnings([]);
    setSuccessMsg(null);
  };

  const handleImport = (): void => {
    const result = parseCasesJson(text, existingIds);
    if (result.ok) {
      addCustomCases(result.cases);
      const titles = result.cases.map((c) => `"${c.title}"`).join(', ');
      setErrors([]);
      setWarnings(result.warnings);
      setSuccessMsg(`Imported ${result.cases.length} ${result.cases.length === 1 ? 'case' : 'cases'}: ${titles}. Find them in Mastery Mode and the module builder.`);
      setText('');
      haptics.success();
    } else {
      setErrors(result.errors);
      setWarnings(result.warnings);
      setSuccessMsg(null);
      haptics.error();
    }
  };

  const handlePaste = async (): Promise<void> => {
    try {
      const clip = await Clipboard.getStringAsync();
      if (clip.trim().length === 0) {
        setErrors(['Clipboard is empty — copy a case JSON first, or tap Load Example.']);
        setSuccessMsg(null);
        return;
      }
      setText(clip);
      clearFeedback();
      haptics.tap();
    } catch {
      setErrors(['Could not read the clipboard on this device. Paste the JSON manually instead.']);
      setSuccessMsg(null);
    }
  };

  const handleLoadExample = (): void => {
    setText(exampleJson);
    clearFeedback();
    setSuccessMsg('Example case loaded. Tap Import JSON to add this test case (importing again later will be rejected as a duplicate id).');
    haptics.tap();
  };

  const handleCopyExample = async (): Promise<void> => {
    try {
      await Clipboard.setStringAsync(exampleJson);
      setErrors([]);
      setSuccessMsg('Example JSON copied to the clipboard — paste it into any editor to build your own case.');
      haptics.tap();
    } catch {
      setErrors(['Could not copy to the clipboard on this device.']);
      setSuccessMsg(null);
    }
  };

  const handleClear = (): void => {
    setText('');
    clearFeedback();
    haptics.tap();
  };

  const confirmRemove = (id: string, title: string): void => {
    haptics.tap();
    Alert.alert('Remove custom case?', `"${title}" (and its follow-up, if any) will be deleted along with its scores, flashcards and module entries.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          removeCustomCase(id);
          setSuccessMsg(`Removed "${title}" from your case bank.`);
          setErrors([]);
          haptics.success();
        },
      },
    ]);
  };

  const lineCount = text.trim().length === 0 ? 0 : text.trim().split('\n').length;

  return (
    <View style={{ gap: spacing.md }}>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Ionicons name="cloud-upload-outline" size={22} color={colors.primary} />
          <AppText variant="subheading" style={{ marginLeft: spacing.sm, flex: 1 }}>
            Import cases as JSON
          </AppText>
          <Pill label={`${customCases.length} custom`} tone={customCases.length > 0 ? 'primary' : 'neutral'} icon="folder-open-outline" />
        </View>
        <AppText variant="small" color={colors.textSecondary} style={{ marginTop: spacing.sm }}>
          Paste a JSON array of <AppText variant="smallStrong">ClinicalCase</AppText> objects (or a single case, or {'{ "cases": [...] }'}).
          Every case is validated against the schema before it is saved locally — unlimited cases, no rebuild needed.
          A follow-up visit can be attached with the optional {'"followUp"'} field.
        </AppText>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs + 2, marginTop: spacing.md }}>
          <Button label="Load Example" icon="download-outline" variant="outline" size="sm" fullWidth={false} onPress={handleLoadExample} haptic={false} />
          <Button label="Copy Example" icon="copy-outline" variant="outline" size="sm" fullWidth={false} onPress={() => void handleCopyExample()} haptic={false} />
          <Button label="Paste" icon="clipboard-outline" variant="outline" size="sm" fullWidth={false} onPress={() => void handlePaste()} haptic={false} />
          <Button label="Clear" icon="close" variant="ghost" size="sm" fullWidth={false} onPress={handleClear} haptic={false} />
        </View>

        <TextField
          label="Case JSON"
          value={text}
          onChangeText={(t) => {
            setText(t);
            if (errors.length > 0 || successMsg !== null) clearFeedback();
          }}
          placeholder={'[\n  {\n    "id": "my-custom-case",\n    "title": "...",\n    ...\n  }\n]'}
          multiline
          inputStyle={{ fontFamily: 'monospace', fontSize: 12, lineHeight: 17, height: 180 }}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          containerStyle={{ marginTop: spacing.md }}
          hint={`${lineCount} line${lineCount === 1 ? '' : 's'} · ${text.length} characters · validated before import`}
        />

        <Button
          label="Import JSON"
          icon="cloud-upload-outline"
          onPress={handleImport}
          disabled={text.trim().length === 0}
          haptic={false}
          style={{ marginTop: spacing.md }}
        />
      </Card>

      {successMsg ? (
        <Card style={{ backgroundColor: colors.successSoft, borderColor: 'transparent' }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
            <Ionicons name="checkmark-circle" size={20} color={colors.success} />
            <AppText variant="smallStrong" color={colors.successText} style={{ flex: 1, marginLeft: spacing.sm }}>
              {successMsg}
            </AppText>
          </View>
        </Card>
      ) : null}

      {errors.length > 0 ? (
        <Card style={{ backgroundColor: colors.dangerSoft, borderColor: colors.danger }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm }}>
            <Ionicons name="alert-circle" size={20} color={colors.danger} />
            <AppText variant="bodyStrong" color={colors.dangerText} style={{ marginLeft: spacing.sm }}>
              Import failed — fix {errors.length === 1 ? 'this issue' : `these ${errors.length} issues`}:
            </AppText>
          </View>
          <ScrollView style={{ maxHeight: 200 }} nestedScrollEnabled showsVerticalScrollIndicator>
            {errors.map((e, i) => (
              <View key={`${i}-${e}`} style={{ flexDirection: 'row', marginBottom: 6 }}>
                <AppText variant="caption" color={colors.dangerText} style={{ width: 18, fontWeight: '700' }}>
                  {i + 1}.
                </AppText>
                <AppText variant="caption" color={colors.dangerText} style={{ flex: 1, fontFamily: 'monospace', fontSize: 12 }}>
                  {e}
                </AppText>
              </View>
            ))}
          </ScrollView>
          <AppText variant="caption" color={colors.dangerText} style={{ marginTop: spacing.sm, opacity: 0.85 }}>
            Nothing was imported. Tap Load Example to see a complete valid case.
          </AppText>
        </Card>
      ) : null}

      {warnings.length > 0 ? (
        <Card style={{ backgroundColor: colors.warningSoft, borderColor: 'transparent' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
            <Ionicons name="warning-outline" size={18} color={colors.warning} />
            <AppText variant="smallStrong" color={colors.warningText} style={{ marginLeft: spacing.sm }}>
              Warnings
            </AppText>
          </View>
          {warnings.map((w, i) => (
            <AppText key={`${i}-${w}`} variant="caption" color={colors.warningText} style={{ marginTop: 2 }}>
              • {w}
            </AppText>
          ))}
        </Card>
      ) : null}

      {/* Imported case list */}
      <View>
        <AppText variant="subheading" style={{ marginBottom: spacing.sm }}>
          Your custom cases ({customCases.length})
        </AppText>
        {customCases.length === 0 ? (
          <Card tone="alt">
            <EmptyState
              icon="folder-open-outline"
              title="No custom cases yet"
              message="Tap Load Example and then Import JSON to add the sample gout case and see how custom cases work."
              compact
            />
          </Card>
        ) : (
          <View style={{ gap: spacing.sm }}>
            {customCases.map((c) => (
              <Card key={c.id} padded={false} style={{ padding: spacing.md, flexDirection: 'row', alignItems: 'center' }}>
                <View style={{ flex: 1 }}>
                  <AppText variant="bodyStrong" numberOfLines={2}>
                    {c.title}
                  </AppText>
                  <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: 2 }} numberOfLines={1}>
                    {c.specialty} · {c.difficulty} · {c.investigations.length} tests · {c.mcqs.length} MCQs
                  </AppText>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                    <Pill label={c.id} tone="neutral" />
                    {c.followUp ? <Pill label="+ Follow-Up" tone="accent" icon="arrow-redo-outline" /> : null}
                  </View>
                </View>
                <IconButton
                  name="trash-outline"
                  onPress={() => confirmRemove(c.id, c.title)}
                  accessibilityLabel={`Remove ${c.title}`}
                  color={colors.danger}
                  size={38}
                  iconSize={19}
                />
              </Card>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}
