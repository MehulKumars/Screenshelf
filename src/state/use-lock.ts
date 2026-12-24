import * as LocalAuthentication from "expo-local-authentication";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";

export type UnlockResult = "ok" | "cancelled" | "no-screen-lock";

/** Fingerprint, face, or the phone's own passcode. */
export async function authenticate(promptMessage: string): Promise<UnlockResult> {
  if (Platform.OS === "web") return "ok";
  if ((await LocalAuthentication.getEnrolledLevelAsync()) === LocalAuthentication.SecurityLevel.NONE) return "no-screen-lock";
  const r = await LocalAuthentication.authenticateAsync({ promptMessage });
  return r.success ? "ok" : "cancelled";
}

/** Long enough to answer a message and come back, short enough to matter if the phone is put down. */
const GRACE_MS = 30_000;

/** Locked at first, and again after the app has been in the background for a while. */
export function useLock(enabled: boolean, graceMs = GRACE_MS) {
  // Turning the lock on part way through does not throw the person out of what they are doing.
  const [unlocked, setUnlocked] = useState(!enabled);
  const leftAt = useRef<number | null>(null);
  const asking = useRef(false);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      // Android reports the unlock prompt itself as leaving the app. Counting that would lock again straight away.
      if (asking.current) return;
      if (state === "background") leftAt.current ??= Date.now();
      if (state === "active") {
        // A clock moved backwards counts as time passed.
        const away = leftAt.current === null ? 0 : Date.now() - leftAt.current;
        if (leftAt.current !== null && (away > graceMs || away < 0)) setUnlocked(false);
        leftAt.current = null;
      }
    });
    return () => sub.remove();
  }, [graceMs]);

  const unlock = useCallback(async (prompt: string) => {
    asking.current = true;
    try {
      const r = await authenticate(prompt);
      if (r === "ok") setUnlocked(true);
      return r;
    } finally {
      leftAt.current = null;
      // The "active" event for the prompt closing can arrive a moment after the answer.
      setTimeout(() => (asking.current = false), 800);
    }
  }, []);
  return { locked: enabled && !unlocked, unlock, relock: useCallback(() => setUnlocked(false), []) };
}
