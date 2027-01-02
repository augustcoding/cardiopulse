import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, usePreventRemove, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BriefStep } from '@/components/case/BriefStep';
import { CaseConsultDrawer } from '@/components/case/CaseConsultDrawer';
import { DiagnosisStep } from '@/components/case/DiagnosisStep';
import { InvestigationsStep } from '@/components/case/InvestigationsStep';
import { ManagementStep } from '@/components/case/ManagementStep';
import { PatientChartSheet } from '@/components/case/PatientChartSheet';
import { SummaryStep } from '@/components/case/SummaryStep';
import { AppText, Button, EmptyState, IconButton, Pill } from '@/components/ui';
import { SPECIALTY_META } from '@/data/specialties';
import { buildCaseConsultContext } from '@/engine/caseConsult';
import { askMedicalAssistant } from '@/engine/medicalChat';
import { pickClinicalCase } from '@/engine/selection';
import { MAX_CHAT_MESSAGES, useAllCases, useAppStore } from '@/store/useAppStore';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';
import type { ClinicalCase } from '@/types/case';
import type { CaseConsultStep, ChatMessage } from '@/types/chat';
import type { CaseResult } from '@/types/progress';
import { haptics } from '@/utils/haptics';

type Step = CaseConsultStep;

function createChatId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
}

const STEP_NAMES: Record<Step, string> = {
  1: 'Patient Brief',
  2: 'Order Investigations',
  3: 'Diagnosis',
  4: 'Management',
  5: 'Score & Review',
};

const STEP_COUNT = 5;

export default function CaseScreen(): React.JSX.Element {
  const params = useLocalSearchParams<{ id?: string }>();
  const rawId = params.id;
  const caseId = typeof rawId === 'string' ? rawId : Array.isArray(rawId) ? rawId[0] ?? '' : '';
  const allCases = useAllCases();

  const caseData = useMemo(() => allCases.find((c) => c.id === caseId), [allCases, caseId]);

  if (!caseData) {
    return <MissingCase />;
  }

  // Re-mounting via key guarantees a clean session whenever the case changes
  // (e.g. after navigating to a follow-up visit or "Another Case").
  return <CaseSession key={caseData.id} caseData={caseData} />;
}

function MissingCase(): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, justifyContent: 'center', padding: spacing.xl }}>
      <EmptyState
        icon="alert-circle-outline"
        title="Case not found"
        message="This case may have been removed from your custom case bank, or the link is out of date."
        actionLabel="Back to Home"
        actionIcon="home-outline"
        onAction={() => {
          if (router.canGoBack()) router.back();
          else router.replace('/');
        }}
      />
    </View>
  );
}

