import { Literata_600SemiBold } from '@expo-google-fonts/literata/600SemiBold';
import { Literata_700Bold } from '@expo-google-fonts/literata/700Bold';
import { Manrope_600SemiBold } from '@expo-google-fonts/manrope/600SemiBold';
import { Manrope_700Bold } from '@expo-google-fonts/manrope/700Bold';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, type Theme as NavigationTheme } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useMemo, useState } from 'react';
import { AppState, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AlertHost } from '../src/components/AlertHost';
import { BottomSafeArea } from '../src/components/BottomSafeArea';
import { DataError } from '../src/components/DataError';
import { MotivationProvider } from '../src/components/MotivationProvider';
import { WordsProvider } from '../src/components/words/WordsProvider';
import { DataProvider, useDataLoader } from '../src/db/DataProvider';
import { applyAudioMode } from '../src/feedback/audioMode';
import { keepStorage } from '../src/db/persist';
import { startOffline } from '../src/offline/start';
import { applySpeech, loadVoices } from '../src/speech/speak';
import { unlockSpeechOnFirstTouch } from '../src/speech/unlock';
import { applyPalette, applyThemeChoice } from '../src/theme/appearance';
import { useTheme, type Theme } from '../src/theme/useTheme';

SplashScreen.preventAutoHideAsync();
unlockSpeechOnFirstTouch();
startOffline();

// The navigation's own colours (screen and modal backgrounds, headers) from the tokens.
function navigationTheme({ scheme, colors }: Theme): NavigationTheme {
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.primary,
      background: colors.bg,
      card: colors.surface,
      text: colors.text,
      border: colors.border,
      notification: colors.accent,
    },
  };
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Literata_600SemiBold,
    Literata_700Bold,
    Manrope_600SemiBold,
    Manrope_700Bold,
  });
  const { state, retry } = useDataLoader();
  const data = state.status === 'ready' ? state.data : null;
  const [themeRead, setThemeRead] = useState(false);
  useEffect(() => {
    if (!data) return;
    keepStorage(); // never rejects; the answer changes nothing on screen
    data.settings.get('playInSilentMode').then(applyAudioMode).catch(console.warn);
    // The saved theme and palette are applied behind the splash screen (its own colour is the default
    // palette's, app.json): no flash of another theme once the app draws.
    Promise.all([
      data.settings.get('theme').then(applyThemeChoice).catch(console.warn),
      data.settings.get('palette').then(applyPalette).catch(console.warn),
    ]).finally(() => setThemeRead(true));
  }, [data]);

  // The voices are read at launch and again on return: one may be downloaded or removed in iOS
  // Settings meanwhile.
  useEffect(() => {
    if (!data) return;
    data.settings.getAll().then(applySpeech).catch(console.warn);
    loadVoices();
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') loadVoices();
    });
    return () => listener.remove();
  }, [data]);

  // A failed font load must not block the app: its text falls back to the system font.
  const ready = (loaded || error !== null) && (state.status === 'error' || themeRead);

  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);

  const theme = useTheme();
  const navigation = useMemo(() => navigationTheme(theme), [theme]);
  // The window under every screen: seen during modal transitions and keyboard moves.
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(theme.colors.bg).catch(console.warn);
  }, [theme.colors.bg]);

  if (!ready) return null;

  return (
    <GestureHandlerRootView style={[styles.root, { backgroundColor: theme.colors.bg }]}>
      <BottomSafeArea>
        <ThemeProvider value={navigation}>
          <StatusBar style={theme.scheme === 'dark' ? 'light' : 'dark'} />
          {state.status === 'ready' ? (
            <DataProvider value={state.data}>
              <WordsProvider>
                <MotivationProvider>
                  <Stack screenOptions={{ headerShown: false }}>
                    <Stack.Screen name="word/[id]" options={{ presentation: 'modal' }} />
                    <Stack.Screen name="avatar" options={{ presentation: 'modal' }} />
                    <Stack.Screen name="voice" options={{ presentation: 'modal' }} />
                    {/* Leaving goes through the close button, which may ask first. */}
                    <Stack.Screen name="learn/index" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
                    <Stack.Screen name="test-run/index" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
                  </Stack>
                </MotivationProvider>
              </WordsProvider>
            </DataProvider>
          ) : (
            <DataError otherTab={state.status === 'error' && state.otherTab} onRetry={retry} />
          )}
          <AlertHost />
        </ThemeProvider>
      </BottomSafeArea>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
