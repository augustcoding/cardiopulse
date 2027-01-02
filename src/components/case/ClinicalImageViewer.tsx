import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, Button, Pill } from '@/components/ui';
import { resolveClinicalImageSource } from '@/data/clinicalImages';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import type { ImageModality, InvestigationImage } from '@/types/case';
import { haptics } from '@/utils/haptics';

const ZOOM_LEVELS = [1, 2, 3] as const;
type ZoomLevel = (typeof ZOOM_LEVELS)[number];

export function modalityAspectRatio(modality: ImageModality): number {
  if (modality === 'ECG') return 16 / 9;
  if (modality === 'X-Ray') return 4 / 3;
  return 4 / 3;
}

export interface ClinicalImageModalProps {
  visible: boolean;
  image: InvestigationImage | null;
  title: string;
  report?: string;
  reportRevealed?: boolean;
  onToggleReport?: () => void;
  onClose: () => void;
}

/**
 * Fullscreen dark medical lightbox with 1×/2×/3× pan-and-zoom inspection,
 * report reveal toggle (for interpret-first reading), and source attribution.
 */
export function ClinicalImageModal({
  visible,
  image,
  title,
  report,
  reportRevealed = true,
  onToggleReport,
  onClose,
}: ClinicalImageModalProps): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [zoom, setZoom] = useState<ZoomLevel>(1);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  const source = image ? resolveClinicalImageSource(image) : null;
  const isRemote = Boolean(image && !image.assetKey && image.url);
  const baseWidth = Math.max(260, width - spacing.md * 2);
  const baseHeight = Math.max(220, height * 0.56);

  const handleClose = (): void => {
    setZoom(1);
    setFailed(false);
    onClose();
  };

  const handleOpenSource = async (): Promise<void> => {
    if (!image?.sourceUrl) return;
    haptics.tap();
    try {
      await Linking.openURL(image.sourceUrl);
    } catch {
      // Ignore if device cannot open browser
    }
  };

  return (
    <Modal visible={visible} transparent={false} animationType="fade" statusBarTranslucent onRequestClose={handleClose}>
      <View style={[styles.modalRoot, { paddingTop: Math.max(insets.top, spacing.sm) }]}>
        {/* Top bar */}
        <View style={styles.modalHeader}>
          <View style={{ flex: 1, paddingRight: spacing.sm }}>
            <AppText variant="bodyStrong" color="#F1F5F9" numberOfLines={1}>
              {title}
            </AppText>
            {image ? (
              <AppText variant="caption" color="#94A3B8" numberOfLines={1} style={{ marginTop: 2 }}>
                {image.modality}
                {image.view ? ` · ${image.view}` : ''}
                {zoom > 1 ? ` · Drag to pan (${zoom}×)` : ' · Tap zoom to inspect details'}
              </AppText>
            ) : null}
          </View>
          <Pressable
            onPress={() => {
              haptics.tap();
              handleClose();
            }}
            accessibilityRole="button"
            accessibilityLabel="Close image viewer"
            style={({ pressed }) => [styles.modalCloseBtn, { opacity: pressed ? 0.7 : 1 }]}
          >
            <Ionicons name="close" size={22} color="#F8FAFC" />
          </Pressable>
        </View>

        {/* Zoom + Report toolbar */}
        <View style={styles.toolbar}>
          <View style={styles.zoomGroup}>
            {ZOOM_LEVELS.map((level) => {
              const active = zoom === level;
              return (
                <Pressable
                  key={level}
                  onPress={() => {
                    haptics.select();
                    setZoom(level);
                  }}
                  style={[styles.zoomPill, active ? styles.zoomPillActive : styles.zoomPillIdle]}
                >
                  <AppText variant="caption" color={active ? '#04201E' : '#CBD5E1'} style={{ fontWeight: '800' }}>
                    {level}×
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          {onToggleReport && report ? (
            <Pressable
              onPress={() => {
                haptics.tap();
                onToggleReport();
              }}
              style={[styles.reportToggleBtn, reportRevealed ? styles.reportToggleActive : null]}
            >
              <Ionicons
                name={reportRevealed ? 'eye-off-outline' : 'eye-outline'}
                size={14}
                color={reportRevealed ? '#2DD4BF' : '#F8FAFC'}
              />
              <AppText
                variant="caption"
                color={reportRevealed ? '#2DD4BF' : '#F8FAFC'}
                style={{ fontWeight: '700', marginLeft: 5 }}
              >
                {reportRevealed ? 'Hide Report' : 'Reveal Report'}
              </AppText>
            </Pressable>
          ) : null}
        </View>

        {/* Zoomable canvas */}
        <View style={styles.canvasWrap}>
          {source && !failed ? (
            <ScrollView
              horizontal
              bounces={false}
              showsHorizontalScrollIndicator={zoom > 1}
              contentContainerStyle={zoom === 1 ? styles.centeredScroll : undefined}
            >
              <ScrollView
                bounces={false}
                showsVerticalScrollIndicator={zoom > 1}
                contentContainerStyle={zoom === 1 ? styles.centeredScroll : undefined}
              >
                <Image
                  source={source}
                  resizeMode="contain"
                  onLoadStart={() => {
                    if (isRemote) setLoading(true);
                  }}
                  onLoadEnd={() => setLoading(false)}
                  onError={() => {
                    setLoading(false);
                    setFailed(true);
                  }}
                  style={{
                    width: baseWidth * zoom,
                    height: baseHeight * zoom,
                  }}
                />
              </ScrollView>
            </ScrollView>
          ) : (
            <View style={styles.errorState}>
              <Ionicons name="cloud-offline-outline" size={34} color="#64748B" />
              <AppText variant="bodyStrong" color="#CBD5E1" style={{ marginTop: spacing.sm }}>
                Image could not be loaded
              </AppText>
              <AppText variant="caption" color="#94A3B8" align="center" style={{ marginTop: 4, maxWidth: 260 }}>
                {isRemote
                  ? 'Connect to the internet to load this remote study image.'
                  : 'This clinical asset is unavailable.'}
              </AppText>
              {isRemote ? (
                <Button
                  label="Retry"
                  icon="refresh"
                  size="sm"
                  variant="secondary"
                  fullWidth={false}
                  onPress={() => setFailed(false)}
                  style={{ marginTop: spacing.md }}
                />
              ) : null}
            </View>
          )}
          {loading && !failed ? (
            <View style={styles.loaderOverlay} pointerEvents="none">
              <ActivityIndicator size="large" color="#2DD4BF" />
            </View>
          ) : null}
        </View>

        {/* Bottom panel: optional official report + attribution */}
        <View style={[styles.modalFooter, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
          {report && reportRevealed ? (
            <View style={styles.modalReportCard}>
              <AppText variant="caption" color="#2DD4BF" style={{ fontWeight: '800', marginBottom: 3 }}>
                OFFICIAL REPORT
              </AppText>
              <AppText variant="small" color="#E2E8F0">
                {report}
              </AppText>
            </View>
          ) : null}
          {image ? (
            <View style={styles.attributionRow}>
              <AppText variant="caption" color="#94A3B8" style={{ flex: 1 }} numberOfLines={2}>
                Source: {image.attribution}
              </AppText>
              {image.sourceUrl ? (
                <Pressable
                  onPress={() => {
                    void handleOpenSource();
                  }}
                  style={styles.sourceLinkBtn}
                >
                  <Ionicons name="open-outline" size={13} color="#2DD4BF" />
                  <AppText variant="caption" color="#2DD4BF" style={{ fontWeight: '700', marginLeft: 4 }}>
                    Source
                  </AppText>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

export interface ClinicalImageCardProps {
  image: InvestigationImage;
  title: string;
  report: string;
  reportRevealed: boolean;
  onToggleReport?: () => void;
}

/**
 * Inline dark radiology/ECG preview card rendered inside an ordered investigation result.
 * Tapping anywhere opens the fullscreen zoomable lightbox.
 */
export function ClinicalImageCard({
  image,
  title,
  report,
  reportRevealed,
  onToggleReport,
}: ClinicalImageCardProps): React.JSX.Element {
  const { colors } = useTheme();
  const [modalOpen, setModalOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  const source = resolveClinicalImageSource(image);
  const isRemote = !image.assetKey && Boolean(image.url);
  const aspect = modalityAspectRatio(image.modality);

  return (
    <View style={{ marginTop: spacing.sm }}>
      <Pressable
        onPress={() => {
          haptics.tap();
          setModalOpen(true);
        }}
        accessibilityRole="button"
        accessibilityLabel={`Open fullscreen ${image.modality} image for ${title}`}
        style={({ pressed }) => [styles.inlineFrame, { borderColor: colors.borderStrong, opacity: pressed ? 0.92 : 1 }]}
      >
        <View style={styles.inlineTopBar}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
            <Pill label={image.modality} color="#04201E" soft="#2DD4BF" icon="scan-outline" />
            {image.view ? (
              <AppText variant="caption" color="#CBD5E1" numberOfLines={1} style={{ flexShrink: 1 }}>
                {image.view}
              </AppText>
            ) : null}
          </View>
          <View style={styles.zoomHintPill}>
            <Ionicons name="expand-outline" size={13} color="#F8FAFC" />
            <AppText variant="caption" color="#F8FAFC" style={{ fontWeight: '700', marginLeft: 4 }}>
              Zoom
            </AppText>
          </View>
        </View>

        <View style={[styles.inlineImageWrap, { aspectRatio: aspect }]}>
          {source && !failed ? (
            <Image
              key={retryKey}
              source={source}
              resizeMode="contain"
              style={StyleSheet.absoluteFill}
              onLoadStart={() => {
                if (isRemote) setLoading(true);
              }}
              onLoadEnd={() => setLoading(false)}
              onError={() => {
                setLoading(false);
                setFailed(true);
              }}
            />
          ) : (
            <View style={styles.inlineFallback}>
              <Ionicons name="cloud-offline-outline" size={26} color="#64748B" />
              <AppText variant="caption" color="#94A3B8" align="center" style={{ marginTop: 4 }}>
                {isRemote ? 'Offline — tap Retry when connected' : 'Image unavailable'}
              </AppText>
              {isRemote ? (
                <Pressable
                  onPress={() => {
                    setFailed(false);
                    setRetryKey((k) => k + 1);
                  }}
                  style={styles.inlineRetryBtn}
                >
                  <AppText variant="caption" color="#2DD4BF" style={{ fontWeight: '700' }}>
                    Retry
                  </AppText>
                </Pressable>
              ) : null}
            </View>
          )}
          {loading && !failed ? (
            <View style={styles.loaderOverlay} pointerEvents="none">
              <ActivityIndicator size="small" color="#2DD4BF" />
            </View>
          ) : null}
        </View>

        <View style={styles.inlineCaptionBar}>
          <Ionicons name="information-circle-outline" size={13} color="#94A3B8" />
          <AppText variant="caption" color="#94A3B8" numberOfLines={1} style={{ flex: 1, marginLeft: 5 }}>
            {image.attribution}
          </AppText>
        </View>
      </Pressable>

      <ClinicalImageModal
        visible={modalOpen}
        image={image}
        title={title}
        report={report}
        reportRevealed={reportRevealed}
        onToggleReport={onToggleReport}
        onClose={() => setModalOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  inlineFrame: {
    backgroundColor: '#070B12',
    borderRadius: radius.md,
    borderWidth: 1,
    overflow: 'hidden',
  },
  inlineTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs + 2,
    backgroundColor: '#0C121D',
    gap: spacing.sm,
  },
  zoomHintPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  inlineImageWrap: {
    width: '100%',
    backgroundColor: '#05080F',
    justifyContent: 'center',
    alignItems: 'center',
  },
  inlineFallback: {
    alignItems: 'center',
    padding: spacing.md,
  },
  inlineRetryBtn: {
    marginTop: spacing.xs + 2,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(45,212,191,0.16)',
  },
  inlineCaptionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 6,
    backgroundColor: '#0C121D',
  },
  loaderOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(5,8,15,0.45)',
  },
  modalRoot: {
    flex: 1,
    backgroundColor: '#03060B',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.1)',
  },
  modalCloseBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  zoomGroup: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: radius.pill,
    padding: 3,
    gap: 3,
  },
  zoomPill: {
    minWidth: 38,
    height: 28,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  zoomPillActive: {
    backgroundColor: '#2DD4BF',
  },
  zoomPillIdle: {
    backgroundColor: 'transparent',
  },
  reportToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    height: 32,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  reportToggleActive: {
    borderColor: '#2DD4BF',
    backgroundColor: 'rgba(45,212,191,0.12)',
  },
  canvasWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  centeredScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorState: {
    alignItems: 'center',
    padding: spacing.xl,
  },
  modalFooter: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.1)',
    gap: spacing.xs + 2,
  },
  modalReportCard: {
    backgroundColor: 'rgba(15,23,42,0.92)',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'rgba(45,212,191,0.35)',
    padding: spacing.md,
  },
  attributionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  sourceLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(45,212,191,0.14)',
  },
});
