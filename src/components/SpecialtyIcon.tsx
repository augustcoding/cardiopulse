import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { View } from 'react-native';

import { SPECIALTY_META } from '@/data/specialties';
import type { Specialty } from '@/types/case';

export interface SpecialtyIconProps {
  specialty: Specialty;
  size?: number;
}

/** Rounded-square specialty glyph tinted with the specialty's accent colour. */
export function SpecialtyIcon({ specialty, size = 40 }: SpecialtyIconProps): React.JSX.Element {
  const meta = SPECIALTY_META[specialty];
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.3),
        backgroundColor: meta.soft,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <MaterialCommunityIcons name={meta.icon} size={Math.round(size * 0.56)} color={meta.color} />
    </View>
  );
}
