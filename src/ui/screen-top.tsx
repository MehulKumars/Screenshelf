import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { IconButton, T } from "./basics";

export function ScreenTop({ title, children }: { title?: string; children?: ReactNode }) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  return (
    <View style={[s.bar, { paddingTop: insets.top + 4 }]}>
      <IconButton icon="back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} />
      <T v="heading" accessibilityRole="header" numberOfLines={1} style={{ flex: 1 }}>{title ?? ""}</T>
      {children}
    </View>
  );
}

const s = StyleSheet.create({ bar: { flexDirection: "row", alignItems: "center", paddingHorizontal: 6, paddingBottom: 4 } });
