const { withDangerousMod } = require("expo/config-plugins");
const fs = require("node:fs");
const path = require("node:path");

/**
 * Takes the internet permission out of Android release builds, so the system itself stops the app going online.
 * Debug builds keep it because they load code from the development server.
 *
 * ML Kit bundles a component that sends usage statistics to Google. It could not reach the network anyway, but removing
 * the part that finds its transport means it never tries.
 */
const MANIFEST = `<manifest xmlns:android="http://schemas.android.com/apk/res/android" xmlns:tools="http://schemas.android.com/tools">
  <uses-permission android:name="android.permission.INTERNET" tools:node="remove" />
  <application>
    <service
      android:name="com.google.android.datatransport.runtime.backends.TransportBackendDiscovery"
      tools:node="remove" />
  </application>
</manifest>
`;

module.exports = (config) =>
  withDangerousMod(config, [
    "android",
    async (c) => {
      const dir = path.join(c.modRequest.platformProjectRoot, "app/src/release");
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, "AndroidManifest.xml"), MANIFEST);
      return c;
    },
  ]);
