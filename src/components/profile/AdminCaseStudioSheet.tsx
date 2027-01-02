import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as ImagePicker from 'expo-image-picker';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  AppText,
  Button,
  Card,
  Chip,
  IconButton,
  Pill,
  SegmentedControl,
  TextField,
  type SegmentOption,
} from '@/components/ui';
import { EXAMPLE_CUSTOM_CASE } from '@/data/exampleCase';
import { SEED_ALL_CASES } from '@/data/seedCases';
import {
  createBlankCaseTemplate,
  slugifyCaseId,
  validateAdminCaseDraft,
  type AdminCaseValidationResult,
  type CloudCaseRow,
  type CloudCaseStatus,
} from '@/engine/cloudSync';
import {
  deleteAdminCloudCase,
  fetchAllAdminCloudCases,
  upsertAdminCloudCase,
  uploadClinicalImageFromUri,
} from '@/lib/supabase';
import { useAppStore } from '@/store/useAppStore';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import {
  CASE_SETTINGS,
  DIFFICULTIES,
  IMAGE_MODALITIES,
  SPECIALTIES,
  TEST_CATEGORIES,
  VALUE_TIERS,
  type ClinicalCase,
  type ImageModality,
  type Investigation,
  type ValueTier,
  type VitalStatus,
} from '@/types/case';
import { formatDateTime } from '@/utils/date';
import { haptics } from '@/utils/haptics';

type StudioTab = 'studio' | 'json' | 'library';

const STUDIO_TABS: SegmentOption<StudioTab>[] = [
  { value: 'studio', label: 'Studio', icon: 'create-outline' },
  { value: 'json', label: 'JSON', icon: 'code-slash-outline' },
  { value: 'library', label: 'Cloud Cases', icon: 'cloud-outline' },
];

const VITAL_STATUSES: readonly VitalStatus[] = ['normal', 'abnormal', 'critical'];

function cloneCase(c: ClinicalCase): ClinicalCase {
  return JSON.parse(JSON.stringify(c)) as ClinicalCase;
}

function defaultRewardsFor(difficulty: ClinicalCase['difficulty']): { xp: number; coins: number } {
  if (difficulty === 'Intern') return { xp: 70, coins: 35 };
  if (difficulty === 'Attending') return { xp: 110, coins: 55 };
  return { xp: 90, coins: 45 };
}

function nextShortId(prefix: string, existingIds: readonly string[]): string {
  const used = new Set(existingIds);
  let i = existingIds.length + 1;
  while (used.has(`${prefix}-${i}`)) i += 1;
  return `${prefix}-${i}`;
}

export interface AdminCaseStudioSheetProps {
  visible: boolean;
  adminUserId: string;
  onClose: () => void;
}

/**
 * Full-screen Admin Case Studio for creating, editing, uploading clinical images,
 * validating against schema + zero answer-clueing rules, and publishing cloud cases.
 * Uses a single top-level Modal with zero nested Modals for Android stability.
 */
