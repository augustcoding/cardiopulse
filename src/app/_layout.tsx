import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { ActivityIndicator, AppState, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useAppStore } from '@/store/useAppStore';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';

export { ErrorBoundary } from 'expo-router';

export const unstable_settings = {
  anchor: '(tabs)',
};

// Keep the native splash visible until saved progress has been restored.
SplashScreen.preventAutoHideAsync().catch(() => {
  // Ignore: splash may already be hidden in fast refresh / tests.
});

export default function RootLayout(): React.JSX.Element {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <RootNavigator />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function RootNavigator(): React.JSX.Element {
  const { colors, isDark } = useTheme();
  const hydrated = useAppStore((s) => s.hydrated);
  const syncWithClock = useAppStore((s) => s.syncWithClock);

  // Hide the splash as soon as hydration completes (with a safety timeout).
  useEffect(() => {
    if (hydrated) {
      SplashScreen.hideAsync().catch(() => undefined);
    }
  }, [hydrated]);

  useEffect(() => {
    const timer = setTimeout(() => {
      SplashScreen.hideAsync().catch(() => undefined);
    }, 3500);
    return () => clearTimeout(timer);
  }, []);

  // Reconcile streaks and the weekly league whenever the app comes to the foreground.
  useEffect(() => {
    if (!hydrated) return;
    syncWithClock();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') syncWithClock();
    });
    return () => sub.remove();
  }, [hydrated, syncWithClock]);

  if (!hydrated) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="(tabs)" options={{ animation: 'none' }} />
        <Stack.Screen name="case/[id]" options={{ animation: 'slide_from_bottom', gestureEnabled: false }} />
        <Stack.Screen name="module/[id]" />
      </Stack>
    </>
  );
}