function CaseSession({ caseData }: { caseData: ClinicalCase }): React.JSX.Element {
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollViewInstance>(null);

  const recordCaseAttempt = useAppStore((s) => s.recordCaseAttempt);
  const getAllCases = useAppStore((s) => s.getAllCases);
  const caseResults = useAppStore((s) => s.caseResults);
  const aiChatSettings = useAppStore((s) => s.settings.aiChat);
  const allCases = useAllCases();

  const [step, setStep] = useState<Step>(1);
  const [orderedIds, setOrderedIds] = useState<string[]>([]);
  const [revealedReports, setRevealedReports] = useState<Record<string, boolean>>({});
  const [selectedDiagnosisId, setSelectedDiagnosisId] = useState<string | null>(null);
  const [selectedComorbidityIds, setSelectedComorbidityIds] = useState<string[]>([]);
  const [selectedManagementIds, setSelectedManagementIds] = useState<string[]>([]);
  const [result, setResult] = useState<CaseResult | null>(null);
  const [attemptSeq, setAttemptSeq] = useState(0);
  const [chartOpen, setChartOpen] = useState(false);
  const [consultOpen, setConsultOpen] = useState(false);
  const [caseChatMessages, setCaseChatMessages] = useState<ChatMessage[]>([]);
  const [consultLoading, setConsultLoading] = useState(false);
  const [consultLoadingStatus, setConsultLoadingStatus] = useState('Searching PubMed & Europe PMC…');
  const [allowLeave, setAllowLeave] = useState(false);

  const consultGenRef = useRef(0);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const caseContext = useMemo(
    () =>
      buildCaseConsultContext({
        caseData,
        step,
        orderedIds,
        revealedReports,
        selectedDiagnosisId,
        selectedComorbidityIds,
        selectedManagementIds,
        result,
      }),
    [
      caseData,
      step,
      orderedIds,
      revealedReports,
      selectedDiagnosisId,
      selectedComorbidityIds,
      selectedManagementIds,
      result,
    ],
  );

  const userTurnsCount = useMemo(
    () => caseChatMessages.filter((m) => m.role === 'user').length,
    [caseChatMessages],
  );

  const scored = step === 5 && result !== null;
  const hasProgress =
    step > 1 ||
    orderedIds.length > 0 ||
    selectedDiagnosisId !== null ||
    selectedComorbidityIds.length > 0 ||
    selectedManagementIds.length > 0;

  // ------------------------------------------------------------------ exit handling
  const exitAlertOpenRef = useRef(false);

  const leaveNow = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, [router]);

  const shouldPrevent = hasProgress && !scored && !allowLeave;

  /** Shows the exit confirmation once at a time; `onConfirm` performs the actual leave. */
  const runExitFlow = useCallback((onConfirm: () => void) => {
    if (exitAlertOpenRef.current) return;
    exitAlertOpenRef.current = true;
    haptics.tap();
    Alert.alert(
      'Leave this case?',
      'Your answers in this case will be lost. You can restart it any time.',
      [
        {
          text: 'Keep going',
          style: 'cancel',
          onPress: () => {
            exitAlertOpenRef.current = false;
          },
        },
        {
          text: 'Leave case',
          style: 'destructive',
          onPress: () => {
            exitAlertOpenRef.current = false;
            onConfirm();
          },
        },
      ],
      {
        cancelable: true,
        onDismiss: () => {
          exitAlertOpenRef.current = false;
        },
      },
    );
  }, []);

  // Any blocked removal (hardware back routed through navigation, gestures) → confirm, then repeat.
  const disablePrevention = usePreventRemove(shouldPrevent, ({ repeat }) => {
    runExitFlow(() => {
      setAllowLeave(true);
      repeat();
    });
  });

  const confirmExit = useCallback(() => {
    runExitFlow(() => {
      setAllowLeave(true);
      disablePrevention();
      leaveNow();
    });
  }, [disablePrevention, leaveNow, runExitFlow]);

  const goToStep = useCallback((next: Step) => {
    setStep(next);
    requestAnimationFrame(() => scrollRef.current?.scrollTo({ y: 0, animated: false }));
  }, []);

  // Hardware back: close Pulse Consult overlay first, then step backwards; confirm exit only at step 1.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (consultOpen) {
        haptics.tap();
        setConsultOpen(false);
        return true;
      }
      if (step === 5) return false; // summary: allow normal navigation
      if (step > 1) {
        haptics.tap();
        goToStep((step - 1) as Step);
        return true;
      }
      if (hasProgress) {
        confirmExit();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [confirmExit, consultOpen, goToStep, hasProgress, step]);

  const handleHeaderBack = useCallback(() => {
    if (step > 1 && step < 5) {
      haptics.tap();
      goToStep((step - 1) as Step);
      return;
    }
    if (step === 5) {
      haptics.tap();
      leaveNow();
      return;
    }
    if (hasProgress) confirmExit();
    else leaveNow();
  }, [confirmExit, goToStep, hasProgress, leaveNow, step]);

  // ------------------------------------------------------------------ step handlers
  const handleOrder = useCallback((testId: string) => {
    setOrderedIds((prev) => (prev.includes(testId) ? prev : [...prev, testId]));
  }, []);

  const handleToggleRevealReport = useCallback((testId: string) => {
    setRevealedReports((prev) => ({ ...prev, [testId]: !prev[testId] }));
  }, []);

  const handleSendCaseQuestion = useCallback(
    async (text: string): Promise<void> => {
      const trimmed = text.trim();
      if (!trimmed || consultLoading) return;

      haptics.press();
      const gen = consultGenRef.current;
      const historyBefore = caseChatMessages;
      const userMsg: ChatMessage = {
        id: createChatId('case-user'),
        role: 'user',
        content: trimmed,
        createdAt: new Date().toISOString(),
      };

      setCaseChatMessages((prev) => [...prev, userMsg].slice(-MAX_CHAT_MESSAGES));
      setConsultLoading(true);
      setConsultLoadingStatus('Searching PubMed & Europe PMC…');

      try {
        const assistantMsg = await askMedicalAssistant({
          question: trimmed,
          history: historyBefore,
          allCases,
          settings: aiChatSettings,
          caseContext,
          onStatus: (status) => {
            if (mountedRef.current && consultGenRef.current === gen) {
              setConsultLoadingStatus(status);
            }
          },
        });
        if (!mountedRef.current || consultGenRef.current !== gen) return;
        setCaseChatMessages((prev) => [...prev, assistantMsg].slice(-MAX_CHAT_MESSAGES));
        if (assistantMsg.mode === 'no_evidence' || assistantMsg.mode === 'error') {
          haptics.tap();
        } else {
          haptics.success();
        }
      } catch {
        if (!mountedRef.current || consultGenRef.current !== gen) return;
        setCaseChatMessages((prev) =>
          [
            ...prev,
            {
              id: createChatId('case-err'),
              role: 'assistant' as const,
              createdAt: new Date().toISOString(),
              mode: 'error' as const,
              providerLabel: 'Verified Source Guard',
              sources: [],
              content:
                '**Could Not Complete Evidence Lookup**\n\nAn unexpected error occurred while contacting verified medical literature services. Please check your connection and try again.',
            },
          ].slice(-MAX_CHAT_MESSAGES),
        );
        haptics.error();
      } finally {
        if (mountedRef.current && consultGenRef.current === gen) {
          setConsultLoading(false);
        }
      }
    },
    [aiChatSettings, allCases, caseChatMessages, caseContext, consultLoading],
  );

  const handleClearCaseChat = useCallback(() => {
    consultGenRef.current += 1;
    setCaseChatMessages([]);
    setConsultLoading(false);
  }, []);

  const handleSelectDiagnosis = useCallback((id: string) => {
    setSelectedDiagnosisId(id);
  }, []);

  const handleToggleComorbidity = useCallback((id: string) => {
    setSelectedComorbidityIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }, []);

  const handleToggleManagement = useCallback((id: string) => {
    setSelectedManagementIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }, []);

  const resetSession = useCallback(() => {
    consultGenRef.current += 1;
    setStep(1);
    setOrderedIds([]);
    setRevealedReports({});
    setSelectedDiagnosisId(null);
    setSelectedComorbidityIds([]);
    setSelectedManagementIds([]);
    setResult(null);
    setConsultOpen(false);
    setCaseChatMessages([]);
    setConsultLoading(false);
    setAllowLeave(false);
    setAttemptSeq((n) => n + 1);
    requestAnimationFrame(() => scrollRef.current?.scrollTo({ y: 0, animated: false }));
  }, []);

  const handleSubmit = useCallback(() => {
    if (selectedManagementIds.length === 0) return;
    const nextResult = recordCaseAttempt(caseData, {
      orderedInvestigationIds: orderedIds,
      selectedDiagnosisId,
      selectedComorbidityIds,
      selectedManagementIds,
    });
    setResult(nextResult);
    setAttemptSeq((n) => n + 1);
    goToStep(5);
  }, [caseData, goToStep, orderedIds, recordCaseAttempt, selectedComorbidityIds, selectedDiagnosisId, selectedManagementIds]);

  const handleNextCase = useCallback(() => {
    const next = pickClinicalCase(getAllCases(), caseResults, caseData.id);
    if (!next) {
      router.replace('/');
      return;
    }
    router.replace({ pathname: '/case/[id]', params: { id: next.id } });
  }, [caseData.id, caseResults, getAllCases, router]);

  const handlePlayFollowUp = useCallback(
    (followUp: ClinicalCase) => {
      router.replace({ pathname: '/case/[id]', params: { id: followUp.id } });
    },
    [router],
  );

  // ------------------------------------------------------------------ CTA config
  let ctaLabel = 'Continue';
  let ctaIcon: keyof typeof Ionicons.glyphMap = 'arrow-forward';
  let ctaDisabled = false;
  let onCta = (): void => undefined;

  if (step === 1) {
    ctaLabel = 'Begin Workup';
    ctaIcon = 'arrow-forward';
    onCta = () => {
      haptics.press();
      goToStep(2);
    };
  } else if (step === 2) {
    ctaLabel = orderedIds.length === 0 ? 'Order a test first' : `Diagnose (${orderedIds.length} ordered)`;
    ctaIcon = 'arrow-forward';
    ctaDisabled = orderedIds.length === 0;
    onCta = () => {
      haptics.press();
      goToStep(3);
    };
  } else if (step === 3) {
    ctaLabel = selectedDiagnosisId === null ? 'Select a diagnosis' : 'Choose Management';
    ctaIcon = 'arrow-forward';
    ctaDisabled = selectedDiagnosisId === null;
    onCta = () => {
      haptics.press();
      goToStep(4);
    };
  } else if (step === 4) {
    ctaLabel = selectedManagementIds.length === 0 ? 'Select an action' : 'Submit & Review';
    ctaIcon = 'checkmark-circle-outline';
    ctaDisabled = selectedManagementIds.length === 0;
    onCta = handleSubmit;
  } else {
    ctaLabel = 'Done';
    ctaIcon = 'checkmark';
    onCta = () => {
      haptics.tap();
      leaveNow();
    };
  }

  const meta = SPECIALTY_META[caseData.specialty];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {/* ---------------------------------------------------------- Header */}
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm, backgroundColor: colors.bg }]}>
        <View style={styles.headerRow}>
          <IconButton
            name={step > 1 && step < 5 ? 'chevron-back' : 'close'}
            onPress={handleHeaderBack}
            accessibilityLabel={step > 1 && step < 5 ? 'Previous step' : 'Leave case'}
            size={38}
            iconSize={22}
          />
          <View style={{ flex: 1, marginHorizontal: spacing.sm }}>
            <AppText variant="smallStrong" numberOfLines={1}>
              {caseData.title}
            </AppText>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2, gap: 6 }}>
              <View style={[styles.metaDot, { backgroundColor: meta.color }]} />
              <AppText variant="caption" color={colors.textSecondary} numberOfLines={1} style={{ flexShrink: 1 }}>
                {caseData.specialty} · {caseData.difficulty}
                {caseData.isFollowUp ? ' · Follow-Up Visit' : ''}
              </AppText>
            </View>
          </View>
          <Pill label={`Step ${step}/${STEP_COUNT}`} tone="primary" />
        </View>

        <View style={styles.progressRow}>
          {Array.from({ length: STEP_COUNT }, (_, i) => {
            const index = (i + 1) as Step;
            const done = index < step || (index === step && step === 5);
            const active = index === step;
            return (
              <View
                key={index}
                style={[
                  styles.progressSegment,
                  {
                    backgroundColor: active ? colors.primary : done ? colors.primary : colors.surfaceAlt,
                    opacity: index < step ? 0.5 : 1,
                  },
                ]}
              />
            );
          })}
        </View>
        <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: 6 }}>
          {step === 5 ? 'Review your performance and lock in the learning points' : `Step ${step} of ${STEP_COUNT} · ${STEP_NAMES[step]}`}
        </AppText>
      </View>

      {/* ---------------------------------------------------------- Content */}
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xxl }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {step === 1 ? <BriefStep caseData={caseData} /> : null}

        {step === 2 ? (
          <InvestigationsStep
            caseId={caseData.id}
            investigations={caseData.investigations}
            orderedIds={orderedIds}
            onOrder={handleOrder}
            revealedReports={revealedReports}
            onToggleRevealReport={handleToggleRevealReport}
          />
        ) : null}

        {step === 3 ? (
          <DiagnosisStep
            caseData={caseData}
            selectedDiagnosisId={selectedDiagnosisId}
            selectedComorbidityIds={selectedComorbidityIds}
            onSelectDiagnosis={handleSelectDiagnosis}
            onToggleComorbidity={handleToggleComorbidity}
          />
        ) : null}

        {step === 4 ? (
          <ManagementStep
            caseData={caseData}
            selectedIds={selectedManagementIds}
            onToggle={handleToggleManagement}
            onOpenChart={() => setChartOpen(true)}
          />
        ) : null}

        {step === 5 && result ? (
          <SummaryStep
            key={`attempt-${attemptSeq}`}
            caseData={caseData}
            result={result}
            answers={{
              orderedInvestigationIds: orderedIds,
              selectedDiagnosisId,
              selectedComorbidityIds,
              selectedManagementIds,
            }}
            onPlayFollowUp={handlePlayFollowUp}
            onReplay={resetSession}
            onNextCase={handleNextCase}
          />
        ) : null}
      </ScrollView>

      {/* ---------------------------------------------------------- Persistent footer */}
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
        <Pressable
          onPress={() => {
            haptics.tap();
            setConsultOpen(false);
            setChartOpen(true);
          }}
          accessibilityRole="button"
          accessibilityLabel="View patient chart"
          style={({ pressed }) => [
            styles.toolTile,
            { backgroundColor: colors.surfaceAlt, borderColor: colors.border, opacity: pressed ? 0.75 : 1 },
          ]}
        >
          <Ionicons name="clipboard-outline" size={18} color={colors.primary} />
          <AppText variant="caption" color={colors.primary} style={styles.toolLabel} numberOfLines={1}>
            Chart
          </AppText>
        </Pressable>

        <Pressable
          onPress={() => {
            haptics.tap();
            setChartOpen(false);
            setConsultOpen(true);
          }}
          accessibilityRole="button"
          accessibilityLabel="Open Pulse Consult companion"
          style={({ pressed }) => [
            styles.toolTile,
            {
              backgroundColor: caseChatMessages.length > 0 ? colors.primarySoft : colors.surfaceAlt,
              borderColor: caseChatMessages.length > 0 ? colors.primary : colors.border,
              opacity: pressed ? 0.75 : 1,
            },
          ]}
        >
          {consultLoading ? (
            <ActivityIndicator size="small" color={colors.primary} style={{ transform: [{ scale: 0.78 }] }} />
          ) : (
            <Ionicons
              name="chatbubble-ellipses-outline"
              size={18}
              color={caseChatMessages.length > 0 ? colors.primarySoftText : colors.primary}
            />
          )}
          <AppText
            variant="caption"
            color={caseChatMessages.length > 0 ? colors.primarySoftText : colors.primary}
            style={styles.toolLabel}
            numberOfLines={1}
          >
            Consult
          </AppText>
          {userTurnsCount > 0 && !consultLoading ? (
            <View style={[styles.toolBadge, { backgroundColor: colors.primary }]}>
              <AppText variant="caption" color={colors.onPrimary} style={styles.toolBadgeText}>
                {userTurnsCount > 9 ? '9+' : userTurnsCount}
              </AppText>
            </View>
          ) : null}
        </Pressable>

        <Button
          label={ctaLabel}
          iconRight={ctaIcon}
          onPress={onCta}
          disabled={ctaDisabled}
          size="md"
          style={{ flex: 1, paddingHorizontal: spacing.md }}
          haptic={false}
        />
      </View>

      <PatientChartSheet
        visible={chartOpen}
        onClose={() => setChartOpen(false)}
        title={`${caseData.title} · ${caseData.isFollowUp ? 'Follow-Up' : caseData.specialty}`}
        brief={caseData.brief}
      />

      <CaseConsultDrawer
        visible={consultOpen}
        onClose={() => setConsultOpen(false)}
        caseContext={caseContext}
        messages={caseChatMessages}
        loading={consultLoading}
        loadingStatus={consultLoadingStatus}
        onSend={handleSendCaseQuestion}
        onClear={handleClearCaseChat}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  metaDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  progressRow: {
    flexDirection: 'row',
    gap: 5,
    marginTop: spacing.md,
  },
  progressSegment: {
    flex: 1,
    height: 5,
    borderRadius: 3,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  toolTile: {
    width: 56,
    height: 48,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  toolLabel: {
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '700',
  },
  toolBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  toolBadgeText: {
    fontSize: 9,
    lineHeight: 11,
    fontWeight: '800',
  },
});
