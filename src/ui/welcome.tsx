import { Image } from "expo-image";
import { useState } from "react";
import { Linking, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { askForPhotos } from "@/platform/photos";
import { usePrefs } from "@/state/hooks";
import { Button, T, Tap } from "./basics";
import { Icon, type IconName } from "./icons";
import { useTheme } from "./theme";

const POINTS: { icon: IconName; title: string; body: string }[] = [
  { icon: "search", title: "Search the way you remember", body: "Look for shoes and find sneakers. Look for a bill from last month, or just say it out loud." },
  { icon: "library", title: "Sorted for you", body: "Receipts, tickets, recipes, chats and more, filed as soon as you take them." },
  { icon: "vault", title: "Stays on this phone", body: "No account and no uploads. Your screenshots are read here, and what is read is stored encrypted." },
];

export function Welcome() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const [, setPrefs] = usePrefs();
  const [blocked, setBlocked] = useState(false);

  const allow = async () => {
    const { access, canAskAgain } = await askForPhotos();
    if (access !== "none") setPrefs({ welcomed: true });
    else setBlocked(!canAskAgain);
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top, paddingBottom: insets.bottom + 16 }}>
      <ScrollView contentContainerStyle={s.body}>
        <Image source={require("../../assets/splash.png")} style={{ width: 84, height: 84 }} accessible={false} />
        <T v="title" accessibilityRole="header" style={{ fontSize: 36, lineHeight: 41 }}>Find any screenshot by describing it</T>
        <View style={{ gap: 22, marginTop: 14 }}>
          {POINTS.map((p) => (
            <View key={p.title} style={s.point}>
              <View style={{ paddingTop: 1 }}><Icon name={p.icon} size={26} color={c.primary} /></View>
              <View style={{ flex: 1, gap: 2 }}>
                <T v="strong">{p.title}</T>
                <T soft>{p.body}</T>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
      <View style={s.foot}>
        {blocked ? (
          <>
            <T soft style={{ textAlign: "center" }}>Photo access is turned off for this app. Turn it on in Settings, under Photos.</T>
            <Button label="Open Settings" onPress={() => void Linking.openSettings()} />
            <Tap onPress={() => void allow()} style={s.again}><T v="strong" color={c.primary}>I turned it on</T></Tap>
          </>
        ) : (
          <>
            <Button label="Allow photo access" onPress={() => void allow()} />
            <T v="small" soft style={{ textAlign: "center" }}>Allow all photos to have new screenshots filed automatically, or pick just a few.</T>
          </>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  body: { padding: 28, paddingTop: 48, gap: 20, width: "100%", maxWidth: 560, alignSelf: "center" },
  point: { flexDirection: "row", gap: 16 },
  foot: { paddingHorizontal: 28, gap: 12, width: "100%", maxWidth: 560, alignSelf: "center" },
  again: { minHeight: 44, alignItems: "center", justifyContent: "center" },
});
