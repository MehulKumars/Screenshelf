import { FlashList, type FlashListRef } from "@shopify/flash-list";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { memo, type ReactNode, type RefObject, useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { type HostInstance, StyleSheet, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { FadeIn, FadeOut, type SharedValue, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Shot } from "@/db/library";
import { usePrefs } from "@/state/hooks";
import type { PrefValues } from "@/state/prefs";
import { measure, tiles, useViewer } from "@/state/viewer";
import { T, Tap } from "./basics";
import { dayOf, periodOf } from "./dates";
import { Icon } from "./icons";
import type { Selection } from "./selection";
import { ShotImage } from "./shot-image";
import { GUTTER, MARK, useTheme } from "./theme";

const GAP = 4;
const RATIO = 0.6; // width over height
const buzz = () => void Haptics.selectionAsync().catch(() => {});

/** Which screenshot is at the top right now. Kept outside React state so scrolling redraws the heading and nothing else. */
function createTop() {
  let first = 0;
  const listeners = new Set<() => void>();
  return {
    get: () => first,
    set: (n: number) => {
      if (n === first) return;
      first = n;
      listeners.forEach((fn) => fn());
    },
    subscribe: (fn: () => void) => {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
  };
}
type Top = ReturnType<typeof createTop>;

interface Scroll {
  offset: SharedValue<number>;
  room: SharedValue<number>;
  seen: SharedValue<number>;
  dragging: SharedValue<boolean>;
}

/**
 * Every screenshot, edge to edge. The heading always says when you are. Pinch to change how many fit across, and drag
 * the handle at the side to cross years in a second.
 */
export function Wall({ shots, selection, note, lead, trail, empty, title }: {
  shots: Shot[] | undefined; selection: Selection; note: ReactNode; lead?: ReactNode; trail?: ReactNode; empty?: ReactNode; title?: string;
}) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const [{ columns }, set] = usePrefs();
  const list = useRef<FlashListRef<Shot>>(null);
  const [top] = useState(createTop);
  const scroll: Scroll = { offset: useSharedValue(0), room: useSharedValue(0), seen: useSharedValue(0), dragging: useSharedValue(false) };

  const zoom = (by: number) => {
    const next = Math.min(5, Math.max(2, columns + by));
    if (next === columns) return;
    buzz();
    set({ columns: next as PrefValues["columns"] });
  };
  const pinched = useSharedValue(1);
  const pinch = Gesture.Pinch()
    .onStart(() => {
      pinched.set(1);
    })
    .onUpdate((e) => {
      const by = e.scale / pinched.get();
      if (by < 1.35 && by > 0.74) return;
      pinched.set(e.scale);
      scheduleOnRN(zoom, by > 1 ? -1 : 1);
    });

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <GestureDetector gesture={pinch}>
        <View style={{ flex: 1 }} collapsable={false}>
          <Grid key={columns} list={list} shots={shots} columns={columns} top={top} scroll={scroll} selection={selection} empty={empty} />
        </View>
      </GestureDetector>

      <LinearGradient pointerEvents="none" colors={[c.bg, c.bg + "e8", c.bg + "00"]} locations={[0, 0.52, 1]} style={[s.fade, { height: insets.top + 132 }]} />
      <View pointerEvents="box-none" style={[s.head, { top: insets.top + 22 }]}>
        {lead}
        <Heading shots={shots} top={top} title={title} note={note} />
        {trail}
      </View>
      <Scrubber list={list} scroll={scroll} />
    </View>
  );
}

function Heading({ shots, top, title, note }: { shots: Shot[] | undefined; top: Top; title?: string; note: ReactNode }) {
  const first = useSyncExternalStore(top.subscribe, top.get, top.get);
  const at = shots?.[Math.min(first, shots.length - 1)];
  const period = at ? periodOf(at.takenAt) : "";
  const text = title ?? period;
  return (
    <View style={{ flex: 1 }} pointerEvents="none">
      <View style={{ height: 42 }}>
        <Animated.View key={text} entering={FadeIn.duration(160)} exiting={FadeOut.duration(110)} style={StyleSheet.absoluteFill}>
          <T v="hero" accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{text}</T>
        </Animated.View>
      </View>
      <T v="small" soft numberOfLines={1} style={{ marginTop: 3 }}>{title && period ? period : note}</T>
    </View>
  );
}

/** Appears while scrolling a long library. Drag it to go anywhere at once. */
function Scrubber({ list, scroll }: { list: RefObject<FlashListRef<Shot> | null>; scroll: Scroll }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { offset, room, seen, dragging } = scroll;
  const start = insets.top + 104;
  const track = height - start - insets.bottom - 200;
  const jump = (to: number) => list.current?.scrollToOffset({ offset: to, animated: false });
  const drag = Gesture.Pan()
    .onBegin(() => {
      dragging.set(true);
      scheduleOnRN(buzz);
    })
    .onChange((e) => {
      const at = Math.min(1, Math.max(0, offset.get() / Math.max(room.get(), 1) + e.changeY / track));
      offset.set(at * room.get());
      scheduleOnRN(jump, at * room.get());
    })
    .onFinalize(() => {
      dragging.set(false);
      seen.set(withDelay(900, withTiming(0, { duration: 260 })));
    });
  const look = useAnimatedStyle(() => ({
    opacity: room.get() > height * 3 ? seen.get() : 0,
    transform: [{ translateY: Math.min(1, Math.max(0, offset.get() / Math.max(room.get(), 1))) * track }],
  }));
  return (
    <GestureDetector gesture={drag}>
      <Animated.View hitSlop={{ left: 14, top: 12, bottom: 12 }} style={[s.handle, { top: start }, look]} accessible={false}>
        <View style={[s.grip, { backgroundColor: c.ink }]} />
      </Animated.View>
    </GestureDetector>
  );
}

const Grid = memo(function Grid({ list, shots, columns, top, scroll, selection, empty }: {
  list: RefObject<FlashListRef<Shot> | null>; shots: Shot[] | undefined; columns: number; top: Top; scroll: Scroll; selection: Selection; empty?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const viewer = useViewer();
  const [start] = useState(top.get);
  const { offset, room, seen, dragging } = scroll;
  const cell = (width - GAP) / columns;
  const data = shots ?? NONE;

  // Tiles read the latest selection and list through this, so their handlers never change and they are not redrawn.
  const latest = useRef({ selection, data });
  useLayoutEffect(() => {
    latest.current = { selection, data };
  });
  const onHold = useCallback((id: number) => latest.current.selection.toggle(id), []);
  const onOpen = useCallback(async (id: number) => {
    const { selection: now, data: all } = latest.current;
    if (now.active) return now.toggle(id);
    viewer.open({ shots: all, index: all.findIndex((x) => x.id === id), from: await measure(tiles.get(id)) });
  }, [viewer]);

  return (
    <FlashList
      ref={list}
      data={data}
      extraData={selection.ids}
      numColumns={columns}
      initialScrollIndex={start > columns * 3 ? start : undefined}
      keyExtractor={keyOf}
      drawDistance={height}
      showsVerticalScrollIndicator={false}
      onViewableItemsChanged={({ viewableItems }) => {
        const i = viewableItems[0]?.index;
        if (typeof i === "number") top.set(i);
      }}
      scrollEventThrottle={16}
      onScroll={({ nativeEvent: e }) => {
        room.set(e.contentSize.height - e.layoutMeasurement.height);
        if (dragging.get()) return;
        offset.set(e.contentOffset.y);
        seen.set(withSequence(withTiming(1, { duration: 120 }), withDelay(1100, withTiming(0, { duration: 260 }))));
      }}
      contentContainerStyle={{ paddingTop: insets.top + 104, paddingBottom: insets.bottom + 110, paddingHorizontal: GAP / 2 }}
      ListEmptyComponent={shots ? <View style={{ paddingTop: 60 }}>{empty}</View> : null}
      renderItem={({ item }) => (
        <Tile shot={item} width={cell - GAP} small={columns > 3} picked={selection.ids.has(item.id)} selecting={selection.active} onHold={onHold} onOpen={onOpen} />
      )}
    />
  );
});

const NONE: Shot[] = [];
const keyOf = (x: Shot) => String(x.id);

const Tile = memo(function Tile({ shot, width, small, picked, selecting, onOpen, onHold }: {
  shot: Shot; width: number; small: boolean; picked: boolean; selecting: boolean; onOpen: (id: number) => void; onHold: (id: number) => void;
}) {
  const c = useTheme();
  const place = (view: HostInstance | null) => {
    if (!view) return;
    tiles.set(shot.id, view);
    return () => {
      if (tiles.get(shot.id) === view) tiles.delete(shot.id);
    };
  };
  return (
    <Tap
      accessibilityLabel={`${shot.title || "Screenshot"}, ${dayOf(shot.takenAt)}${shot.sensitive ? ", private" : ""}`}
      accessibilityRole="imagebutton"
      accessibilityState={selecting ? { selected: picked } : undefined}
      onPress={() => onOpen(shot.id)}
      onLongPress={() => onHold(shot.id)}
      delayLongPress={240}
      style={{ padding: GAP / 2 }}
    >
      <View ref={place} collapsable={false} style={[{ width, height: width / RATIO }, picked && { transform: [{ scale: 0.86 }] }]}>
        <ShotImage shot={shot} style={[StyleSheet.absoluteFill, { borderRadius: small ? 8 : 13, borderCurve: "continuous" }]} />
        {shot.favourite && !selecting ? <View style={s.star}><Icon name="star" size={small ? 12 : 15} color={MARK} filled /></View> : null}
      </View>
      {selecting ? (
        <View style={[s.tick, { backgroundColor: picked ? c.ink : "#00000055", borderColor: picked ? c.ink : "#ffffffcc" }]}>{picked ? <Icon name="check" size={14} color={c.bg} /> : null}</View>
      ) : null}
    </Tap>
  );
});

const s = StyleSheet.create({
  fade: { position: "absolute", left: 0, right: 0, top: 0 },
  head: { position: "absolute", left: GUTTER, right: GUTTER, flexDirection: "row", alignItems: "flex-start" },
  handle: { position: "absolute", right: 0, width: 26, height: 60, alignItems: "flex-end", paddingRight: 4 },
  grip: { width: 5, height: 60, borderRadius: 3, opacity: 0.85 },
  star: { position: "absolute", right: 8, bottom: 8 },
  tick: { position: "absolute", right: 10, top: 10, width: 25, height: 25, borderRadius: 13, borderWidth: 2, alignItems: "center", justifyContent: "center" },
});
