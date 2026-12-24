import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { Linking, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue, withRepeat, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { askForPhotos } from "@/platform/photos";
import { usePrefs } from "@/state/hooks";
import { Button, T, Tap } from "./basics";
import { Icon } from "./icons";
import { MARK, SPRING, ThemeContext, themes, type } from "./theme";

const WALL = [
  [require("../../assets/welcome/song.webp"), require("../../assets/welcome/payment.webp"), require("../../assets/welcome/recipe.webp")],
  [require("../../assets/welcome/map.webp"), require("../../assets/welcome/sneakers.webp"), require("../../assets/welcome/victory.webp")],
  [require("../../assets/welcome/palette.webp"), require("../../assets/welcome/concert.webp"), require("../../assets/welcome/beach.webp")],
] as number[][];
/** What is typed, and which picture it finds: column, then row. */
const SEARCHES = [
  { q: "shoes", at: [1, 1] },
  { q: "paisa", at: [0, 1] },
  { q: "tickets", at: [2, 1] },
] as const;
const LETTER = 95;
const HOLD = 1900;

/** The first thing people see is the app doing its job. */
export function Welcome() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const still = useReducedMotion();
  const [, setPrefs] = usePrefs();
  const [blocked, setBlocked] = useState(false);
  const [tick, setTick] = useState(still ? SEARCHES[0].q.length : 0);

  useEffect(() => {
    if (still) return;
    const t = setInterval(() => setTick((n) => n + 1), LETTER);
    return () => clearInterval(t);
  }, [still]);
  const turn = SEARCHES.map((x) => x.q.length + Math.round(HOLD / LETTER));
  let left = tick % turn.reduce((a, b) => a + b, 0);
  let i = 0;
  while (left >= turn[i]!) left -= turn[i++]!;
  const search = SEARCHES[i]!;
  const done = left >= search.q.length;

  const drift = useSharedValue(0);
  useEffect(() => {
    if (!still) drift.set(withRepeat(withTiming(1, { duration: 14000, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [drift, still]);
  const sway = useAnimatedStyle(() => ({ transform: [{ rotate: "-9deg" }, { translateY: -18 + drift.get() * 36 }] }));

  const allow = async () => {
    const { access, canAskAgain } = await askForPhotos();
    if (access !== "none") setPrefs({ welcomed: true });
    else setBlocked(!canAskAgain);
  };
  const tile = Math.min(width * 0.37, 190);

  return (
    <ThemeContext value={themes.dark}>
      <StatusBar style="light" />
      <View style={{ flex: 1, backgroundColor: "#000000", overflow: "hidden" }}>
        <Animated.View style={[{ position: "absolute", top: height * 0.5 - tile * 3.72, alignSelf: "center", flexDirection: "row", gap: 9 }, sway]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {WALL.map((column, x) => (
            <View key={x} style={{ gap: 9, marginTop: x === 1 ? 0 : 46 }}>
              {column.map((source, y) => <Piece key={y} source={source} size={tile} lit={done && search.at[0] === x && search.at[1] === y} dim={done} />)}
            </View>
          ))}
        </Animated.View>
        <LinearGradient pointerEvents="none" colors={["#00000000", "#000000d9", "#000000"]} locations={[0, 0.42, 0.68]} style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: height * 0.66 }} />

        <View style={[s.foot, { paddingBottom: insets.bottom + 18 }]}>
          <View style={s.pill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Icon name="search" size={21} color="#ffffff" />
            <T v="strong" style={{ fontSize: 17 }}>{search.q.slice(0, left)}</T>
            <View style={{ width: 2.5, height: 21, marginLeft: -5, borderRadius: 2, backgroundColor: MARK }} />
          </View>
          <T accessibilityRole="header" style={[type.hero, { fontSize: 42, lineHeight: 45, letterSpacing: -1.8 }]}>Find any screenshot by describing it</T>
          <T soft>{blocked ? "Photo access is turned off for this app. Turn it on in Settings, under Photos." : "Read and sorted on your phone. No account, nothing uploaded."}</T>
          <View style={{ gap: 4, marginTop: 8 }}>
            <Button label={blocked ? "Open Settings" : "Allow photo access"} onPress={() => void (blocked ? Linking.openSettings() : allow())} />
            {blocked ? <Tap onPress={() => void allow()} style={s.again}><T v="strong">I turned it on</T></Tap> : null}
          </View>
        </View>
      </View>
    </ThemeContext>
  );
}

function Piece({ source, size, lit, dim }: { source: number; size: number; lit: boolean; dim: boolean }) {
  const on = useDerivedValue(() => withSpring(lit ? 1 : 0, SPRING));
  const off = useDerivedValue(() => withTiming(dim && !lit ? 1 : 0, { duration: 260 }));
  const look = useAnimatedStyle(() => ({ opacity: 1 - off.get() * 0.78, transform: [{ scale: 1 + on.get() * 0.09 }], zIndex: on.get() > 0.05 ? 1 : 0 }));
  return (
    <Animated.View style={look}>
      <Image source={source} style={{ width: size, height: size * 1.72, borderRadius: 18, borderCurve: "continuous" }} contentFit="cover" contentPosition="top" />
    </Animated.View>
  );
}

const s = StyleSheet.create({
  foot: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 24, gap: 14, maxWidth: 560, alignSelf: "center", width: "100%" },
  pill: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 10, height: 52, borderRadius: 26, paddingLeft: 17, paddingRight: 22, backgroundColor: "#2a2a2ef2", marginBottom: 6 },
  again: { minHeight: 46, alignItems: "center", justifyContent: "center" },
});
