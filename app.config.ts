import type { ExpoConfig } from "expo/config";

/** The one place the app's name is set. */
const NAME = "Screenshelf";
/**
 * ML Kit finds its own parts by name while running, which the code shrinker cannot see. Without these it removes them, and
 * every screenshot fails to read in release builds only.
 */
const KEEP_ML_KIT = `
-keep class * implements com.google.firebase.components.ComponentRegistrar { void <init>(); }
-keep class com.google.mlkit.** { *; }
-keep class com.google.android.gms.internal.mlkit_** { *; }
-keepclasseswithmembernames class * { native <methods>; }
`;
/** Cannot be changed once the app is in a store. */
const APP_ID = "com.mehulkumars.screenshelf";

const config: ExpoConfig = {
  name: NAME,
  slug: "screenshelf",
  scheme: "screenshelf",
  version: "0.1.0",
  orientation: "portrait",
  userInterfaceStyle: "automatic",
  icon: "./assets/icon.png",
  backgroundColor: "#000000",
  android: {
    package: APP_ID,
    versionCode: 1,
    allowBackup: false, // A backup would copy the library without the key that opens it.
    adaptiveIcon: { foregroundImage: "./assets/icon-foreground.png", monochromeImage: "./assets/icon-mono.png", backgroundColor: "#0b0b0d" },
    blockedPermissions: [
      "android.permission.READ_MEDIA_VIDEO",
      "android.permission.READ_MEDIA_AUDIO",
      "android.permission.SYSTEM_ALERT_WINDOW",
    ],
  },
  ios: {
    bundleIdentifier: APP_ID,
    buildNumber: "1",
    supportsTablet: true,
    // The clock and battery are coloured by the screen in front. The older app-wide way no longer reaches them.
    infoPlist: { CFBundleAllowMixedLocalizations: true, UIViewControllerBasedStatusBarAppearance: true },
  },
  web: { output: "single", bundler: "metro" },
  plugins: [
    ["expo-router", { asyncRoutes: false }],
    ["expo-splash-screen", { image: "./assets/splash.png", imageWidth: 120, backgroundColor: "#efeff2", dark: { image: "./assets/splash.png", backgroundColor: "#000000" } }],
    ["expo-sqlite", { useSQLCipher: true, enableFTS: true }],
    [
      "expo-media-library",
      {
        photosPermission: `${NAME} reads your screenshots on this phone so you can search them. They are never uploaded.`,
        savePhotosPermission: `${NAME} saves screenshots back to your library when you take them out of the vault.`,
        isAccessMediaLocationEnabled: false,
        preventAutomaticLimitedAccessAlert: true,
        granularPermissions: ["photo"],
      },
    ],
    [
      "expo-speech-recognition",
      {
        microphonePermission: `${NAME} listens only while you search by voice.`,
        speechRecognitionPermission: `${NAME} turns what you say into a search.`,
      },
    ],
    ["expo-local-authentication", { faceIDPermission: `${NAME} uses Face ID to unlock your screenshots.` }],
    ["expo-secure-store", { configureAndroidBackup: false, faceIDPermission: false }],
    "expo-background-task",
    ["expo-build-properties", { android: { enableMinifyInReleaseBuilds: true, enableShrinkResourcesInReleaseBuilds: true, useLegacyPackaging: false, extraProguardRules: KEEP_ML_KIT } }],
    "./plugins/with-offline-release",
  ],
  experiments: { typedRoutes: true, reactCompiler: true },
};

export default config;
