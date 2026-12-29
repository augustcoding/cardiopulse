import React, { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { useTheme } from '@/theme/ThemeProvider';

function clamp01(n: number): number {
  if (Number.isNaN(n)) return 0;
  return Math.min(1, Math.max(0, n));
}

// ---------------------------------------------------------------------------- ProgressBar
export interface ProgressBarProps {
  /** 0..1 */
  value: number;
  color?: string;
  trackColor?: string;
  height?: number;
  style?: StyleProp<ViewStyle>;
}

export function ProgressBar({ value, color, trackColor, height = 8, style }: ProgressBarProps): React.JSX.Element {
  const { colors } = useTheme();
  const pct = clamp01(value) * 100;
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }}
      style={[
        styles.track,
        { height, backgroundColor: trackColor ?? colors.surfaceAlt, borderRadius: height / 2 },
        style,
      ]}
    >
      <View
        style={{
          width: `${pct}%`,
          height: '100%',
          borderRadius: height / 2,
          backgroundColor: color ?? colors.primary,
        }}
      />
    </View>
  );
}

// ---------------------------------------------------------------------------- AnimatedProgressBar
export interface AnimatedProgressBarProps extends Omit<ProgressBarProps, 'value'> {
  /** 0..1 target; animates from 0 on mount. */
  value: number;
  delay?: number;
  duration?: number;
}

export function AnimatedProgressBar({
  value,
  color,
  trackColor,
  height = 8,
  style,
  delay = 0,
  duration = 650,
}: AnimatedProgressBarProps): React.JSX.Element {
  const { colors } = useTheme();
  // Animated.Value is a stable mutable object; useState keeps lint happy about reading refs in render.
  const [anim] = useState<Animated.Value>(() => new Animated.Value(0));
  const target = clamp01(value);

  useEffect(() => {
    anim.setValue(0);
    const animation = Animated.timing(anim, {
      toValue: target,
      duration,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [anim, delay, duration, target]);

  const width = anim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'], extrapolate: 'clamp' });

  return (
    <View
      style={[
        {
          height,
          backgroundColor: trackColor ?? colors.surfaceAlt,
          borderRadius: height / 2,
          overflow: 'hidden',
        },
        style,
      ]}
    >
      <Animated.View
        style={{
          width,
          height: '100%',
          borderRadius: height / 2,
          backgroundColor: color ?? colors.primary,
        }}
      />
    </View>
  );
}

// ---------------------------------------------------------------------------- Ring
export interface RingProps {
  /** Outer diameter in px. */
  size?: number;
  stroke?: number;
  /** 0..1 */
  progress: number;
  color?: string;
  trackColor?: string;
  children?: ReactNode;
}

export function Ring({ size = 96, stroke = 10, progress, color, trackColor, children }: RingProps): React.JSX.Element {
  const { colors } = useTheme();
  const pct = clamp01(progress);
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - pct);

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={radius} stroke={trackColor ?? colors.surfaceAlt} strokeWidth={stroke} fill="none" />
        {pct > 0 ? (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={color ?? colors.primary}
            strokeWidth={stroke}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={dashOffset}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        ) : null}
      </Svg>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    width: '100%',
    overflow: 'hidden',
  },
});
