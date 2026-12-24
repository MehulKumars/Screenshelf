import { BlurView } from "expo-blur";
import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import type { ReactNode } from "react";
import { Platform, type StyleProp, StyleSheet, View, type ViewStyle } from "react-native";
import { useTheme } from "./theme";

const LIQUID = Platform.OS === "ios" && isLiquidGlassAvailable();

/**
 * The floating surface controls sit on. iPhones blur what is behind it. Android gets a near-solid version, because
 * blurring a moving list on every frame costs mid-range phones their smooth scrolling.
 */
export function Glass({ children, style }: { children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  if (LIQUID) return <GlassView glassEffectStyle="regular" colorScheme={c.dark ? "dark" : "light"} style={style}>{children}</GlassView>;
  return (
    <View style={[{ backgroundColor: Platform.OS === "ios" ? (c.dark ? "#1b1b1d99" : "#ffffff99") : c.glass, overflow: "hidden" }, s.edge, { borderColor: c.line }, style]}>
      {Platform.OS === "ios" ? <BlurView intensity={60} tint={c.dark ? "dark" : "light"} style={StyleSheet.absoluteFill} /> : null}
      {children}
    </View>
  );
}

const s = StyleSheet.create({ edge: { borderWidth: StyleSheet.hairlineWidth } });
