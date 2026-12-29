import type { TextStyle, ViewStyle } from 'react-native';

/**
 * CardioPulse design tokens.
 * Slate neutrals + teal primary + indigo accent, with semantic feedback colors:
 *   green  = essential / correct
 *   amber  = helpful / caution
 *   orange = unnecessary (wasted resources)
 *   red    = harmful / dangerous
 */

export interface ThemeColors {
  bg: string;
  bgAlt: string;
  surface: string;
  surfaceAlt: string;
  surfaceRaised: string;
  border: string;
  borderStrong: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  textInverse: string;
  primary: string;
  primaryPressed: string;
  primarySoft: string;
  primarySoftText: string;
  onPrimary: string;
  accent: string;
  accentSoft: string;
  accentText: string;
  success: string;
  successSoft: string;
  successText: string;
  warning: string;
  warningSoft: string;
  warningText: string;
  unnecessary: string;
  unnecessarySoft: string;
  unnecessaryText: string;
  danger: string;
  dangerSoft: string;
  dangerText: string;
  info: string;
  infoSoft: string;
  infoText: string;
  gold: string;
  goldSoft: string;
  goldText: string;
  flame: string;
  flameSoft: string;
  overlay: string;
  inputBg: string;
  tabBar: string;
  shadow: string;
}

export const lightColors: ThemeColors = {
  bg: '#F2F6FA',
  bgAlt: '#E8EEF5',
  surface: '#FFFFFF',
  surfaceAlt: '#EEF3F8',
  surfaceRaised: '#FFFFFF',
  border: '#DCE4EE',
  borderStrong: '#C3D0DF',
  text: '#0B1B2B',
  textSecondary: '#3E5469',
  textMuted: '#6B7F94',
  textInverse: '#FFFFFF',
  primary: '#0F766E',
  primaryPressed: '#0B5F59',
  primarySoft: '#D3F1ED',
  primarySoftText: '#0B5A54',
  onPrimary: '#FFFFFF',
  accent: '#4338CA',
  accentSoft: '#E3E1FC',
  accentText: '#312E81',
  success: '#15803D',
  successSoft: '#DCFCE7',
  successText: '#14532D',
  warning: '#B45309',
  warningSoft: '#FEF3C7',
  warningText: '#78350F',
  unnecessary: '#C2410C',
  unnecessarySoft: '#FFEDD5',
  unnecessaryText: '#7C2D12',
  danger: '#DC2626',
  dangerSoft: '#FEE2E2',
  dangerText: '#7F1D1D',
  info: '#0369A1',
  infoSoft: '#E0F2FE',
  infoText: '#0C4A6E',
  gold: '#CA8A04',
  goldSoft: '#FEF9C3',
  goldText: '#713F12',
  flame: '#EA580C',
  flameSoft: '#FFEDD5',
  overlay: 'rgba(7, 18, 32, 0.55)',
  inputBg: '#F6F9FC',
  tabBar: '#FFFFFF',
  shadow: '#0B1B2B',
};

export const darkColors: ThemeColors = {
  bg: '#070E18',
  bgAlt: '#0B1522',
  surface: '#101C2D',
  surfaceAlt: '#17273C',
  surfaceRaised: '#15243A',
  border: '#22364E',
  borderStrong: '#31496A',
  text: '#EAF2FB',
  textSecondary: '#B7C8DA',
  textMuted: '#8299B2',
  textInverse: '#06121F',
  primary: '#2DD4BF',
  primaryPressed: '#14B8A6',
  primarySoft: '#0D3A38',
  primarySoftText: '#8FF0E4',
  onPrimary: '#04201E',
  accent: '#818CF8',
  accentSoft: '#1F2554',
  accentText: '#C7D2FE',
  success: '#4ADE80',
  successSoft: '#0C3320',
  successText: '#A7F3C4',
  warning: '#FBBF24',
  warningSoft: '#3A2A08',
  warningText: '#FDE68A',
  unnecessary: '#FB923C',
  unnecessarySoft: '#3B1E0B',
  unnecessaryText: '#FED7AA',
  danger: '#F87171',
  dangerSoft: '#3B1215',
  dangerText: '#FECACA',
  info: '#38BDF8',
  infoSoft: '#0B2B3F',
  infoText: '#BAE6FD',
  gold: '#FACC15',
  goldSoft: '#3A3008',
  goldText: '#FEF08A',
  flame: '#FB923C',
  flameSoft: '#3B1E0B',
  overlay: 'rgba(0, 0, 0, 0.65)',
  inputBg: '#0C1827',
  tabBar: '#0C1726',
  shadow: '#000000',
};

export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 40,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  pill: 999,
} as const;

export const fontSize = {
  xs: 11,
  sm: 13,
  md: 15,
  lg: 17,
  xl: 20,
  xxl: 26,
  display: 34,
} as const;

export const fontWeight = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
  heavy: '800',
} as const satisfies Record<string, TextStyle['fontWeight']>;

export const cardShadow: ViewStyle = {
  shadowColor: '#0B1B2B',
  shadowOpacity: 0.08,
  shadowRadius: 12,
  shadowOffset: { width: 0, height: 4 },
  elevation: 2,
};

export const raisedShadow: ViewStyle = {
  shadowColor: '#0B1B2B',
  shadowOpacity: 0.16,
  shadowRadius: 20,
  shadowOffset: { width: 0, height: 8 },
  elevation: 6,
};
