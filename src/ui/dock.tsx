import * as Haptics from "expo-haptics";
import { type Ref, useEffect } from "react";
import { StyleSheet, TextInput, type TextInputInstance, View } from "react-native";
import { useReanimatedKeyboardAnimation } from "react-native-keyboard-controller";
import Animated, { cancelAnimation, useAnimatedStyle, useDerivedValue, useSharedValue, withRepeat, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { ShotActions } from "@/state/actions";
import { IconButton, T, Tap } from "./basics";
import { Glass } from "./glass";
import { Icon, type IconName } from "./icons";
import type { Selection } from "./selection";
import { MARK, SNAPPY, SPRING, type, useTheme } from "./theme";

const HEIGHT = 60;
const LEFT = 118;

export type Page = "wall" | "shelf";

/** The one control that is always there: where you are on the left, search on the right. Searching takes over the whole bar. */
export function Dock({ page, onPage, text, onText, searching, onSearching, listening, onMic, input, hidden }: {
  page: Page; onPage: (p: Page) => void; text: string; onText: (t: string) => void; searching: boolean; onSearching: (on: boolean) => void;
  listening: boolean; onMic: () => void; input: Ref<TextInputInstance>; hidden: boolean;
}) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const keyboard = useReanimatedKeyboardAnimation();
  const open = useDerivedValue(() => withSpring(searching ? 1 : 0, SPRING));
  const away = useDerivedValue(() => withSpring(hidden ? 1 : 0, SPRING));

  const place = useAnimatedStyle(() => ({ transform: [{ translateY: keyboard.height.get() + keyboard.progress.get() * (insets.bottom - 2) + away.get() * (HEIGHT + insets.bottom + 40) }] }));
  const left = useAnimatedStyle(() => ({ width: LEFT * (1 - open.get()), marginRight: 9 * (1 - open.get()), opacity: 1 - Math.min(open.get() * 1.8, 1) }));

  return (
    <Animated.View aria-hidden={hidden} pointerEvents="box-none" style={[s.place, { bottom: insets.bottom + 12 }, place]}>
      <Animated.View aria-hidden={searching} style={[{ overflow: "hidden", borderRadius: HEIGHT / 2 }, left]} pointerEvents={searching ? "none" : "auto"}>
        <Glass style={[s.pill, { width: LEFT }]}>
          <Pages page={page} onPage={onPage} />
        </Glass>
      </Animated.View>
      <Glass style={[s.pill, { flex: 1, paddingLeft: 19 }]}>
        <Icon name="search" size={21} color={c.ink} />
        <TextInput
          ref={input}
          value={text}
          onChangeText={onText}
          onFocus={() => onSearching(true)}
          placeholder={listening ? "Listening…" : searching ? "What was on it?" : "Search"}
          placeholderTextColor={searching ? c.soft : c.ink}
          accessibilityLabel="Search your screenshots"
          returnKeyType="search"
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={200}
          selectionColor={MARK}
          style={[type.strong, { flex: 1, minWidth: 0, height: HEIGHT, paddingHorizontal: 11, fontSize: 17, lineHeight: undefined, color: c.ink, outlineStyle: "none" } as object]}
        />
        {searching && !listening ? <IconButton icon="close" label={text ? "Clear" : "Close search"} size={20} color={c.soft} onPress={() => (text ? onText("") : onSearching(false))} /> : null}
        <Mic on={listening} onPress={onMic} />
      </Glass>
    </Animated.View>
  );
}

function Pages({ page, onPage }: { page: Page; onPage: (p: Page) => void }) {
  const c = useTheme();
  const at = useDerivedValue(() => withSpring(page === "wall" ? 0 : 1, SNAPPY));
  const under = useAnimatedStyle(() => ({ transform: [{ translateX: at.get() * 54 }] }));
  const tab = (id: Page, icon: IconName, label: string) => (
    <Tap accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: page === id }} depth={0.12} style={s.tab}
      onPress={() => {
        if (page === id) return;
        void Haptics.selectionAsync().catch(() => {});
        onPage(id);
      }}>
      <Icon name={icon} size={23} color={page === id ? c.ink : c.soft} />
    </Tap>
  );
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: "row", paddingLeft: 5 }}>
      <Animated.View style={[s.under, { backgroundColor: c.dark ? "#ffffff1f" : "#00000012" }, under]} />
      {tab("wall", "wall", "All screenshots")}
      {tab("shelf", "library", "Shelf")}
    </View>
  );
}

function Mic({ on, onPress }: { on: boolean; onPress: () => void }) {
  const c = useTheme();
  const beat = useSharedValue(0);
  useEffect(() => {
    if (on) beat.set(withRepeat(withTiming(1, { duration: 620 }), -1, true));
    else {
      cancelAnimation(beat);
      beat.set(withTiming(0));
    }
  }, [on, beat]);
  const ring = useAnimatedStyle(() => ({ transform: [{ scale: 1 + beat.get() * 0.24 }], opacity: 0.35 * beat.get() }));
  return (
    <Tap accessibilityLabel={on ? "Stop listening" : "Search by voice"} onPress={onPress} depth={0.12} style={s.mic}>
      <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: 23, backgroundColor: MARK }, ring]} />
      <View style={[StyleSheet.absoluteFill, { borderRadius: 23, backgroundColor: on ? MARK : c.dark ? "#ffffff1f" : "#00000010" }]} />
      <Icon name="mic" size={20} color={on ? "#000000" : c.ink} />
    </Tap>
  );
}

/** Replaces the dock while screenshots are being picked. */
export function SelectionDock({ selection, actions }: { selection: Selection; actions: ShotActions }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const here = useDerivedValue(() => withSpring(selection.active ? 0 : 1, SPRING));
  const place = useAnimatedStyle(() => ({ transform: [{ translateY: here.get() * (HEIGHT + insets.bottom + 40) }] }));
  const ids = [...selection.ids];
  const then = (job: Promise<boolean>) => void job.then((done) => done && selection.clear());
  return (
    <Animated.View aria-hidden={!selection.active} pointerEvents={selection.active ? "auto" : "none"} style={[s.place, { bottom: insets.bottom + 12 }, place]}>
      <Glass style={[s.pill, { flex: 1, paddingHorizontal: 7 }]}>
        <IconButton icon="close" label="Stop selecting" onPress={selection.clear} />
        <T v="strong" style={{ flex: 1 }}>{ids.length} selected</T>
        <IconButton icon="star" label="Add to favourites" onPress={() => then(actions.favourite(ids, true))} />
        <IconButton icon="folder" label="Add to a collection" onPress={() => then(actions.collect(ids))} />
        <IconButton icon="vault" label="Move to vault" onPress={() => then(actions.moveToVault(ids))} />
        <IconButton icon="trash" label="Delete" color={c.danger} onPress={() => then(actions.remove(ids))} />
      </Glass>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  place: { position: "absolute", left: 14, right: 14, flexDirection: "row" },
  pill: { height: HEIGHT, borderRadius: HEIGHT / 2, borderCurve: "continuous", flexDirection: "row", alignItems: "center", paddingRight: 7 },
  tab: { width: 54, height: 50, alignItems: "center", justifyContent: "center" },
  under: { position: "absolute", left: 5, top: 0, width: 54, height: 50, borderRadius: 25 },
  mic: { width: 46, height: 46, alignItems: "center", justifyContent: "center" },
});
