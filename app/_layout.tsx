import { DarkTheme, ThemeProvider } from '@react-navigation/native';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import 'react-native-reanimated';

import { Colors } from '@/constants/Theme';
import { FileDataProvider } from '@/contexts/FileDataContext';

SplashScreen.preventAutoHideAsync().catch(() => {
  // The splash screen may already be hidden after a fast refresh; not fatal.
});

/** The app is dark by design, so the navigator theme is pinned rather than derived. */
const navigationTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: Colors.brand,
    background: Colors.background,
    card: Colors.surface,
    text: Colors.text,
    border: Colors.border,
  },
};

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    ProtestStrike: require('../assets/fonts/ProtestStrike-Regular.ttf'),
  });

  // Hiding on layout instead of in an effect keeps the first frame from
  // flashing an unstyled screen between the splash and the tabs.
  const onLayout = useCallback(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsLoaded, fontError]);

  // A missing font should degrade to the system face, never block the app.
  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: Colors.background }} onLayout={onLayout}>
      <SafeAreaProvider>
        <FileDataProvider>
          <ThemeProvider value={navigationTheme}>
            <Stack screenOptions={{ contentStyle: { backgroundColor: Colors.background } }}>
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen name="+not-found" options={{ title: 'Not found' }} />
            </Stack>
            <StatusBar style="light" />
          </ThemeProvider>
        </FileDataProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
