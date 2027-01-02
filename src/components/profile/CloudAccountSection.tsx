import { Ionicons } from '@expo/vector-icons';
import type { Session } from '@supabase/supabase-js';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  IconBadge,
  Pill,
  SegmentedControl,
  Sheet,
  TextField,
  type SegmentOption,
} from '@/components/ui';
import {
  buildCloudProgressSnapshot,
  mergeProgressSnapshots,
  type UserProfile,
} from '@/engine/cloudSync';
import {
  fetchCurrentUserProfile,
  fetchPublishedCloudCases,
  isSupabaseConfigured,
  pullCloudProgress,
  pushCloudProgress,
  signInWithEmail,
  signOutCloud,
  signUpWithEmail,
  supabase,
} from '@/lib/supabase';
import { useAppStore } from '@/store/useAppStore';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { formatDateTime } from '@/utils/date';
import { haptics } from '@/utils/haptics';
import { AdminCaseStudioSheet } from './AdminCaseStudioSheet';

type AuthMode = 'signin' | 'signup';

const AUTH_MODES: SegmentOption<AuthMode>[] = [
  { value: 'signin', label: 'Sign In' },
  { value: 'signup', label: 'Create Account' },
];

/**
 * Cloud Account, cross-device progress sync, published cloud case sync,
 * and role-gated Admin Case Studio entry point.
 */
