import React from 'react';
import { Text, type TextProps, type TextStyle } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { fontSize, fontWeight } from '@/theme/tokens';

export type TextVariant =
  | 'display'
  | 'title'
  | 'heading'
  | 'subheading'
  | 'body'
  | 'bodyStrong'
  | 'small'
  | 'smallStrong'
  | 'caption'
  | 'label'
  | 'mono';

const VARIANTS: Record<TextVariant, TextStyle> = {
  display: { fontSize: fontSize.display, fontWeight: fontWeight.heavy, letterSpacing: -0.8, lineHeight: 40 },
  title: { fontSize: fontSize.xxl, fontWeight: fontWeight.bold, letterSpacing: -0.4, lineHeight: 32 },
  heading: { fontSize: fontSize.xl, fontWeight: fontWeight.bold, letterSpacing: -0.2, lineHeight: 26 },
  subheading: { fontSize: fontSize.lg, fontWeight: fontWeight.semibold, lineHeight: 23 },
  body: { fontSize: fontSize.md, fontWeight: fontWeight.regular, lineHeight: 22 },
  bodyStrong: { fontSize: fontSize.md, fontWeight: fontWeight.semibold, lineHeight: 22 },
  small: { fontSize: fontSize.sm, fontWeight: fontWeight.regular, lineHeight: 19 },
  smallStrong: { fontSize: fontSize.sm, fontWeight: fontWeight.semibold, lineHeight: 19 },
  caption: { fontSize: fontSize.xs + 1, fontWeight: fontWeight.regular, lineHeight: 17 },
  label: { fontSize: fontSize.xs, fontWeight: fontWeight.bold, letterSpacing: 0.7, lineHeight: 15, textTransform: 'uppercase' },
  mono: { fontSize: fontSize.sm, fontWeight: fontWeight.regular, lineHeight: 19, fontFamily: 'monospace' },
};

export interface AppTextProps extends TextProps {
  variant?: TextVariant;
  /** Any CSS colour string; defaults to the theme's primary text colour. */
  color?: string;
  align?: TextStyle['textAlign'];
}

export const AppText = React.memo(function AppText({ variant = 'body', color, align, style, ...rest }: AppTextProps) {
  const { colors } = useTheme();
  return (
    <Text
      {...rest}
      style={[VARIANTS[variant], { color: color ?? colors.text }, align ? { textAlign: align } : null, style]}
    />
  );
});
