import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React from 'react';
import { Platform, StyleSheet, type ColorValue } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

type IoniconsName = keyof typeof Ionicons.glyphMap;

const TAB_ICONS: Record<string, { active: IoniconsName; inactive: IoniconsName }> = {
  index: { active: 'home', inactive: 'home-outline' },
  mastery: { active: 'layers', inactive: 'layers-outline' },
  learn: { active: 'library', inactive: 'library-outline' },
  consult: { active: 'chatbubble-ellipses', inactive: 'chatbubble-ellipses-outline' },
  profile: { active: 'person-circle', inactive: 'person-circle-outline' },
};

function tabIcon(route: string) {
  return function TabBarIcon({ color, focused, size }: { color: ColorValue | null; focused: boolean; size: number }): React.JSX.Element {
    const icons = TAB_ICONS[route] ?? { active: 'ellipse', inactive: 'ellipse-outline' };
    return <Ionicons name={focused ? icons.active : icons.inactive} size={size} color={typeof color === 'string' ? color : undefined} />;
  };
}

export default function TabLayout(): React.JSX.Element {
  const { colors } = useTheme();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.tabBar,
          borderTopColor: colors.border,
          borderTopWidth: StyleSheet.hairlineWidth,
          height: Platform.OS === 'ios' ? 84 : 64,
          paddingTop: 6,
          paddingBottom: Platform.OS === 'ios' ? 24 : 8,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '700',
          letterSpacing: 0.2,
        },
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarButtonTestID: 'tab-home',
          tabBarIcon: tabIcon('index'),
        }}
      />
      <Tabs.Screen
        name="mastery"
        options={{
          title: 'Mastery',
          tabBarButtonTestID: 'tab-mastery',
          tabBarIcon: tabIcon('mastery'),
        }}
      />
      <Tabs.Screen
        name="learn"
        options={{
          title: 'Learn',
          tabBarButtonTestID: 'tab-learn',
          tabBarIcon: tabIcon('learn'),
        }}
      />
      <Tabs.Screen
        name="consult"
        options={{
          title: 'Consult',
          tabBarButtonTestID: 'tab-consult',
          tabBarIcon: tabIcon('consult'),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarButtonTestID: 'tab-profile',
          tabBarIcon: tabIcon('profile'),
        }}
      />
    </Tabs>
  );
}