export function CloudAccountSection(): React.JSX.Element {
  const { colors } = useTheme();
  const cloudCasesCount = useAppStore((s) => s.cloudCases.length);
  const lastCloudSyncAt = useAppStore((s) => s.lastCloudSyncAt);
  const setCloudCases = useAppStore((s) => s.setCloudCases);
  const applyCloudProgress = useAppStore((s) => s.applyCloudProgress);

  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);

  const [authSheetOpen, setAuthSheetOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [syncing, setSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [studioOpen, setStudioOpen] = useState(false);

  const configured = isSupabaseConfigured();

  const loadProfileFor = useCallback(async (userId: string): Promise<void> => {
    setLoadingProfile(true);
    try {
      const p = await fetchCurrentUserProfile(userId);
      setProfile(p);
    } finally {
      setLoadingProfile(false);
    }
  }, []);

  useEffect(() => {
    if (!supabase) return;
    let active = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      if (data.session?.user?.id) {
        void loadProfileFor(data.session.user.id);
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      if (nextSession?.user?.id) {
        void loadProfileFor(nextSession.user.id);
      } else {
        setProfile(null);
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [loadProfileFor]);

  const handleAuthSubmit = async (): Promise<void> => {
    if (authBusy) return;
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setAuthError('Enter a valid email address.');
      haptics.error();
      return;
    }
    if (password.length < 6) {
      setAuthError('Password must be at least 6 characters.');
      haptics.error();
      return;
    }

    setAuthBusy(true);
    setAuthError(null);
    setAuthNotice(null);
    try {
      const res =
        authMode === 'signin'
          ? await signInWithEmail(cleanEmail, password)
          : await signUpWithEmail(cleanEmail, password, displayName);

      if (!res.ok) {
        setAuthError(res.error);
        haptics.error();
        return;
      }

      if (res.needsEmailConfirmation) {
        setAuthNotice('Account created! Check your email inbox to confirm your address, then sign in.');
        setAuthMode('signin');
        haptics.success();
        return;
      }

      setPassword('');
      setAuthSheetOpen(false);
      setSyncStatus('Signed in! Tap Sync Progress & Cases to back up your data.');
      haptics.success();
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSyncPublicCases = async (): Promise<void> => {
    if (syncing) return;
    setSyncing(true);
    setSyncError(null);
    setSyncStatus(null);
    try {
      const res = await fetchPublishedCloudCases();
      if (!res.ok) {
        setSyncError(res.error);
        haptics.error();
        return;
      }
      setCloudCases(res.cases);
      setSyncStatus(`Synced ${res.cases.length} published cloud ${res.cases.length === 1 ? 'case' : 'cases'}.`);
      haptics.success();
    } finally {
      setSyncing(false);
    }
  };

  const handleFullSync = async (): Promise<void> => {
    if (!session?.user?.id || syncing) return;
    setSyncing(true);
    setSyncError(null);
    setSyncStatus(null);
    try {
      const userId = session.user.id;
      const localSnap = buildCloudProgressSnapshot(useAppStore.getState());

      const [remoteProg, remoteCases] = await Promise.all([
        pullCloudProgress(userId),
        fetchPublishedCloudCases(),
      ]);

      if (!remoteProg.ok) {
        setSyncError(remoteProg.error);
        haptics.error();
        return;
      }

      const merged = mergeProgressSnapshots(localSnap, remoteProg.snapshot);
      const pushed = await pushCloudProgress(userId, merged);
      if (!pushed.ok) {
        setSyncError(pushed.error);
        haptics.error();
        return;
      }

      applyCloudProgress(merged, pushed.updatedAt);

      if (remoteCases.ok) {
        setCloudCases(remoteCases.cases);
      }

      const casesNote = remoteCases.ok ? ` and ${remoteCases.cases.length} cloud cases` : '';
      setSyncStatus(`Progress synced${casesNote}!`);
      haptics.success();
    } finally {
      setSyncing(false);
    }
  };

  const handleSignOut = (): void => {
    Alert.alert('Sign out of CardioPulse Cloud?', 'Your local progress stays safely on this device.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            await signOutCloud();
            setProfile(null);
            setSession(null);
            setStudioOpen(false);
            setSyncStatus('Signed out.');
            haptics.tap();
          })();
        },
      },
    ]);
  };

  if (!configured) {
    return (
      <Card style={{ gap: spacing.xs }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <IconBadge name="cloud-offline-outline" size={38} iconSize={19} />
          <View style={{ flex: 1 }}>
            <AppText variant="bodyStrong">Cloud Backend Not Configured</AppText>
            <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: 2 }}>
              This build has no Supabase URL/key configured yet. Offline play works normally.
            </AppText>
          </View>
        </View>
      </Card>
    );
  }

  const isAdmin = profile?.role === 'admin';

  return (
    <Card style={{ gap: spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <IconBadge
          name={session ? 'cloud-done-outline' : 'cloud-outline'}
          size={40}
          iconSize={20}
          color={isAdmin ? colors.gold : colors.primary}
          soft={isAdmin ? colors.goldSoft : colors.primarySoft}
        />
        <View style={{ flex: 1, marginLeft: spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
            <AppText variant="subheading">
              {session ? profile?.displayName ?? 'Cloud Account' : 'Cloud Account'}
            </AppText>
            {isAdmin ? <Pill label="ADMIN" tone="gold" icon="shield-checkmark" /> : null}
          </View>
          <AppText variant="caption" color={colors.textSecondary} numberOfLines={1} style={{ marginTop: 2 }}>
            {session ? session.user.email ?? 'Signed in' : 'Sign in to back up progress & unlock cloud sync'}
          </AppText>
        </View>
        {loadingProfile ? <ActivityIndicator size="small" color={colors.primary} /> : null}
      </View>

      {syncStatus ? (
        <View style={[styles.banner, { backgroundColor: colors.successSoft, borderColor: colors.success }]}>
          <Ionicons name="checkmark-circle" size={15} color={colors.success} />
          <AppText variant="caption" color={colors.successText} style={{ flex: 1, fontWeight: '600' }}>
            {syncStatus}
          </AppText>
        </View>
      ) : null}

      {syncError ? (
        <View style={[styles.banner, { backgroundColor: colors.dangerSoft, borderColor: colors.danger }]}>
          <Ionicons name="alert-circle" size={15} color={colors.danger} />
          <AppText variant="caption" color={colors.dangerText} style={{ flex: 1, fontWeight: '600' }}>
            {syncError}
          </AppText>
        </View>
      ) : null}

      {session ? (
        <View style={{ gap: spacing.sm }}>
          <View style={[styles.metaRow, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
            <View style={{ flex: 1 }}>
              <AppText variant="caption" color={colors.textMuted}>
                Last Cloud Sync
              </AppText>
              <AppText variant="smallStrong">
                {lastCloudSyncAt ? formatDateTime(lastCloudSyncAt) : 'Not synced yet'}
              </AppText>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <AppText variant="caption" color={colors.textMuted}>
                Cloud Cases
              </AppText>
              <AppText variant="smallStrong">{cloudCasesCount} cached</AppText>
            </View>
          </View>

          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Button
              label={syncing ? 'Syncing…' : 'Sync Progress & Cases'}
              icon="sync-outline"
              loading={syncing}
              style={{ flex: 1 }}
              size="sm"
              onPress={() => {
                void handleFullSync();
              }}
            />
            <Button
              label="Sign Out"
              variant="outline"
              size="sm"
              fullWidth={false}
              onPress={handleSignOut}
            />
          </View>

          {isAdmin ? (
            <Button
              label="Open Admin Case Studio"
              icon="construct-outline"
              variant="secondary"
              size="md"
              onPress={() => {
                haptics.press();
                setStudioOpen(true);
              }}
            />
          ) : null}
        </View>
      ) : (
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button
            label="Sign In / Sign Up"
            icon="log-in-outline"
            size="sm"
            style={{ flex: 1 }}
            onPress={() => {
              setAuthError(null);
              setAuthNotice(null);
              setAuthSheetOpen(true);
            }}
          />
          <Button
            label="Sync Cases"
            icon="cloud-download-outline"
            variant="outline"
            size="sm"
            fullWidth={false}
            loading={syncing}
            onPress={() => {
              void handleSyncPublicCases();
            }}
          />
        </View>
      )}

      <AppText variant="caption" color={colors.textMuted}>
        Cloud sync never uploads your personal Pulse Consult AI API keys.
      </AppText>

      {/* Sign In / Sign Up Sheet */}
      <Sheet
        visible={authSheetOpen}
        onClose={() => setAuthSheetOpen(false)}
        title="CardioPulse Cloud"
        subtitle="Sync progress & published cases across Android and Web"
        footer={
          <Button
            label={authMode === 'signin' ? 'Sign In' : 'Create Account'}
            icon={authMode === 'signin' ? 'log-in-outline' : 'person-add-outline'}
            loading={authBusy}
            onPress={() => {
              void handleAuthSubmit();
            }}
            haptic={false}
          />
        }
      >
        <View style={{ gap: spacing.md, paddingBottom: spacing.lg }}>
          <SegmentedControl
            options={AUTH_MODES}
            value={authMode}
            onChange={(m) => {
              setAuthMode(m);
              setAuthError(null);
              setAuthNotice(null);
            }}
          />

          {authMode === 'signup' ? (
            <TextField
              label="Display Name"
              value={displayName}
              onChangeText={setDisplayName}
              placeholder="Dr. Your Name"
              maxLength={28}
            />
          ) : null}

          <TextField
            label="Email"
            value={email}
            onChangeText={(v) => {
              setEmail(v);
              setAuthError(null);
            }}
            placeholder="you@example.com"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
          />

          <TextField
            label="Password"
            value={password}
            onChangeText={(v) => {
              setPassword(v);
              setAuthError(null);
            }}
            placeholder="Minimum 6 characters"
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry
          />

          {authNotice ? (
            <View style={[styles.banner, { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}>
              <Ionicons name="mail-outline" size={16} color={colors.primary} />
              <AppText variant="caption" color={colors.primarySoftText} style={{ flex: 1 }}>
                {authNotice}
              </AppText>
            </View>
          ) : null}

          {authError ? (
            <View style={[styles.banner, { backgroundColor: colors.dangerSoft, borderColor: colors.danger }]}>
              <Ionicons name="alert-circle" size={16} color={colors.danger} />
              <AppText variant="caption" color={colors.dangerText} style={{ flex: 1 }}>
                {authError}
              </AppText>
            </View>
          ) : null}
        </View>
      </Sheet>

      {/* Sibling Full-Screen Admin Case Studio (never nested inside Sheet) */}
      {isAdmin && session?.user?.id ? (
        <AdminCaseStudioSheet
          visible={studioOpen}
          adminUserId={session.user.id}
          onClose={() => setStudioOpen(false)}
        />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: spacing.sm + 2,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
