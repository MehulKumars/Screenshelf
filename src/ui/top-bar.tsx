import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { IconButton, T } from "./basics";
import { useTheme } from "./theme";

export function BackButton() {
  const c = useTheme();
  const router = useRouter();
  return <IconButton icon="back" label="Back" size={22} onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} style={{ borderRadius: 23, backgroundColor: c.raised2 }} />;
}

/** Height that scrolling content should leave clear at the top. */
export const useTopSpace = () => useSafeAreaInsets().top + 78;

/** Floats over the content, which fades out as it passes underneath. */
export function TopBar({ title, children }: { title: string; children?: ReactNode }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <>
      <LinearGradient pointerEvents="none" colors={[c.bg, c.bg + "e8", c.bg + "00"]} locations={[0, 0.6, 1]} style={{ position: "absolute", left: 0, right: 0, top: 0, height: insets.top + 88 }} />
      <View pointerEvents="box-none" style={[s.bar, { top: insets.top + 14 }]}>
        <BackButton />
        <T v="title" accessibilityRole="header" numberOfLines={1} style={{ flex: 1 }}>{title}</T>
        {children}
      </View>
    </>
  );
}

const s = StyleSheet.create({ bar: { position: "absolute", left: 14, right: 14, flexDirection: "row", alignItems: "center", gap: 14 } });
