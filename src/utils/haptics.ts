import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

import { useAppStore } from '@/store/useAppStore';

function isEnabled(): boolean {
  if (Platform.OS === 'web') return false;
  try {
    return useAppStore.getState().settings.hapticsEnabled;
  } catch {
    return false;
  }
}

function run(fn: () => Promise<void>): void {
  if (!isEnabled()) return;
  fn().catch(() => {
    // Haptics are best-effort; ignore devices/simulators without a vibrator.
  });
}

/** Central haptics helper — every call respects the user's haptics setting. */
export const haptics = {
  /** Light tap for buttons and card presses. */
  tap: (): void => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  /** Selection change (chips, radios, tabs). */
  select: (): void => run(() => Haptics.selectionAsync()),
  /** Medium impact for ordering a test or picking an option. */
  press: (): void => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
  /** Heavy impact for major actions. */
  heavy: (): void => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)),
  success: (): void => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  warning: (): void => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
  error: (): void => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
};
