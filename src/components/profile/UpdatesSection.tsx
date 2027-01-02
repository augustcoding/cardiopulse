import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import React, { useMemo, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, IconBadge, IconButton, Pill, Sheet, TextField } from '@/components/ui';
import { SPECIALTY_META } from '@/data/specialties';
import {
  DEFAULT_CASES_FEED_PATH,
  DEFAULT_GITHUB_REPO,
  checkAppUpdate,
  fetchRemoteCases,
  formatBytes,
  normalizeGithubRepo,
  type AppUpdateInfo,
  type RemoteCasesSyncResult,
} from '@/engine/githubSync';
import { useAllCases, useAppStore } from '@/store/useAppStore';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import type { ClinicalCase } from '@/types/case';
import { formatDateTime } from '@/utils/date';
import { haptics } from '@/utils/haptics';

function getCurrentAppVersion(): string {
  const fromConfig = Constants.expoConfig?.version;
  if (typeof fromConfig === 'string' && fromConfig.trim().length > 0) return fromConfig.trim();
  return '1.2.2';
}

/**
 * On-demand GitHub Releases app updater & `cases-feed/` remote case importer.
 * Never makes background network calls — only runs when the user taps Check.
 */
export function UpdatesSection(): React.JSX.Element {
  const { colors } = useTheme();
  const allCases = useAllCases();
  const githubRepo = useAppStore((s) => s.settings.githubRepo);
  const lastGithubSyncAt = useAppStore((s) => s.settings.lastGithubSyncAt);
  const setGithubRepo = useAppStore((s) => s.setGithubRepo);
  const markGithubSynced = useAppStore((s) => s.markGithubSynced);
  const addCustomCases = useAppStore((s) => s.addCustomCases);

  const currentVersion = useMemo(() => getCurrentAppVersion(), []);
  const existingIds = useMemo(() => allCases.map((c) => c.id), [allCases]);

  const [checking, setChecking] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<AppUpdateInfo | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);

  const [casesSync, setCasesSync] = useState<RemoteCasesSyncResult | null>(null);
  const [casesError, setCasesError] = useState<string | null>(null);
  const [importedBanner, setImportedBanner] = useState<string | null>(null);

  const [repoSheetOpen, setRepoSheetOpen] = useState(false);
  const [repoDraft, setRepoDraft] = useState(githubRepo);
  const [repoDraftError, setRepoDraftError] = useState<string | null>(null);

  const pendingNewCases = useMemo<ClinicalCase[]>(() => {
    if (!casesSync) return [];
    const installed = new Set(existingIds);
    return casesSync.newCases.filter((c) => !installed.has(c.id));
  }, [casesSync, existingIds]);

  const handleCheckAll = async (): Promise<void> => {
    if (checking) return;
    setChecking(true);
    setUpdateError(null);
    setCasesError(null);
    setImportedBanner(null);

    try {
      const [appRes, feedRes] = await Promise.all([
        checkAppUpdate(githubRepo, currentVersion),
        fetchRemoteCases(githubRepo, existingIds),
      ]);

      if (appRes.ok) {
        setUpdateInfo(appRes.info);
      } else {
        setUpdateInfo(null);
        setUpdateError(appRes.error);
      }

      if (feedRes.ok) {
        setCasesSync(feedRes);
      } else {
        setCasesSync(null);
        setCasesError(feedRes.error);
      }

      if (appRes.ok || feedRes.ok) {
        markGithubSynced();
        if ((appRes.ok && appRes.info.hasUpdate) || (feedRes.ok && feedRes.newCases.length > 0)) {
          haptics.success();
        } else {
          haptics.tap();
        }
      } else {
        haptics.error();
      }
    } finally {
      setChecking(false);
    }
  };

  const handleDownloadApk = async (): Promise<void> => {
    const targetUrl = updateInfo?.apkUrl ?? updateInfo?.releaseUrl;
    if (!targetUrl) return;
    haptics.press();
    try {
      await Linking.openURL(targetUrl);
    } catch {
      setUpdateError('Could not open the download link on this device.');
    }
  };

  const handleOpenReleasePage = async (): Promise<void> => {
    if (!updateInfo?.releaseUrl) return;
    haptics.tap();
    try {
      await Linking.openURL(updateInfo.releaseUrl);
    } catch {
      setUpdateError('Could not open GitHub Releases in your browser.');
    }
  };

  const handleImportNewCases = (): void => {
    if (pendingNewCases.length === 0) return;
    addCustomCases(pendingNewCases);
    const titles = pendingNewCases.map((c) => `"${c.title}"`).join(', ');
    setImportedBanner(
      `Imported ${pendingNewCases.length} new ${pendingNewCases.length === 1 ? 'case' : 'cases'} from GitHub: ${titles}. Find them in Mastery Mode and Clinical Mode.`,
    );
    haptics.success();
  };

  const openRepoSheet = (): void => {
    setRepoDraft(githubRepo);
    setRepoDraftError(null);
    setRepoSheetOpen(true);
  };

  const saveRepo = (): void => {
    const normalized = normalizeGithubRepo(repoDraft);
    if (!normalized) {
      setRepoDraftError('Enter "owner/repo" or a full GitHub URL (e.g. augustcoding/cardiopulse).');
      haptics.error();
      return;
    }
    setGithubRepo(normalized);
    setRepoSheetOpen(false);
    setUpdateInfo(null);
    setCasesSync(null);
    setUpdateError(null);
    setCasesError(null);
    setImportedBanner(null);
    haptics.success();
  };

  const sizeLabel = updateInfo ? formatBytes(updateInfo.apkSizeBytes) : '';

  return (
    <View style={{ gap: spacing.md }}>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <IconBadge name="cloud-download-outline" size={42} iconSize={21} color={colors.primary} soft={colors.primarySoft} />
          <View style={{ flex: 1, marginLeft: spacing.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <AppText variant="subheading">GitHub Updates & Sync</AppText>
              <Pill label={`v${currentVersion}`} tone="primary" />
            </View>
            <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: 2 }} numberOfLines={1}>
              github.com/{githubRepo}
            </AppText>
          </View>
          <IconButton
            name="settings-outline"
            onPress={openRepoSheet}
            accessibilityLabel="Configure GitHub repository"
            size={34}
            iconSize={17}
            color={colors.textSecondary}
          />
        </View>

        <AppText variant="small" color={colors.textSecondary} style={{ marginTop: spacing.sm }}>
          Checks your GitHub repository on demand for newer Android APK releases and new case JSON files in{' '}
          <AppText variant="smallStrong" color={colors.text}>
            {DEFAULT_CASES_FEED_PATH}/
          </AppText>
          . Zero background network calls.
        </AppText>

        {lastGithubSyncAt ? (
          <AppText variant="caption" color={colors.textMuted} style={{ marginTop: spacing.xs }}>
            Last checked: {formatDateTime(lastGithubSyncAt)}
          </AppText>
        ) : null}

        <Button
          label={checking ? 'Checking GitHub…' : 'Check Updates & New Cases'}
          icon="sync-outline"
          loading={checking}
          onPress={() => {
            void handleCheckAll();
          }}
          style={{ marginTop: spacing.md }}
        />

        {/* ---------------------------------------------------------- App Update Status */}
        {updateError ? (
          <View style={[styles.banner, { backgroundColor: colors.dangerSoft, borderColor: colors.danger }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Ionicons name="alert-circle-outline" size={17} color={colors.danger} />
              <AppText variant="smallStrong" color={colors.dangerText} style={{ marginLeft: 6, flex: 1 }}>
                App update check failed
              </AppText>
            </View>
            <AppText variant="caption" color={colors.dangerText} style={{ marginTop: 4 }}>
              {updateError}
            </AppText>
          </View>
        ) : null}

        {updateInfo ? (
          <View
            style={[
              styles.banner,
              updateInfo.hasUpdate
                ? { backgroundColor: colors.accentSoft, borderColor: colors.accent }
                : { backgroundColor: colors.successSoft, borderColor: colors.success },
            ]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                <Ionicons
                  name={updateInfo.hasUpdate ? 'arrow-up-circle' : 'checkmark-circle'}
                  size={19}
                  color={updateInfo.hasUpdate ? colors.accent : colors.success}
                />
                <AppText
                  variant="bodyStrong"
                  color={updateInfo.hasUpdate ? colors.accentText : colors.successText}
                  style={{ marginLeft: 6, flex: 1 }}
                >
                  {updateInfo.hasUpdate ? `Update available: v${updateInfo.latestVersion}` : `App is up to date (v${currentVersion})`}
                </AppText>
              </View>
              {sizeLabel ? <Pill label={sizeLabel} tone={updateInfo.hasUpdate ? 'accent' : 'success'} /> : null}
            </View>

            {updateInfo.hasUpdate ? (
              <>
                <AppText variant="caption" color={colors.accentText} style={{ marginTop: 4 }}>
                  {updateInfo.releaseName}
                  {updateInfo.publishedAt ? ` · Released ${formatDateTime(updateInfo.publishedAt)}` : ''}
                </AppText>
                {updateInfo.releaseNotes.length > 0 ? (
                  <AppText variant="caption" color={colors.accentText} style={{ marginTop: 6, opacity: 0.9 }} numberOfLines={5}>
                    {updateInfo.releaseNotes}
                  </AppText>
                ) : null}
                <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md }}>
                  <Button
                    label={updateInfo.apkUrl ? 'Download APK' : 'Open Release'}
                    icon="download-outline"
                    size="sm"
                    onPress={() => {
                      void handleDownloadApk();
                    }}
                    style={{ flex: 1 }}
                  />
                  {updateInfo.apkUrl && updateInfo.releaseUrl ? (
                    <Button
                      label="Notes"
                      icon="open-outline"
                      variant="outline"
                      size="sm"
                      fullWidth={false}
                      onPress={() => {
                        void handleOpenReleasePage();
                      }}
                    />
                  ) : null}
                </View>
              </>
            ) : (
              <AppText variant="caption" color={colors.successText} style={{ marginTop: 4 }}>
                Latest GitHub release is {updateInfo.tagName}.
              </AppText>
            )}
          </View>
        ) : null}

        {/* ---------------------------------------------------------- Remote Cases Feed Status */}
        {casesError ? (
          <View style={[styles.banner, { backgroundColor: colors.dangerSoft, borderColor: colors.danger }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Ionicons name="alert-circle-outline" size={17} color={colors.danger} />
              <AppText variant="smallStrong" color={colors.dangerText} style={{ marginLeft: 6, flex: 1 }}>
                GitHub case sync failed
              </AppText>
            </View>
            <AppText variant="caption" color={colors.dangerText} style={{ marginTop: 4 }}>
              {casesError}
            </AppText>
          </View>
        ) : null}

        {importedBanner ? (
          <View style={[styles.banner, { backgroundColor: colors.successSoft, borderColor: colors.success }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Ionicons name="checkmark-circle" size={18} color={colors.success} />
              <AppText variant="smallStrong" color={colors.successText} style={{ marginLeft: 6, flex: 1 }}>
                Cases imported!
              </AppText>
            </View>
            <AppText variant="caption" color={colors.successText} style={{ marginTop: 4 }}>
              {importedBanner}
            </AppText>
          </View>
        ) : null}

        {casesSync ? (
          <View
            style={[
              styles.banner,
              pendingNewCases.length > 0
                ? { backgroundColor: colors.primarySoft, borderColor: colors.primary }
                : { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
            ]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                <Ionicons
                  name={pendingNewCases.length > 0 ? 'sparkles-outline' : 'checkmark-done-outline'}
                  size={18}
                  color={pendingNewCases.length > 0 ? colors.primarySoftText : colors.textSecondary}
                />
                <AppText
                  variant="bodyStrong"
                  color={pendingNewCases.length > 0 ? colors.primarySoftText : colors.text}
                  style={{ marginLeft: 6, flex: 1 }}
                >
                  {pendingNewCases.length > 0
                    ? `${pendingNewCases.length} new ${pendingNewCases.length === 1 ? 'case' : 'cases'} ready from GitHub`
                    : casesSync.filesScanned === 0
                      ? 'No case files in cases-feed/ yet'
                      : 'All GitHub cases are already installed'}
                </AppText>
              </View>
            </View>

            <AppText
              variant="caption"
              color={pendingNewCases.length > 0 ? colors.primarySoftText : colors.textSecondary}
              style={{ marginTop: 3 }}
            >
              Scanned {casesSync.filesScanned} JSON {casesSync.filesScanned === 1 ? 'file' : 'files'} in {DEFAULT_CASES_FEED_PATH}/
              {casesSync.alreadyInstalledCount > 0 ? ` · ${casesSync.alreadyInstalledCount} already installed` : ''}.
            </AppText>

            {pendingNewCases.length > 0 ? (
              <View style={{ gap: spacing.xs + 2, marginTop: spacing.sm }}>
                {pendingNewCases.map((c) => {
                  const meta = SPECIALTY_META[c.specialty];
                  return (
                    <View key={c.id} style={[styles.casePreviewRow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                      <View style={{ flex: 1 }}>
                        <AppText variant="smallStrong" numberOfLines={1}>
                          {c.title}
                        </AppText>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 4 }}>
                          <Pill label={c.specialty} color={meta.color} soft={meta.soft} />
                          <Pill label={c.difficulty} tone="neutral" />
                          {c.followUp ? <Pill label="Follow-Up" tone="accent" icon="arrow-redo-outline" /> : null}
                        </View>
                      </View>
                    </View>
                  );
                })}
                <Button
                  label={`Import ${pendingNewCases.length} New ${pendingNewCases.length === 1 ? 'Case' : 'Cases'}`}
                  icon="add-circle-outline"
                  size="sm"
                  onPress={handleImportNewCases}
                  haptic={false}
                  style={{ marginTop: spacing.xs }}
                />
              </View>
            ) : null}

            {casesSync.fileErrors.length > 0 ? (
              <View style={{ marginTop: spacing.sm, gap: 2 }}>
                <AppText variant="caption" color={colors.danger} style={{ fontWeight: '700' }}>
                  Some files had validation errors:
                </AppText>
                {casesSync.fileErrors.slice(0, 4).map((err, i) => (
                  <AppText key={i} variant="caption" color={colors.danger}>
                    • {err}
                  </AppText>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}
      </Card>

      {/* ---------------------------------------------------------- Configure GitHub Repo Sheet */}
      <Sheet
        visible={repoSheetOpen}
        onClose={() => setRepoSheetOpen(false)}
        title="GitHub Sync Source"
        subtitle="Repository checked for Android APK releases and cases-feed/*.json"
        footer={
          <View style={{ gap: spacing.sm }}>
            <Button label="Save Repository" icon="checkmark" onPress={saveRepo} haptic={false} />
            {githubRepo !== DEFAULT_GITHUB_REPO ? (
              <Button
                label={`Reset to ${DEFAULT_GITHUB_REPO}`}
                variant="ghost"
                size="sm"
                onPress={() => {
                  setRepoDraft(DEFAULT_GITHUB_REPO);
                  setRepoDraftError(null);
                }}
              />
            ) : null}
          </View>
        }
      >
        <TextField
          label="GitHub repository (owner/repo)"
          value={repoDraft}
          onChangeText={(v) => {
            setRepoDraft(v);
            setRepoDraftError(null);
          }}
          placeholder={DEFAULT_GITHUB_REPO}
          autoCapitalize="none"
          autoCorrect={false}
          error={repoDraftError ?? undefined}
          hint={`App updates read GitHub Releases; new cases read ${DEFAULT_CASES_FEED_PATH}/*.json from this public repo.`}
        />
        <View style={{ height: spacing.lg }} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  casePreviewRow: {
    padding: spacing.sm + 2,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
