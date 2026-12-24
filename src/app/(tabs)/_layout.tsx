import * as Haptics from "expo-haptics";
import { Tabs } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { T, Tap } from "@/ui/basics";
import { Icon, type IconName } from "@/ui/icons";
import { useTheme } from "@/ui/theme";

const TABS: Record<string, { label: string; icon: IconName }> = {
  index: { label: "Library", icon: "library" },
  search: { label: "Search", icon: "search" },
  collections: { label: "Collections", icon: "folder" },
  vault: { label: "Vault", icon: "vault" },
};

export default function TabsLayout() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.bg } }}
      tabBar={({ state, emitter, navigateToTab }) => (
        <View accessibilityRole="tablist" style={[s.bar, { backgroundColor: c.surface, borderColor: c.line, paddingBottom: Math.max(insets.bottom, 8) }]}>
          {state.routes.map((route, i) => {
            const tab = TABS[route.name];
            if (!tab) return null;
            const on = state.index === i;
            const press = () => {
              void Haptics.selectionAsync().catch(() => {});
              const e = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
              if (!on && !e.defaultPrevented) navigateToTab(route.key);
            };
            return (
              <Tap key={route.key} accessibilityRole="tab" accessibilityLabel={tab.label} accessibilityState={{ selected: on }} onPress={press} style={s.tab}>
                <Icon name={tab.icon} size={24} color={on ? c.primary : c.soft} />
                <T v="small" maxFontSizeMultiplier={1.3} color={on ? c.primary : c.soft} style={{ fontFamily: on ? "AnekLatin_600SemiBold" : "AnekLatin_500Medium" }}>{tab.label}</T>
              </Tap>
            );
          })}
        </View>
      )}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="search" />
      <Tabs.Screen name="collections" />
      <Tabs.Screen name="vault" />
    </Tabs>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: "row", borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8 },
  tab: { flex: 1, alignItems: "center", justifyContent: "center", gap: 2, minHeight: 48 },
});
