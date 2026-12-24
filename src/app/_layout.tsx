import { HostGrotesk_400Regular, HostGrotesk_500Medium, HostGrotesk_600SemiBold, HostGrotesk_700Bold, useFonts } from "@expo-google-fonts/host-grotesk";
import * as MediaLibrary from "expo-media-library";
import { Stack } from "expo-router";
import * as ScreenCapture from "expo-screen-capture";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useState } from "react";
import { AppState, Platform, useColorScheme, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { readInBackground } from "@/platform/background";
import { ServicesContext, usePrefs, useServices } from "@/state/hooks";
import { getServices, type Services } from "@/state/services";
import { useLock } from "@/state/use-lock";
import { ActionsHost } from "@/ui/actions-host";
import { Button, Empty } from "@/ui/basics";
import { Clock, useClockOption } from "@/ui/clock";
import { LockScreen } from "@/ui/lock-screen";
import { ThemeContext, themes, useTheme } from "@/ui/theme";
import { ViewerHost } from "@/ui/viewer";
import { Welcome } from "@/ui/welcome";

void SplashScreen.preventAutoHideAsync().catch(() => {});

export default function Root() {
  const [services, setServices] = useState<Services>();
  const [failed, setFailed] = useState(false);
  const [fonts, fontError] = useFonts({ HostGrotesk_400Regular, HostGrotesk_500Medium, HostGrotesk_600SemiBold, HostGrotesk_700Bold });
  const scheme = useColorScheme();

  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    getServices().then(setServices, (e) => {
      console.warn(e);
      setFailed(true);
    });
  }, [attempt]);
  const tryAgain = () => {
    setFailed(false);
    setAttempt((n) => n + 1);
  };

  const ready = (fonts || fontError) && (services || failed);
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);
  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      {services ? (
        <ServicesContext value={services}>
          <KeyboardProvider>
            <App />
          </KeyboardProvider>
        </ServicesContext>
      ) : (
        <ThemeContext value={scheme === "dark" ? themes.dark : themes.light}>
          <View style={{ flex: 1, justifyContent: "center", backgroundColor: scheme === "dark" ? themes.dark.bg : themes.light.bg }}>
            <Empty title="Your library did not open" body="Nothing has been deleted. This can happen when the phone is low on storage. Free some space, then try again.">
              <Button label="Try again" onPress={tryAgain} />
            </Empty>
          </View>
        </ThemeContext>
      )}
    </GestureHandlerRootView>
  );
}

function App() {
  const { indexer } = useServices();
  const [prefs] = usePrefs();
  const scheme = useColorScheme();
  const c = (prefs.theme === "system" ? scheme === "dark" : prefs.theme === "dark") ? themes.dark : themes.light;
  const { locked, unlock } = useLock(prefs.lock);

  // Catch up whenever the app opens or the photo library changes.
  useEffect(() => {
    if (!prefs.welcomed) return;
    void indexer.sync();
    void readInBackground().catch(() => {});
    const app = AppState.addEventListener("change", (s) => s === "active" && void indexer.sync());
    if (Platform.OS === "web") return () => app.remove();
    let wait: ReturnType<typeof setTimeout>;
    const photos = MediaLibrary.addListener(() => {
      clearTimeout(wait);
      wait = setTimeout(() => void indexer.sync(), 1200);
    });
    return () => {
      clearTimeout(wait);
      app.remove();
      photos.remove();
    };
  }, [indexer, prefs.welcomed]);

  useEffect(() => {
    if (Platform.OS === "web") return;
    const key = "hide-preview";
    // Android blanks the app switcher as part of blocking screenshots. iOS has a separate switch for it.
    const change =
      Platform.OS === "ios"
        ? prefs.hidePreview ? ScreenCapture.enableAppSwitcherProtectionAsync(1) : ScreenCapture.disableAppSwitcherProtectionAsync()
        : prefs.hidePreview ? ScreenCapture.preventScreenCaptureAsync(key) : ScreenCapture.allowScreenCaptureAsync(key);
    change.catch(console.warn);
  }, [prefs.hidePreview]);

  return (
    <ThemeContext value={c}>
      <Clock light={c.dark} />
      {locked ? (
        // Nothing underneath is drawn while locked, so there is nothing to peek at.
        <LockScreen onUnlock={() => unlock("Unlock your screenshots")} />
      ) : !prefs.welcomed ? (
        <Welcome />
      ) : (
        <ActionsHost>
          <ViewerHost>
            <Screens />
          </ViewerHost>
        </ActionsHost>
      )}
    </ThemeContext>
  );
}

function Screens() {
  const c = useTheme();
  const clock = useClockOption();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: "ios_from_right", ...clock }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="browse" />
      <Stack.Screen name="vault" />
      <Stack.Screen name="tidy" />
      <Stack.Screen name="settings" />
    </Stack>
  );
}