export function AdminCaseStudioSheet({
  visible,
  adminUserId,
  onClose,
}: AdminCaseStudioSheetProps): React.JSX.Element {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const setCloudCases = useAppStore((s) => s.setCloudCases);

  const seedIds = useMemo(() => SEED_ALL_CASES.map((c) => c.id), []);

  const [tab, setTab] = useState<StudioTab>('studio');
  const [draft, setDraft] = useState<ClinicalCase>(() => createBlankCaseTemplate());
  const [editingCloudId, setEditingCloudId] = useState<string | null>(null);
  const [jsonText, setJsonText] = useState<string>(() => JSON.stringify(createBlankCaseTemplate(), null, 2));
  const [validation, setValidation] = useState<AdminCaseValidationResult | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingTarget, setUploadingTarget] = useState<string | null>(null);
  const [lastUploadedUrl, setLastUploadedUrl] = useState<string | null>(null);

  const [libraryRows, setLibraryRows] = useState<CloudCaseRow[]>([]);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [libraryLoaded, setLibraryLoaded] = useState(false);

  const syncPublishedStore = (rows: readonly CloudCaseRow[]): void => {
    const published = rows.filter((r) => r.status === 'published').map((r) => r.caseData);
    setCloudCases(published);
  };

  const loadLibrary = async (): Promise<void> => {
    setLibraryLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetchAllAdminCloudCases();
      if (res.ok) {
        setLibraryRows(res.rows);
        setLibraryLoaded(true);
        syncPublishedStore(res.rows);
      } else {
        setErrorMessage(res.error);
      }
    } finally {
      setLibraryLoading(false);
    }
  };

  const handleTabChange = (next: StudioTab): void => {
    setTab(next);
    setErrorMessage(null);
    if (next === 'json') {
      setJsonText(JSON.stringify(draft, null, 2));
    }
    if (next === 'library' && !libraryLoaded && !libraryLoading) {
      void loadLibrary();
    }
  };

  const loadNewTemplate = (): void => {
    haptics.tap();
    const fresh = createBlankCaseTemplate(`case-${Date.now().toString(36).slice(-4)}`);
    setDraft(fresh);
    setEditingCloudId(null);
    setJsonText(JSON.stringify(fresh, null, 2));
    setValidation(null);
    setStatusMessage('Loaded a fresh zero-clue template.');
    setErrorMessage(null);
  };

  const loadExampleCase = (): void => {
    haptics.tap();
    const ex = cloneCase(EXAMPLE_CUSTOM_CASE);
    ex.id = `${ex.id}-cloud`;
    setDraft(ex);
    setEditingCloudId(null);
    setJsonText(JSON.stringify(ex, null, 2));
    setValidation(null);
    setStatusMessage('Loaded example case template. Edit freely before publishing.');
    setErrorMessage(null);
  };

  const pickAndUploadImage = async (targetKey: string): Promise<string | null> => {
    setUploadingTarget(targetKey);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setErrorMessage('Photo library permission is required to upload clinical images.');
        haptics.error();
        return null;
      }
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.9,
      });
      if (picked.canceled || !picked.assets[0]?.uri) return null;
      const asset = picked.assets[0];
      const up = await uploadClinicalImageFromUri(asset.uri, asset.mimeType ?? undefined, draft.id);
      if (!up.ok) {
        setErrorMessage(up.error);
        haptics.error();
        return null;
      }
      setLastUploadedUrl(up.publicUrl);
      await Clipboard.setStringAsync(up.publicUrl);
      setStatusMessage('Image uploaded to Supabase Storage! Public URL copied to clipboard.');
      haptics.success();
      return up.publicUrl;
    } catch {
      setErrorMessage('Could not upload image. Please check permissions and connection.');
      haptics.error();
      return null;
    } finally {
      setUploadingTarget(null);
    }
  };

  const handleUploadForInvestigation = async (invId: string): Promise<void> => {
    const url = await pickAndUploadImage(invId);
    if (!url) return;
    setDraft((prev) => ({
      ...prev,
      investigations: prev.investigations.map((inv) =>
        inv.id === invId
          ? {
              ...inv,
              image: {
                url,
                modality: inv.image?.modality ?? 'X-Ray',
                view: inv.image?.view ?? '',
                attribution: inv.image?.attribution ?? 'Uploaded by CardioPulse Admin',
                hideReportInitially: inv.image?.hideReportInitially ?? true,
              },
            }
          : inv,
      ),
    }));
  };

  const resolveCurrentObject = (): unknown | null => {
    if (tab === 'json') {
      try {
        return JSON.parse(jsonText) as unknown;
      } catch (e) {
        setErrorMessage(`Invalid JSON syntax: ${e instanceof Error ? e.message : 'parse error'}`);
        haptics.error();
        return null;
      }
    }
    return draft;
  };

  const handleValidate = (): AdminCaseValidationResult | null => {
    setErrorMessage(null);
    setStatusMessage(null);
    const obj = resolveCurrentObject();
    if (!obj) return null;
    const res = validateAdminCaseDraft(obj, seedIds, editingCloudId ?? undefined);
    setValidation(res);
    if (res.caseData && tab === 'json') {
      setDraft(res.caseData);
    }
    if (res.ok) {
      setStatusMessage('Validation passed! Zero schema errors and zero answer-clueing leaks.');
      haptics.success();
    } else {
      haptics.error();
    }
    return res;
  };

  const handleSaveCloud = async (status: CloudCaseStatus): Promise<void> => {
    if (saving) return;
    const res = handleValidate();
    if (!res || !res.caseData) return;
    if (status === 'published' && res.clueIssues.length > 0) {
      setErrorMessage('Fix the answer-clueing issues below before publishing live (you can still Save Draft).');
      return;
    }

    setSaving(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const saved = await upsertAdminCloudCase(res.caseData, status, adminUserId);
      if (!saved.ok) {
        setErrorMessage(saved.error);
        haptics.error();
        return;
      }
      setEditingCloudId(saved.row.id);
      setDraft(saved.row.caseData);
      setJsonText(JSON.stringify(saved.row.caseData, null, 2));
      setLibraryRows((prev) => {
        const next = [saved.row, ...prev.filter((r) => r.id !== saved.row.id)];
        syncPublishedStore(next);
        return next;
      });
      setLibraryLoaded(true);
      setStatusMessage(
        status === 'published'
          ? `Published "${saved.row.title}" live to all Android & Web users!`
          : `Saved draft "${saved.row.title}" to cloud.`,
      );
      haptics.success();
    } finally {
      setSaving(false);
    }
  };

  const handleToggleRowStatus = async (row: CloudCaseRow): Promise<void> => {
    const nextStatus: CloudCaseStatus = row.status === 'published' ? 'draft' : 'published';
    if (nextStatus === 'published') {
      const res = validateAdminCaseDraft(row.caseData, seedIds, row.id);
      if (!res.ok) {
        setErrorMessage(
          `Cannot publish "${row.title}" yet — open Edit to resolve ${res.errors.length + res.clueIssues.length} validation/clueing issue(s).`,
        );
        haptics.error();
        return;
      }
    }
    setSaving(true);
    try {
      const updated = await upsertAdminCloudCase(row.caseData, nextStatus, adminUserId);
      if (!updated.ok) {
        setErrorMessage(updated.error);
        haptics.error();
        return;
      }
      setLibraryRows((prev) => {
        const next = prev.map((r) => (r.id === row.id ? updated.row : r));
        syncPublishedStore(next);
        return next;
      });
      setStatusMessage(`"${row.title}" is now ${nextStatus}.`);
      haptics.success();
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRow = (row: CloudCaseRow): void => {
    Alert.alert('Delete cloud case?', `Permanently delete "${row.title}" from Supabase?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            const del = await deleteAdminCloudCase(row.id);
            if (!del.ok) {
              setErrorMessage(del.error ?? 'Delete failed.');
              haptics.error();
              return;
            }
            setLibraryRows((prev) => {
              const next = prev.filter((r) => r.id !== row.id);
              syncPublishedStore(next);
              return next;
            });
            if (editingCloudId === row.id) setEditingCloudId(null);
            setStatusMessage(`Deleted "${row.title}".`);
            haptics.tap();
          })();
        },
      },
    ]);
  };

  const updateInvestigation = (id: string, patch: Partial<Investigation>): void => {
    setDraft((prev) => ({
      ...prev,
      investigations: prev.investigations.map((inv) => (inv.id === id ? { ...inv, ...patch } : inv)),
    }));
  };

  const setInvestigationModality = (id: string, modality: ImageModality): void => {
    setDraft((prev) => ({
      ...prev,
      investigations: prev.investigations.map((inv) =>
        inv.id === id
          ? {
              ...inv,
              image: {
                ...(inv.image ?? {
                  modality,
                  attribution: 'Uploaded by CardioPulse Admin',
                  hideReportInitially: true,
                }),
                modality,
              },
            }
          : inv,
      ),
    }));
  };

  const linesToList = (text: string): string[] =>
    text
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
      hardwareAccelerated
    >
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        {/* Header */}
        <View
          style={[
            styles.header,
            {
              paddingTop: insets.top + spacing.sm,
              backgroundColor: colors.surface,
              borderBottomColor: colors.border,
            },
          ]}
        >
          <View style={{ flex: 1, paddingRight: spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <AppText variant="heading">Admin Case Studio</AppText>
              <Pill label="ADMIN" tone="gold" icon="shield-checkmark" />
            </View>
            <AppText variant="caption" color={colors.textSecondary} numberOfLines={1} style={{ marginTop: 2 }}>
              {editingCloudId ? `Editing cloud case: ${editingCloudId}` : 'Create & publish peer-reviewed cloud cases'}
            </AppText>
          </View>
          <IconButton name="close" onPress={onClose} accessibilityLabel="Close Admin Case Studio" size={36} iconSize={20} />
        </View>

        <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.xs }}>
          <SegmentedControl options={STUDIO_TABS} value={tab} onChange={handleTabChange} />
        </View>

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{
            paddingHorizontal: spacing.lg,
            paddingTop: spacing.md,
            paddingBottom: Math.max(insets.bottom, spacing.xl) + 84,
            gap: spacing.md,
          }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Status / Error / Validation feedback */}
          {statusMessage ? (
            <View style={[styles.banner, { backgroundColor: colors.successSoft, borderColor: colors.success }]}>
              <Ionicons name="checkmark-circle" size={16} color={colors.success} />
              <AppText variant="caption" color={colors.successText} style={{ flex: 1, fontWeight: '600' }}>
                {statusMessage}
              </AppText>
            </View>
          ) : null}

          {errorMessage ? (
            <View style={[styles.banner, { backgroundColor: colors.dangerSoft, borderColor: colors.danger }]}>
              <Ionicons name="alert-circle" size={16} color={colors.danger} />
              <AppText variant="caption" color={colors.dangerText} style={{ flex: 1, fontWeight: '600' }}>
                {errorMessage}
              </AppText>
            </View>
          ) : null}

          {validation && (validation.errors.length > 0 || validation.clueIssues.length > 0) ? (
            <Card tone="alt" style={{ borderColor: colors.danger, borderWidth: 1, gap: 4 }}>
              <AppText variant="smallStrong" color={colors.dangerText}>
                Validation Issues ({validation.errors.length + validation.clueIssues.length})
              </AppText>
              {validation.errors.slice(0, 8).map((e, i) => (
                <AppText key={`err-${i}`} variant="caption" color={colors.dangerText}>
                  • {e}
                </AppText>
              ))}
              {validation.clueIssues.slice(0, 8).map((e, i) => (
                <AppText key={`clue-${i}`} variant="caption" color={colors.warningText}>
                  • [Anti-Clueing] {e}
                </AppText>
              ))}
            </Card>
          ) : null}

          {/* ============================================================ TAB 1: STUDIO FORM */}
          {tab === 'studio' ? (
            <View style={{ gap: spacing.md }}>
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <Button label="New Template" icon="add-outline" variant="outline" size="sm" onPress={loadNewTemplate} style={{ flex: 1 }} />
                <Button label="Load Example" icon="document-text-outline" variant="secondary" size="sm" onPress={loadExampleCase} style={{ flex: 1 }} />
              </View>

              {/* Metadata */}
              <Card style={{ gap: spacing.sm }}>
                <AppText variant="subheading">1. Metadata</AppText>
                <TextField
                  label="Case Title"
                  value={draft.title}
                  onChangeText={(title) =>
                    setDraft((prev) => ({
                      ...prev,
                      title,
                      ...(editingCloudId ? {} : { id: slugifyCaseId(title) }),
                    }))
                  }
                  placeholder="e.g. Sudden Pleuritic Pain After Surgery"
                />
                <TextField
                  label="Case ID (slug)"
                  value={draft.id}
                  editable={!editingCloudId}
                  onChangeText={(v) => setDraft((prev) => ({ ...prev, id: slugifyCaseId(v) }))}
                  autoCapitalize="none"
                  hint={editingCloudId ? 'ID is locked while updating an existing cloud case.' : 'Letters, digits, and hyphens only.'}
                />
                <TextField
                  label="Subtitle"
                  value={draft.subtitle}
                  onChangeText={(subtitle) => setDraft((prev) => ({ ...prev, subtitle }))}
                  placeholder="Short presentation teaser (no diagnosis spoilers)"
                />
                <AppText variant="label" color={colors.textSecondary}>
                  Specialty
                </AppText>
                <View style={styles.chipWrap}>
                  {SPECIALTIES.map((sp) => (
                    <Chip
                      key={sp}
                      label={sp}
                      selected={draft.specialty === sp}
                      onPress={() => setDraft((prev) => ({ ...prev, specialty: sp }))}
                    />
                  ))}
                </View>
                <AppText variant="label" color={colors.textSecondary}>
                  Difficulty
                </AppText>
                <View style={styles.chipWrap}>
                  {DIFFICULTIES.map((diff) => (
                    <Chip
                      key={diff}
                      label={diff}
                      selected={draft.difficulty === diff}
                      onPress={() => {
                        const r = defaultRewardsFor(diff);
                        setDraft((prev) => ({ ...prev, difficulty: diff, xpReward: r.xp, coinReward: r.coins }));
                      }}
                    />
                  ))}
                </View>
              </Card>

              {/* Patient Brief */}
              <Card style={{ gap: spacing.sm }}>
                <AppText variant="subheading">2. Patient Brief</AppText>
                <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                  <View style={{ flex: 1 }}>
                    <TextField
                      label="Age"
                      value={String(draft.brief.age)}
                      keyboardType="number-pad"
                      onChangeText={(v) => {
                        const n = Number.parseInt(v.replace(/[^0-9]/g, ''), 10);
                        setDraft((prev) => ({
                          ...prev,
                          brief: { ...prev.brief, age: Number.isFinite(n) ? n : 0 },
                        }));
                      }}
                    />
                  </View>
                  <View style={{ flex: 1, justifyContent: 'flex-end', gap: 6 }}>
                    <AppText variant="label" color={colors.textSecondary}>
                      Sex
                    </AppText>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      {(['Male', 'Female'] as const).map((sex) => (
                        <Chip
                          key={sex}
                          label={sex}
                          selected={draft.brief.sex === sex}
                          onPress={() => setDraft((prev) => ({ ...prev, brief: { ...prev.brief, sex } }))}
                        />
                      ))}
                    </View>
                  </View>
                </View>
                <AppText variant="label" color={colors.textSecondary}>
                  Setting
                </AppText>
                <View style={styles.chipWrap}>
                  {CASE_SETTINGS.map((setting) => (
                    <Chip
                      key={setting}
                      label={setting}
                      selected={draft.brief.setting === setting}
                      onPress={() => setDraft((prev) => ({ ...prev, brief: { ...prev.brief, setting } }))}
                    />
                  ))}
                </View>
                <TextField
                  label="Chief Complaint"
                  value={draft.brief.chiefComplaint}
                  onChangeText={(chiefComplaint) =>
                    setDraft((prev) => ({ ...prev, brief: { ...prev.brief, chiefComplaint } }))
                  }
                />
                <TextField
                  label="History of Presenting Illness (HPI)"
                  value={draft.brief.hpi}
                  multiline
                  onChangeText={(hpi) => setDraft((prev) => ({ ...prev, brief: { ...prev.brief, hpi } }))}
                  inputStyle={{ minHeight: 80, textAlignVertical: 'top' }}
                />
                <TextField
                  label="Mentor Insight (optional hint)"
                  value={draft.brief.mentorInsight}
                  multiline
                  onChangeText={(mentorInsight) =>
                    setDraft((prev) => ({ ...prev, brief: { ...prev.brief, mentorInsight } }))
                  }
                />

                {/* Vitals */}
                <View style={styles.sectionHeaderRow}>
                  <AppText variant="label" color={colors.textSecondary}>
                    Vitals ({draft.brief.vitals.length})
                  </AppText>
                  <Button
                    label="Add Vital"
                    icon="add"
                    variant="ghost"
                    size="sm"
                    fullWidth={false}
                    onPress={() =>
                      setDraft((prev) => ({
                        ...prev,
                        brief: {
                          ...prev.brief,
                          vitals: [...prev.brief.vitals, { label: 'Temp', value: '37.0', unit: '°C', status: 'normal' }],
                        },
                      }))
                    }
                  />
                </View>
                {draft.brief.vitals.map((v, idx) => (
                  <View key={`vital-${idx}`} style={[styles.subCard, { borderColor: colors.border }]}>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      <View style={{ flex: 1 }}>
                        <TextField
                          placeholder="Label (HR)"
                          value={v.label}
                          onChangeText={(label) =>
                            setDraft((prev) => ({
                              ...prev,
                              brief: {
                                ...prev.brief,
                                vitals: prev.brief.vitals.map((x, i) => (i === idx ? { ...x, label } : x)),
                              },
                            }))
                          }
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <TextField
                          placeholder="Value"
                          value={v.value}
                          onChangeText={(value) =>
                            setDraft((prev) => ({
                              ...prev,
                              brief: {
                                ...prev.brief,
                                vitals: prev.brief.vitals.map((x, i) => (i === idx ? { ...x, value } : x)),
                              },
                            }))
                          }
                        />
                      </View>
                      <View style={{ width: 72 }}>
                        <TextField
                          placeholder="Unit"
                          value={v.unit ?? ''}
                          onChangeText={(unit) =>
                            setDraft((prev) => ({
                              ...prev,
                              brief: {
                                ...prev.brief,
                                vitals: prev.brief.vitals.map((x, i) => (i === idx ? { ...x, unit } : x)),
                              },
                            }))
                          }
                        />
                      </View>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 }}>
                      <View style={styles.chipWrap}>
                        {VITAL_STATUSES.map((st) => (
                          <Chip
                            key={st}
                            label={st}
                            selected={v.status === st}
                            onPress={() =>
                              setDraft((prev) => ({
                                ...prev,
                                brief: {
                                  ...prev.brief,
                                  vitals: prev.brief.vitals.map((x, i) => (i === idx ? { ...x, status: st } : x)),
                                },
                              }))
                            }
                          />
                        ))}
                      </View>
                      <IconButton
                        name="trash-outline"
                        size={30}
                        iconSize={15}
                        color={colors.danger}
                        accessibilityLabel="Remove vital"
                        onPress={() =>
                          setDraft((prev) => ({
                            ...prev,
                            brief: {
                              ...prev.brief,
                              vitals: prev.brief.vitals.filter((_, i) => i !== idx),
                            },
                          }))
                        }
                      />
                    </View>
                  </View>
                ))}

                {/* Exam Findings */}
                <View style={styles.sectionHeaderRow}>
                  <AppText variant="label" color={colors.textSecondary}>
                    Exam Findings ({draft.brief.examFindings.length})
                  </AppText>
                  <Button
                    label="Add Finding"
                    icon="add"
                    variant="ghost"
                    size="sm"
                    fullWidth={false}
                    onPress={() =>
                      setDraft((prev) => ({
                        ...prev,
                        brief: {
                          ...prev.brief,
                          examFindings: [...prev.brief.examFindings, { system: 'General', finding: '', abnormal: false }],
                        },
                      }))
                    }
                  />
                </View>
                {draft.brief.examFindings.map((f, idx) => (
                  <View key={`exam-${idx}`} style={[styles.subCard, { borderColor: colors.border, gap: 6 }]}>
                    <TextField
                      placeholder="System (e.g. Respiratory)"
                      value={f.system}
                      onChangeText={(system) =>
                        setDraft((prev) => ({
                          ...prev,
                          brief: {
                            ...prev.brief,
                            examFindings: prev.brief.examFindings.map((x, i) => (i === idx ? { ...x, system } : x)),
                          },
                        }))
                      }
                    />
                    <TextField
                      placeholder="Objective exam finding"
                      value={f.finding}
                      onChangeText={(finding) =>
                        setDraft((prev) => ({
                          ...prev,
                          brief: {
                            ...prev.brief,
                            examFindings: prev.brief.examFindings.map((x, i) => (i === idx ? { ...x, finding } : x)),
                          },
                        }))
                      }
                    />
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Switch
                          value={f.abnormal}
                          onValueChange={(abnormal) =>
                            setDraft((prev) => ({
                              ...prev,
                              brief: {
                                ...prev.brief,
                                examFindings: prev.brief.examFindings.map((x, i) => (i === idx ? { ...x, abnormal } : x)),
                              },
                            }))
                          }
                        />
                        <AppText variant="caption" color={colors.textSecondary}>
                          Abnormal finding
                        </AppText>
                      </View>
                      <IconButton
                        name="trash-outline"
                        size={30}
                        iconSize={15}
                        color={colors.danger}
                        accessibilityLabel="Remove exam finding"
                        onPress={() =>
                          setDraft((prev) => ({
                            ...prev,
                            brief: {
                              ...prev.brief,
                              examFindings: prev.brief.examFindings.filter((_, i) => i !== idx),
                            },
                          }))
                        }
                      />
                    </View>
                  </View>
                ))}

                <TextField
                  label="Allergies (one per line)"
                  value={draft.brief.chartNotes.allergies.join('\n')}
                  multiline
                  onChangeText={(t) =>
                    setDraft((prev) => ({
                      ...prev,
                      brief: {
                        ...prev.brief,
                        chartNotes: { ...prev.brief.chartNotes, allergies: linesToList(t) },
                      },
                    }))
                  }
                />
                <TextField
                  label="Medications (one per line)"
                  value={draft.brief.chartNotes.medications.join('\n')}
                  multiline
                  onChangeText={(t) =>
                    setDraft((prev) => ({
                      ...prev,
                      brief: {
                        ...prev.brief,
                        chartNotes: { ...prev.brief.chartNotes, medications: linesToList(t) },
                      },
                    }))
                  }
                />
                <TextField
                  label="Past History (one per line)"
                  value={draft.brief.chartNotes.pastHistory.join('\n')}
                  multiline
                  onChangeText={(t) =>
                    setDraft((prev) => ({
                      ...prev,
                      brief: {
                        ...prev.brief,
                        chartNotes: { ...prev.brief.chartNotes, pastHistory: linesToList(t) },
                      },
                    }))
                  }
                />
                <TextField
                  label="Social History"
                  value={draft.brief.chartNotes.socialHistory}
                  onChangeText={(socialHistory) =>
                    setDraft((prev) => ({
                      ...prev,
                      brief: {
                        ...prev.brief,
                        chartNotes: { ...prev.brief.chartNotes, socialHistory },
                      },
                    }))
                  }
                />
              </Card>

              {/* Investigations */}
              <Card style={{ gap: spacing.sm }}>
                <View style={styles.sectionHeaderRow}>
                  <AppText variant="subheading">3. Investigations ({draft.investigations.length})</AppText>
                  <Button
                    label="Add Test"
                    icon="add"
                    variant="secondary"
                    size="sm"
                    fullWidth={false}
                    onPress={() =>
                      setDraft((prev) => ({
                        ...prev,
                        investigations: [
                          ...prev.investigations,
                          {
                            id: nextShortId(
                              'inv',
                              prev.investigations.map((x) => x.id),
                            ),
                            name: 'New Investigation',
                            category: 'Labs',
                            value: 'helpful',
                            result: '',
                            rationale: '',
                          },
                        ],
                      }))
                    }
                  />
                </View>
                <AppText variant="caption" color={colors.textSecondary}>
                  Keep test names neutral (no hints). Attach X-Ray/ECG/CT images directly from your device.
                </AppText>
                {draft.investigations.map((inv) => (
                  <View key={inv.id} style={[styles.subCard, { borderColor: colors.border, gap: spacing.xs + 2 }]}>
                    <View style={styles.sectionHeaderRow}>
                      <AppText variant="smallStrong" color={colors.primary}>
                        {inv.id}
                      </AppText>
                      <IconButton
                        name="trash-outline"
                        size={30}
                        iconSize={15}
                        color={colors.danger}
                        accessibilityLabel="Remove investigation"
                        onPress={() =>
                          setDraft((prev) => ({
                            ...prev,
                            investigations: prev.investigations.filter((x) => x.id !== inv.id),
                          }))
                        }
                      />
                    </View>
                    <TextField
                      placeholder="Neutral EMR order name"
                      value={inv.name}
                      onChangeText={(name) => updateInvestigation(inv.id, { name })}
                    />
                    <View style={styles.chipWrap}>
                      {TEST_CATEGORIES.map((cat) => (
                        <Chip
                          key={cat}
                          label={cat}
                          selected={inv.category === cat}
                          onPress={() => updateInvestigation(inv.id, { category: cat })}
                        />
                      ))}
                    </View>
                    <View style={styles.chipWrap}>
                      {VALUE_TIERS.map((tier: ValueTier) => (
                        <Chip
                          key={tier}
                          label={tier}
                          selected={inv.value === tier}
                          onPress={() => updateInvestigation(inv.id, { value: tier })}
                        />
                      ))}
                    </View>
                    <TextField
                      placeholder="Objective result"
                      value={inv.result}
                      multiline
                      onChangeText={(result) => updateInvestigation(inv.id, { result })}
                    />
                    <TextField
                      placeholder="Teaching rationale (shown only in Step 5 Review)"
                      value={inv.rationale}
                      multiline
                      onChangeText={(rationale) => updateInvestigation(inv.id, { rationale })}
                    />

                    {/* Clinical Image attachment */}
                    <View style={[styles.imageBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                      <View style={styles.sectionHeaderRow}>
                        <AppText variant="caption" color={colors.textSecondary} style={{ fontWeight: '700' }}>
                          Clinical Image (optional)
                        </AppText>
                        {inv.image?.url ? (
                          <Button
                            label="Remove"
                            variant="ghost"
                            size="sm"
                            fullWidth={false}
                            onPress={() => updateInvestigation(inv.id, { image: undefined })}
                          />
                        ) : null}
                      </View>
                      {inv.image?.url ? (
                        <Image
                          source={{ uri: inv.image.url }}
                          style={styles.previewImg}
                          resizeMode="contain"
                        />
                      ) : null}
                      <Button
                        label={uploadingTarget === inv.id ? 'Uploading…' : inv.image?.url ? 'Replace Image' : 'Upload Image from Device'}
                        icon="cloud-upload-outline"
                        variant="outline"
                        size="sm"
                        loading={uploadingTarget === inv.id}
                        onPress={() => {
                          void handleUploadForInvestigation(inv.id);
                        }}
                      />
                      <TextField
                        placeholder="Or paste HTTPS image URL"
                        value={inv.image?.url ?? ''}
                        autoCapitalize="none"
                        onChangeText={(url) =>
                          updateInvestigation(inv.id, {
                            image: url.trim()
                              ? {
                                  ...(inv.image ?? {
                                    modality: 'X-Ray',
                                    attribution: 'Uploaded by CardioPulse Admin',
                                    hideReportInitially: true,
                                  }),
                                  url: url.trim(),
                                }
                              : undefined,
                          })
                        }
                      />
                      {inv.image ? (
                        <>
                          <View style={styles.chipWrap}>
                            {IMAGE_MODALITIES.slice(0, 6).map((mod) => (
                              <Chip
                                key={mod}
                                label={mod}
                                selected={inv.image?.modality === mod}
                                onPress={() => setInvestigationModality(inv.id, mod)}
                              />
                            ))}
                          </View>
                          <TextField
                            placeholder="Attribution (source / license)"
                            value={inv.image.attribution}
                            onChangeText={(attribution) =>
                              updateInvestigation(inv.id, {
                                image: inv.image ? { ...inv.image, attribution } : undefined,
                              })
                            }
                          />
                        </>
                      ) : null}
                    </View>
                  </View>
                ))}
              </Card>

              {/* Differentials */}
              <Card style={{ gap: spacing.sm }}>
                <View style={styles.sectionHeaderRow}>
                  <AppText variant="subheading">4. Differentials ({draft.differentials.length})</AppText>
                  <Button
                    label="Add Option"
                    icon="add"
                    variant="secondary"
                    size="sm"
                    fullWidth={false}
                    onPress={() =>
                      setDraft((prev) => ({
                        ...prev,
                        differentials: [
                          ...prev.differentials,
                          {
                            id: nextShortId(
                              'dx',
                              prev.differentials.map((x) => x.id),
                            ),
                            label: 'New differential',
                          },
                        ],
                      }))
                    }
                  />
                </View>
                {draft.differentials.map((dx) => {
                  const isCorrect = draft.correctDiagnosisId === dx.id;
                  return (
                    <View key={dx.id} style={[styles.subCard, { borderColor: isCorrect ? colors.success : colors.border, gap: 6 }]}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Pressable
                          onPress={() => {
                            haptics.select();
                            setDraft((prev) => ({ ...prev, correctDiagnosisId: dx.id }));
                          }}
                          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}
                        >
                          <Ionicons
                            name={isCorrect ? 'radio-button-on' : 'radio-button-off'}
                            size={18}
                            color={isCorrect ? colors.success : colors.textMuted}
                          />
                          <AppText variant="caption" color={isCorrect ? colors.successText : colors.textSecondary} style={{ fontWeight: '700' }}>
                            {isCorrect ? 'Correct diagnosis' : 'Mark as correct'}
                          </AppText>
                        </Pressable>
                        <IconButton
                          name="trash-outline"
                          size={30}
                          iconSize={15}
                          color={colors.danger}
                          accessibilityLabel="Remove differential"
                          onPress={() =>
                            setDraft((prev) => ({
                              ...prev,
                              differentials: prev.differentials.filter((x) => x.id !== dx.id),
                            }))
                          }
                        />
                      </View>
                      <TextField
                        placeholder="Diagnosis label (no sublabels or hints)"
                        value={dx.label}
                        onChangeText={(label) =>
                          setDraft((prev) => ({
                            ...prev,
                            differentials: prev.differentials.map((x) =>
                              x.id === dx.id ? { id: x.id, label } : x,
                            ),
                          }))
                        }
                      />
                    </View>
                  );
                })}
              </Card>

              {/* Comorbidities */}
              <Card style={{ gap: spacing.sm }}>
                <View style={styles.sectionHeaderRow}>
                  <AppText variant="subheading">5. Comorbidities ({draft.comorbidities.length})</AppText>
                  <Button
                    label="Add"
                    icon="add"
                    variant="secondary"
                    size="sm"
                    fullWidth={false}
                    onPress={() =>
                      setDraft((prev) => ({
                        ...prev,
                        comorbidities: [
                          ...prev.comorbidities,
                          {
                            id: nextShortId(
                              'cm',
                              prev.comorbidities.map((x) => x.id),
                            ),
                            label: 'Secondary finding',
                            correct: true,
                            rationale: '',
                          },
                        ],
                      }))
                    }
                  />
                </View>
                {draft.comorbidities.map((cm) => (
                  <View key={cm.id} style={[styles.subCard, { borderColor: colors.border, gap: 6 }]}>
                    <View style={styles.sectionHeaderRow}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Switch
                          value={cm.correct}
                          onValueChange={(correct) =>
                            setDraft((prev) => ({
                              ...prev,
                              comorbidities: prev.comorbidities.map((x) => (x.id === cm.id ? { ...x, correct } : x)),
                            }))
                          }
                        />
                        <AppText variant="caption" color={cm.correct ? colors.successText : colors.textSecondary}>
                          {cm.correct ? 'Present in patient' : 'Distractor'}
                        </AppText>
                      </View>
                      <IconButton
                        name="trash-outline"
                        size={30}
                        iconSize={15}
                        color={colors.danger}
                        accessibilityLabel="Remove comorbidity"
                        onPress={() =>
                          setDraft((prev) => ({
                            ...prev,
                            comorbidities: prev.comorbidities.filter((x) => x.id !== cm.id),
                          }))
                        }
                      />
                    </View>
                    <TextField
                      placeholder="Neutral comorbidity label (no raw values)"
                      value={cm.label}
                      onChangeText={(label) =>
                        setDraft((prev) => ({
                          ...prev,
                          comorbidities: prev.comorbidities.map((x) =>
                            x.id === cm.id ? { id: x.id, label, correct: x.correct, rationale: x.rationale } : x,
                          ),
                        }))
                      }
                    />
                    <TextField
                      placeholder="Rationale (shown in Review)"
                      value={cm.rationale}
                      onChangeText={(rationale) =>
                        setDraft((prev) => ({
                          ...prev,
                          comorbidities: prev.comorbidities.map((x) =>
                            x.id === cm.id ? { ...x, rationale } : x,
                          ),
                        }))
                      }
                    />
                  </View>
                ))}
              </Card>

              {/* Management */}
              <Card style={{ gap: spacing.sm }}>
                <View style={styles.sectionHeaderRow}>
                  <AppText variant="subheading">6. Management ({draft.management.length})</AppText>
                  <Button
                    label="Add Action"
                    icon="add"
                    variant="secondary"
                    size="sm"
                    fullWidth={false}
                    onPress={() =>
                      setDraft((prev) => ({
                        ...prev,
                        management: [
                          ...prev.management,
                          {
                            id: nextShortId(
                              'mgmt',
                              prev.management.map((x) => x.id),
                            ),
                            label: 'Neutral clinical order',
                            value: 'essential',
                            rationale: '',
                          },
                        ],
                      }))
                    }
                  />
                </View>
                <AppText variant="caption" color={colors.textSecondary}>
                  Write neutral EMR orders without thresholds (no &ldquo;if SBP &gt; 90&rdquo; or &ldquo;only if SpO₂ &lt; 90%&rdquo;).
                </AppText>
                {draft.management.map((m) => (
                  <View key={m.id} style={[styles.subCard, { borderColor: colors.border, gap: 6 }]}>
                    <View style={styles.sectionHeaderRow}>
                      <AppText variant="smallStrong" color={colors.primary}>
                        {m.id}
                      </AppText>
                      <IconButton
                        name="trash-outline"
                        size={30}
                        iconSize={15}
                        color={colors.danger}
                        accessibilityLabel="Remove management option"
                        onPress={() =>
                          setDraft((prev) => ({
                            ...prev,
                            management: prev.management.filter((x) => x.id !== m.id),
                          }))
                        }
                      />
                    </View>
                    <TextField
                      placeholder="Order label (no clues/cutoffs)"
                      value={m.label}
                      onChangeText={(label) =>
                        setDraft((prev) => ({
                          ...prev,
                          management: prev.management.map((x) =>
                            x.id === m.id ? { id: x.id, label, value: x.value, rationale: x.rationale } : x,
                          ),
                        }))
                      }
                    />
                    <View style={styles.chipWrap}>
                      {VALUE_TIERS.map((tier) => (
                        <Chip
                          key={tier}
                          label={tier}
                          selected={m.value === tier}
                          onPress={() =>
                            setDraft((prev) => ({
                              ...prev,
                              management: prev.management.map((x) => (x.id === m.id ? { ...x, value: tier } : x)),
                            }))
                          }
                        />
                      ))}
                    </View>
                    <TextField
                      placeholder="Guideline rationale (thresholds go here!)"
                      value={m.rationale}
                      multiline
                      onChangeText={(rationale) =>
                        setDraft((prev) => ({
                          ...prev,
                          management: prev.management.map((x) => (x.id === m.id ? { ...x, rationale } : x)),
                        }))
                      }
                    />
                  </View>
                ))}
              </Card>

              {/* Teaching Summary */}
              <Card style={{ gap: spacing.sm }}>
                <AppText variant="subheading">7. Teaching Summary</AppText>
                <TextField
                  label="Explanation"
                  value={draft.explanation}
                  multiline
                  onChangeText={(explanation) => setDraft((prev) => ({ ...prev, explanation }))}
                  inputStyle={{ minHeight: 90, textAlignVertical: 'top' }}
                />
                <TextField
                  label="Key Learning Points (one per line)"
                  value={draft.keyPoints.join('\n')}
                  multiline
                  onChangeText={(t) => setDraft((prev) => ({ ...prev, keyPoints: linesToList(t) }))}
                />
                <TextField
                  label="Common Pitfalls (one per line)"
                  value={draft.pitfalls.join('\n')}
                  multiline
                  onChangeText={(t) => setDraft((prev) => ({ ...prev, pitfalls: linesToList(t) }))}
                />

                {/* Flashcards */}
                <View style={styles.sectionHeaderRow}>
                  <AppText variant="label" color={colors.textSecondary}>
                    Flashcards ({draft.flashcards.length})
                  </AppText>
                  <Button
                    label="Add Card"
                    icon="add"
                    variant="ghost"
                    size="sm"
                    fullWidth={false}
                    onPress={() =>
                      setDraft((prev) => ({
                        ...prev,
                        flashcards: [
                          ...prev.flashcards,
                          {
                            id: nextShortId(
                              'fc',
                              prev.flashcards.map((x) => x.id),
                            ),
                            front: '',
                            back: '',
                          },
                        ],
                      }))
                    }
                  />
                </View>
                {draft.flashcards.map((fc) => (
                  <View key={fc.id} style={[styles.subCard, { borderColor: colors.border, gap: 6 }]}>
                    <TextField
                      placeholder="Front question"
                      value={fc.front}
                      onChangeText={(front) =>
                        setDraft((prev) => ({
                          ...prev,
                          flashcards: prev.flashcards.map((x) => (x.id === fc.id ? { ...x, front } : x)),
                        }))
                      }
                    />
                    <TextField
                      placeholder="Back answer"
                      value={fc.back}
                      multiline
                      onChangeText={(back) =>
                        setDraft((prev) => ({
                          ...prev,
                          flashcards: prev.flashcards.map((x) => (x.id === fc.id ? { ...x, back } : x)),
                        }))
                      }
                    />
                  </View>
                ))}

                {/* MCQs */}
                <View style={styles.sectionHeaderRow}>
                  <AppText variant="label" color={colors.textSecondary}>
                    MCQs ({draft.mcqs.length})
                  </AppText>
                  <Button
                    label="Add MCQ"
                    icon="add"
                    variant="ghost"
                    size="sm"
                    fullWidth={false}
                    onPress={() =>
                      setDraft((prev) => ({
                        ...prev,
                        mcqs: [
                          ...prev.mcqs,
                          {
                            id: nextShortId(
                              'mcq',
                              prev.mcqs.map((x) => x.id),
                            ),
                            question: '',
                            options: ['Option A', 'Option B', 'Option C', 'Option D'],
                            correctIndex: 0,
                            rationale: '',
                          },
                        ],
                      }))
                    }
                  />
                </View>
                {draft.mcqs.map((q) => (
                  <View key={q.id} style={[styles.subCard, { borderColor: colors.border, gap: 6 }]}>
                    <TextField
                      placeholder="MCQ question"
                      value={q.question}
                      onChangeText={(question) =>
                        setDraft((prev) => ({
                          ...prev,
                          mcqs: prev.mcqs.map((x) => (x.id === q.id ? { ...x, question } : x)),
                        }))
                      }
                    />
                    <TextField
                      placeholder="Options (one per line, 2–6)"
                      value={q.options.join('\n')}
                      multiline
                      onChangeText={(t) =>
                        setDraft((prev) => ({
                          ...prev,
                          mcqs: prev.mcqs.map((x) =>
                            x.id === q.id ? { ...x, options: linesToList(t) } : x,
                          ),
                        }))
                      }
                    />
                    <View style={styles.chipWrap}>
                      {q.options.map((_, oi) => (
                        <Chip
                          key={`${q.id}-opt-${oi}`}
                          label={`Ans #${oi + 1}`}
                          selected={q.correctIndex === oi}
                          onPress={() =>
                            setDraft((prev) => ({
                              ...prev,
                              mcqs: prev.mcqs.map((x) =>
                                x.id === q.id ? { ...x, correctIndex: oi } : x,
                              ),
                            }))
                          }
                        />
                      ))}
                    </View>
                    <TextField
                      placeholder="MCQ rationale"
                      value={q.rationale}
                      multiline
                      onChangeText={(rationale) =>
                        setDraft((prev) => ({
                          ...prev,
                          mcqs: prev.mcqs.map((x) => (x.id === q.id ? { ...x, rationale } : x)),
                        }))
                      }
                    />
                  </View>
                ))}
              </Card>
            </View>
          ) : null}

          {/* ============================================================ TAB 2: JSON EDITOR */}
          {tab === 'json' ? (
            <View style={{ gap: spacing.md }}>
              <Card style={{ gap: spacing.sm }}>
                <AppText variant="subheading">Cloud Image Uploader</AppText>
                <AppText variant="caption" color={colors.textSecondary}>
                  Upload an X-Ray, ECG, CT, or ultrasound directly to Supabase Storage (`clinical-images`). The public HTTPS URL is copied to your clipboard automatically.
                </AppText>
                <Button
                  label={uploadingTarget === 'json-upload' ? 'Uploading…' : 'Upload Clinical Image'}
                  icon="cloud-upload-outline"
                  variant="secondary"
                  loading={uploadingTarget === 'json-upload'}
                  onPress={() => {
                    void pickAndUploadImage('json-upload');
                  }}
                />
                {lastUploadedUrl ? (
                  <TextField
                    label="Last Uploaded Image URL"
                    value={lastUploadedUrl}
                    editable={false}
                    selectTextOnFocus
                  />
                ) : null}
              </Card>

              <Card style={{ gap: spacing.sm }}>
                <View style={styles.sectionHeaderRow}>
                  <AppText variant="subheading">Raw Case JSON</AppText>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    <Button
                      label="Paste"
                      variant="outline"
                      size="sm"
                      fullWidth={false}
                      onPress={() => {
                        void (async () => {
                          const clip = (await Clipboard.getStringAsync()).trim();
                          if (clip) {
                            setJsonText(clip);
                            setStatusMessage('Pasted JSON from clipboard.');
                            haptics.success();
                          }
                        })();
                      }}
                    />
                    <Button
                      label="From Studio"
                      variant="ghost"
                      size="sm"
                      fullWidth={false}
                      onPress={() => {
                        setJsonText(JSON.stringify(draft, null, 2));
                        haptics.tap();
                      }}
                    />
                  </View>
                </View>
                <TextField
                  value={jsonText}
                  onChangeText={setJsonText}
                  multiline
                  autoCapitalize="none"
                  autoCorrect={false}
                  inputStyle={{ minHeight: 280, textAlignVertical: 'top', fontFamily: 'monospace', fontSize: 12 }}
                />
              </Card>
            </View>
          ) : null}

          {/* ============================================================ TAB 3: CLOUD LIBRARY */}
          {tab === 'library' ? (
            <View style={{ gap: spacing.sm }}>
              <View style={styles.sectionHeaderRow}>
                <AppText variant="subheading">Cloud Case Library ({libraryRows.length})</AppText>
                <Button
                  label="Refresh"
                  icon="refresh-outline"
                  variant="outline"
                  size="sm"
                  fullWidth={false}
                  loading={libraryLoading}
                  onPress={() => {
                    void loadLibrary();
                  }}
                />
              </View>

              {libraryLoading && libraryRows.length === 0 ? (
                <Card style={{ alignItems: 'center', paddingVertical: spacing.xl }}>
                  <ActivityIndicator size="small" color={colors.primary} />
                  <AppText variant="small" color={colors.textSecondary} style={{ marginTop: spacing.sm }}>
                    Loading cloud cases…
                  </AppText>
                </Card>
              ) : libraryRows.length === 0 ? (
                <Card style={{ alignItems: 'center', paddingVertical: spacing.xl }}>
                  <Ionicons name="cloud-outline" size={28} color={colors.textMuted} />
                  <AppText variant="bodyStrong" style={{ marginTop: spacing.sm }}>
                    No cloud cases yet
                  </AppText>
                  <AppText variant="caption" color={colors.textSecondary} align="center" style={{ marginTop: 4 }}>
                    Create your first case in the Studio or JSON tab and tap Save Draft or Publish Live.
                  </AppText>
                </Card>
              ) : (
                libraryRows.map((row) => (
                  <Card key={row.id} style={{ gap: spacing.sm }}>
                    <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.sm }}>
                      <View style={{ flex: 1 }}>
                        <AppText variant="bodyStrong">{row.title}</AppText>
                        <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: 2 }}>
                          {row.id} · {row.specialty} · {row.difficulty}
                        </AppText>
                        <AppText variant="caption" color={colors.textMuted} style={{ marginTop: 2 }}>
                          Updated {formatDateTime(row.updatedAt)}
                        </AppText>
                      </View>
                      <Pill
                        label={row.status === 'published' ? 'Published' : 'Draft'}
                        tone={row.status === 'published' ? 'success' : 'warning'}
                      />
                    </View>
                    <View style={{ flexDirection: 'row', gap: spacing.xs + 2 }}>
                      <Button
                        label="Edit"
                        icon="create-outline"
                        variant="secondary"
                        size="sm"
                        style={{ flex: 1 }}
                        onPress={() => {
                          setDraft(cloneCase(row.caseData));
                          setEditingCloudId(row.id);
                          setJsonText(JSON.stringify(row.caseData, null, 2));
                          setValidation(null);
                          setTab('studio');
                          haptics.tap();
                        }}
                      />
                      <Button
                        label={row.status === 'published' ? 'Unpublish' : 'Publish'}
                        icon={row.status === 'published' ? 'eye-off-outline' : 'cloud-done-outline'}
                        variant="outline"
                        size="sm"
                        style={{ flex: 1 }}
                        onPress={() => {
                          void handleToggleRowStatus(row);
                        }}
                      />
                      <IconButton
                        name="trash-outline"
                        size={38}
                        iconSize={18}
                        color={colors.danger}
                        accessibilityLabel={`Delete ${row.title}`}
                        onPress={() => handleDeleteRow(row)}
                      />
                    </View>
                  </Card>
                ))
              )}
            </View>
          ) : null}
        </ScrollView>

        {/* Sticky Footer for Studio & JSON tabs */}
        {tab !== 'library' ? (
          <View
            style={[
              styles.footer,
              {
                backgroundColor: colors.surface,
                borderTopColor: colors.border,
                paddingBottom: Math.max(insets.bottom, spacing.md),
              },
            ]}
          >
            <Button
              label="Validate"
              icon="shield-checkmark-outline"
              variant="outline"
              size="sm"
              fullWidth={false}
              onPress={() => {
                handleValidate();
              }}
              haptic={false}
            />
            <Button
              label="Save Draft"
              icon="save-outline"
              variant="secondary"
              size="sm"
              loading={saving}
              style={{ flex: 1 }}
              onPress={() => {
                void handleSaveCloud('draft');
              }}
              haptic={false}
            />
            <Button
              label="Publish"
              icon="cloud-upload-outline"
              variant="primary"
              size="sm"
              loading={saving}
              style={{ flex: 1 }}
              onPress={() => {
                void handleSaveCloud('published');
              }}
              haptic={false}
            />
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  subCard: {
    padding: spacing.sm + 2,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  imageBox: {
    padding: spacing.sm + 2,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    gap: spacing.xs + 2,
    marginTop: 4,
  },
  previewImg: {
    width: '100%',
    height: 150,
    borderRadius: radius.sm,
    backgroundColor: '#000',
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm + 2,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
