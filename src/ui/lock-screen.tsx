import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import type { UnlockResult } from "@/state/use-lock";
import { Button, Empty } from "./basics";
import { Icon } from "./icons";
import { useTheme } from "./theme";

export function LockScreen({ onUnlock, title = "Screenshelf is locked", body = "Unlock it the way you unlock your phone." }: { onUnlock: () => Promise<UnlockResult>; title?: string; body?: string }) {
  const c = useTheme();
  const [noLock, setNoLock] = useState(false);
  const asked = useRef(false);
  const ask = async () => setNoLock((await onUnlock()) === "no-screen-lock");
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    void ask();
  });
  return (
    <View style={{ flex: 1, justifyContent: "center", backgroundColor: c.bg }}>
      <View style={{ alignItems: "center" }}>
        <Icon name="vault" size={44} color={c.primary} />
      </View>
      <Empty title={title} body={noLock ? "This phone no longer has a screen lock. Set one in your phone’s settings, then come back." : body}>
        <Button label="Unlock" onPress={() => void ask()} style={{ marginTop: 10, minWidth: 180 }} />
      </Empty>
    </View>
  );
}
