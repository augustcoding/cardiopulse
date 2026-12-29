import React, { type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { AppText, Card, IconBadge, type IoniconName } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

export interface SectionCardProps {
  icon: IoniconName;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  tone?: 'surface' | 'alt' | 'primary' | 'outline';
}

/** Titled card used for the sections of the Case Player. */
export function SectionCard({ icon, title, subtitle, right, children, style, tone = 'surface' }: SectionCardProps): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <Card tone={tone} style={style}>
      <View style={styles.header}>
        <IconBadge name={icon} size={34} iconSize={17} />
        <View style={{ flex: 1, marginLeft: spacing.sm }}>
          <AppText variant="subheading">{title}</AppText>
          {subtitle ? (
            <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: 1 }}>
              {subtitle}
            </AppText>
          ) : null}
        </View>
        {right}
      </View>
      {children}
    </Card>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
});
