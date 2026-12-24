import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { UnlockResult } from "@/state/use-lock";
import { Button, T } from "./basics";
import { Icon } from "./icons";
import { useTheme } from "./theme";

export function LockScreen({ onUnlock, title = "Locked", body = "Unlock Screenshelf the way you unlock your phone." }: { onUnlock: () => Promise<UnlockResult>; title?: string; body?: string }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const [noLock, setNoLock] = useState(false);
  const asked = useRef(false);
  const ask = async () => setNoLock((await onUnlock()) === "no-screen-lock");
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    void ask();
  });
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingHorizontal: 24, paddingBottom: insets.bottom + 16 }}>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12 }}>
        <View style={{ width: 104, height: 104, borderRadius: 52, backgroundColor: c.raised, alignItems: "center", justifyContent: "center", marginBottom: 12 }}>
          <Icon name="vault" size={42} color={c.ink} />
        </View>
        <T v="hero">{title}</T>
        <T soft style={{ textAlign: "center", maxWidth: 300 }}>{noLock ? "Your phone has no screen lock. Set one in your phone’s settings, then come back." : body}</T>
      </View>
      <Button label="Unlock" onPress={() => void ask()} />
    </View>
  );
}
