import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { type ReactNode, useEffect, useState } from "react";
import { BackHandler, StyleSheet, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { interpolate, type SharedValue, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { category } from "@/core/categories";
import { highlight } from "@/core/highlight";
import { parseQuery } from "@/core/query";
import { shade } from "@/core/tint";
import type { Shot } from "@/db/library";
import { useActions } from "@/state/actions";
import { useIndexState, useLoaded, useServices } from "@/state/hooks";
import { measure, type OpenViewer, type Rect, setViewerShowing, tiles, type Viewer, ViewerContext } from "@/state/viewer";
import { IconButton, T, Tap } from "./basics";
import { dayOf } from "./dates";
import { Details } from "./details";
import { Icon, type IconName } from "./icons";
import { Cover, useHidden } from "./shot-image";
import { Spotlight } from "./spotlight";
import { MARK, SPRING, ThemeContext, themes } from "./theme";

const SPACE = 22;
const RADIUS = 24;

/** Full-screen pictures over everything else. The one place a single screenshot is looked at and acted on. */
export function ViewerHost({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState<{ what: OpenViewer; turn: number }>();
  // One object for the life of the app: every tile holds on to it.
  const [viewer] = useState<Viewer>(() => ({ open: (what) => setShown((old) => ({ what, turn: (old?.turn ?? 0) + 1 })) }));
  const open = !!shown;
  useEffect(() => {
    setViewerShowing(open);
    return () => setViewerShowing(false);
  }, [open]);
  return (
    <ViewerContext value={viewer}>
      {/* A screen reader should not wander into what the picture covers. */}
      <View style={{ flex: 1 }} aria-hidden={open}>{children}</View>
      {shown ? (
        <ThemeContext value={themes.dark}>
          <StatusBar style="light" />
          <Stage key={shown.turn} {...shown.what} onGone={() => setShown(undefined)} />
        </ThemeContext>
      ) : null}
    </ViewerContext>
  );
}

function Stage({ shots: given, index: start, from, q, onGone }: OpenViewer & { onGone: () => void }) {
  const { width: W, height: H } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { library } = useServices();
  const { revision } = useIndexState();
  const [removed, setRemoved] = useState<ReadonlySet<number>>(new Set());
  const shots = given.filter((x) => !removed.has(x.id));
  const [index, setIndex] = useState(start);
  const [details, setDetails] = useState(false);
  const [plain, setPlain] = useState(false);
  const shot = shots[Math.min(index, shots.length - 1)];
  // Titles, stars and tags may have changed since the list was loaded.
  const { data: detail } = useLoaded(async () => (shot ? library.detail(shot.id) : null), `${shot?.id}/${revision}`);
  const fresh = detail?.id === shot?.id ? detail : undefined;

  const area = { top: insets.top + 58, bottom: insets.bottom + 186 };
  const room = { w: W - 36, h: H - area.top - area.bottom };

  const p = useSharedValue(0); // 0 in its tile, 1 on stage
  const offset = useSharedValue(start * (W + SPACE));
  const base = useSharedValue(0);
  const at = useSharedValue(start);
  const last = useSharedValue(given.length - 1);
  const dx = useSharedValue(0);
  const dy = useSharedValue(0);
  const axis = useSharedValue<"" | "x" | "y">("");
  const full = useSharedValue(0); // 1 when the controls are hidden and the picture fills the screen
  const scale = useSharedValue(1);
  const px = useSharedValue(0);
  const py = useSharedValue(0);
  const s0 = useSharedValue({ scale: 1, px: 0, py: 0 });
  const home = useSharedValue<Rect | null>(from ?? null);

  useEffect(() => {
    p.set(withSpring(1, SPRING));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const settle = (i: number) => {
    setIndex(i);
    setPlain(false);
  };
  const close = async () => {
    const rect = shot ? await measure(tiles.get(shot.id)) : undefined;
    home.set(rect && rect.y > -rect.h && rect.y < H ? rect : null);
    full.set(withTiming(0, { duration: 120 }));
    scale.set(withTiming(1, { duration: 160 }));
    px.set(withTiming(0, { duration: 160 }));
    py.set(withTiming(0, { duration: 160 }));
    dx.set(withSpring(0, SPRING));
    dy.set(withSpring(0, SPRING));
    p.set(withTiming(0, { duration: 230 }, (done) => done && scheduleOnRN(onGone)));
  };
  const openDetails = () => setDetails(true);
  const showPlain = () => setPlain(true);

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => (details ? setDetails(false) : void close(), true));
    return () => sub.remove();
  });

  const pan = Gesture.Pan()
    .averageTouches(true)
    .minDistance(8)
    .onStart(() => {
      s0.set({ scale: scale.get(), px: px.get(), py: py.get() });
      base.set(offset.get());
      axis.set("");
    })
    .onUpdate((e) => {
      if (scale.get() > 1.02) {
        px.set(s0.get().px + e.translationX);
        py.set(s0.get().py + e.translationY);
        return;
      }
      if (!axis.get()) {
        // The distance is zero when a drag begins, so wait for real movement before choosing a direction.
        if (Math.max(Math.abs(e.translationX), Math.abs(e.translationY)) < 3) return;
        axis.set(Math.abs(e.translationX) > Math.abs(e.translationY) ? "x" : "y");
      }
      if (axis.get() === "x") {
        const next = base.get() - e.translationX;
        const end = last.get() * (W + SPACE);
        // Pulling past either end resists, so it is clear there is nothing more.
        offset.set(next < 0 ? next / 3 : next > end ? end + (next - end) / 3 : next);
      } else {
        dy.set(e.translationY > 0 ? e.translationY : e.translationY / 3);
        dx.set(e.translationY > 0 ? e.translationX : 0);
      }
    })
    .onEnd((e) => {
      if (scale.get() > 1.02) {
        const mx = (W * scale.get() - W) / 2;
        const my = (H * scale.get() - H) / 2;
        px.set(withSpring(Math.min(mx, Math.max(-mx, px.get() + e.velocityX * 0.08)), SPRING));
        py.set(withSpring(Math.min(my, Math.max(-my, py.get() + e.velocityY * 0.08)), SPRING));
      } else if (axis.get() === "x") {
        const lean = -e.velocityX * 0.12 - e.translationX;
        const step = lean > W * 0.32 ? 1 : lean < -W * 0.32 ? -1 : 0;
        const next = Math.min(last.get(), Math.max(0, at.get() + step));
        offset.set(withSpring(next * (W + SPACE), { ...SPRING, velocity: -e.velocityX }));
        if (next !== at.get()) {
          at.set(next);
          scheduleOnRN(settle, next);
        }
      } else if (dy.get() > 100 || e.velocityY > 850) {
        scheduleOnRN(close);
      } else {
        if (e.translationY < -70 || e.velocityY < -700) scheduleOnRN(openDetails);
        dy.set(withSpring(0, SPRING));
        dx.set(withSpring(0, SPRING));
      }
    });
  const pinch = Gesture.Pinch()
    .onStart(() => {
      s0.set({ scale: scale.get(), px: px.get(), py: py.get() });
      full.set(withTiming(1, { duration: 140 }));
      scheduleOnRN(showPlain);
    })
    .onUpdate((e) => {
      const next = Math.min(8, Math.max(0.7, s0.get().scale * e.scale));
      const k = next / s0.get().scale;
      // Keep the point between the fingers where it is.
      const cx = e.focalX - W / 2;
      const cy = e.focalY - H / 2;
      px.set(cx - (cx - s0.get().px) * k);
      py.set(cy - (cy - s0.get().py) * k);
      scale.set(next);
    })
    .onEnd(() => {
      if (scale.get() > 1.08) return;
      scale.set(withSpring(1, SPRING));
      px.set(withSpring(0, SPRING));
      py.set(withSpring(0, SPRING));
      full.set(withTiming(0, { duration: 160 }));
    });
  const twice = Gesture.Tap()
    .numberOfTaps(2)
    .maxDelay(220)
    .onEnd((e) => {
      const zoomed = scale.get() > 1.05;
      const next = zoomed ? 1 : 2.6;
      scale.set(withSpring(next, SPRING));
      px.set(withSpring(zoomed ? 0 : -(e.x - W / 2) * (next - 1), SPRING));
      py.set(withSpring(zoomed ? 0 : -(e.y - H / 2) * (next - 1), SPRING));
      full.set(withTiming(zoomed ? 0 : 1, { duration: 180 }));
      scheduleOnRN(showPlain);
    });
  const once = Gesture.Tap().onEnd(() => {
    if (scale.get() > 1.05) return;
    full.set(withSpring(full.get() > 0.5 ? 0 : 1, SPRING));
    scheduleOnRN(showPlain);
  });
  const gesture = Gesture.Race(Gesture.Simultaneous(pinch, pan), Gesture.Exclusive(twice, once));

  const behind = useAnimatedStyle(() => ({ opacity: p.get() * interpolate(dy.get(), [0, 420], [1, 0.25], "clamp") }));
  const chrome = useAnimatedStyle(() => ({
    opacity: Math.max(0, p.get() * 1.6 - 0.6) * (1 - full.get()) * interpolate(dy.get(), [0, 90], [1, 0], "clamp"),
    pointerEvents: full.get() > 0.5 ? "none" : "auto",
  }));
  const rise = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - p.get()) * 26 + full.get() * 30 }] }));

  if (!shot) return null;
  const drop = async (job: Promise<boolean>) => {
    if (!(await job)) return;
    if (shots.length === 1) return void close();
    const next = Math.min(index, shots.length - 2);
    setRemoved(new Set([...removed, shot.id]));
    setIndex(next);
    at.set(next);
    last.set(shots.length - 2);
    offset.set(next * (W + SPACE));
  };

  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: "#000000" }, behind]} />
      <GestureDetector gesture={gesture}>
        <View style={{ flex: 1, overflow: "hidden" }} collapsable={false}>
          {shots.slice(Math.max(0, index - 1), index + 2).map((x) => {
            const i = shots.indexOf(x);
            return <Page key={x.id} shot={x} i={i} current={i === index} room={room} top={area.top} W={W} H={H} q={plain ? undefined : q} {...{ p, offset, dx, dy, full, scale, px, py, home, at }} />;
          })}
        </View>
      </GestureDetector>

      <Animated.View style={[st.top, { top: insets.top + 6 }, chrome]}>
        <IconButton icon="close" label="Close" onPress={() => void close()} style={st.round} />
        <View style={{ flex: 1 }} />
        <Star shot={fresh ?? shot} />
      </Animated.View>
      <Animated.View style={[st.bottom, { paddingBottom: insets.bottom + 14 }, chrome]}>
        <Animated.View style={[{ gap: 18 }, rise]}>
          <Tap accessibilityLabel={`${fresh?.title ?? shot.title}. Details`} onPress={openDetails} depth={0.015} style={{ gap: 4, paddingHorizontal: 24 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <T v="title" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={{ flexShrink: 1 }}>{fresh?.title || shot.title || "Screenshot"}</T>
              <View style={{ transform: [{ rotate: "-90deg" }], marginTop: 3 }}><Icon name="chevron" size={17} color="#ffffffa0" /></View>
            </View>
            <T v="small" color="#ffffffb8" numberOfLines={1}>{category((fresh ?? shot).category).name}, {dayOf(shot.takenAt)}{shot.app ? `, ${shot.app}` : ""}</T>
          </Tap>
          <Actions shot={shot} text={fresh?.text ?? ""} onGone={(job) => void drop(job)} />
        </Animated.View>
      </Animated.View>
      <Details shot={fresh ?? undefined} open={details} onClose={() => setDetails(false)} onLeave={() => { setDetails(false); void close(); }} />
    </View>
  );
}

type Shared = Record<"p" | "offset" | "dx" | "dy" | "full" | "scale" | "px" | "py" | "at", SharedValue<number>> & { home: SharedValue<Rect | null> };

function Page({ shot, i, current, room, top, W, H, q, p, offset, dx, dy, full, scale, px, py, home, at }: Shared & {
  shot: Shot; i: number; current: boolean; room: { w: number; h: number }; top: number; W: number; H: number; q?: string;
}) {
  const { library } = useServices();
  const [shownId, setShown] = useState<number>();
  const hidden = useHidden(shot) && shownId !== shot.id;
  const aspect = shot.width && shot.height ? shot.width / shot.height : 0.46;
  const w = Math.min(room.w, room.h * aspect);
  const h = w / aspect;
  const left = (W - w) / 2;
  const up = top + (room.h - h) / 2;
  const grow = Math.min(W / w, H / h);

  const { data: boxes } = useLoaded(async () => {
    if (!q || hidden) return [];
    return highlight((await library.linesFor([shot.id])).get(shot.id) ?? [], parseQuery(q).groups).boxes;
  }, `${shot.id}/${q}/${hidden}`);

  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: i * (W + SPACE) - offset.get() }] }));
  const glow = useAnimatedStyle(() => ({ opacity: p.get() * interpolate(dy.get(), [0, 260], [1, 0], "clamp") * interpolate(Math.abs(i * (W + SPACE) - offset.get()), [0, W], [1, 0], "clamp") * (1 - full.get()) }));
  // The picture keeps one size and is only ever scaled and clipped, so it never has to be decoded again mid-flight.
  const frame = useAnimatedStyle(() => {
    const mine = i === at.get();
    const r = mine ? home.get() : null;
    const t = mine ? p.get() : 1;
    const drag = mine ? 1 - Math.min(Math.max(dy.get(), 0) / H, 1) * 0.55 : 1;
    if (!r) return { height: h, borderRadius: RADIUS * (1 - full.get()), opacity: t, transform: [{ translateX: mine ? dx.get() : 0 }, { translateY: (mine ? dy.get() : 0) + (1 - t) * 40 }, { scale: drag * (0.92 + 0.08 * t) }] };
    const k = r.w / w;
    const s = k + (1 - k) * t;
    return {
      height: Math.min(r.h / k, h) + (h - Math.min(r.h / k, h)) * t,
      borderRadius: (13 / k) * (1 - t) + RADIUS * t * (1 - full.get()),
      opacity: 1,
      transform: [
        { translateX: (r.x + r.w / 2 - W / 2) * (1 - t) + dx.get() },
        { translateY: (r.y - up) * (1 - t) + dy.get() },
        { scale: s * drag },
      ],
    };
  });
  const zoom = useAnimatedStyle(() => {
    if (i !== at.get()) return { transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }] };
    const fill = 1 + (grow - 1) * full.get();
    return { transform: [{ translateX: px.get() }, { translateY: py.get() + (H / 2 - (up + h / 2)) * full.get() }, { scale: scale.get() * fill }] };
  });
  const tint = shot.tint || "#2c2c30";

  return (
    <Animated.View style={[StyleSheet.absoluteFill, slide]}>
      <Animated.View style={[StyleSheet.absoluteFill, glow]}>
        <LinearGradient colors={[shade(tint, 0.27, 0.55), shade(tint, 0.1, 0.5), "#000000"]} locations={[0, 0.55, 1]} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <Animated.View style={[{ position: "absolute", left, top: up, width: w, height: h }, zoom]}>
        <Animated.View style={[{ width: w, overflow: "hidden", transformOrigin: "top", borderCurve: "continuous", backgroundColor: shade(tint, 0.2) }, frame]}>
          {hidden ? (
            <View style={{ width: w, height: h }}>
              <Cover tint={tint} size={34} />
              <View style={st.reveal}>
                <Tap accessibilityLabel="Show private screenshot" onPress={() => setShown(shot.id)} style={st.show}>
                  <Icon name="eye" size={19} color="#000000" />
                  <T v="strong" color="#000000">Show</T>
                </Tap>
              </View>
            </View>
          ) : (
            <View style={{ width: w, height: h }}>
              <Image source={shot.uri} style={StyleSheet.absoluteFill} contentFit="fill" cachePolicy="memory" allowDownscaling={!current} accessibilityLabel={shot.title} />
              {boxes?.length ? <Spotlight boxes={boxes} width={w} height={h} tint={shot.tint} dim={0.62} /> : null}
            </View>
          )}
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

function Star({ shot }: { shot: Shot }) {
  const { favourite } = useActions();
  return (
    <IconButton
      icon="star" filled={shot.favourite} color={shot.favourite ? MARK : "#ffffff"} label={shot.favourite ? "Remove from favourites" : "Add to favourites"} style={st.round}
      onPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        void favourite([shot.id], !shot.favourite);
      }}
    />
  );
}

function Actions({ shot, text, onGone }: { shot: Shot; text: string; onGone: (job: Promise<boolean>) => void }) {
  const a = useActions();
  const items: { icon: IconName; label: string; run: () => void; off?: boolean }[] = [
    { icon: "share", label: "Share", run: () => void a.share(shot.assetId) },
    { icon: "copy", label: "Copy text", off: !text, run: () => void a.copy(text, "Text") },
    { icon: "folder", label: "Collect", run: () => void a.collect([shot.id]) },
    { icon: "vault", label: "Vault", run: () => onGone(a.moveToVault([shot.id])) },
    { icon: "trash", label: "Delete", run: () => onGone(a.remove([shot.id])) },
  ];
  return (
    <View style={st.actions}>
      {items.map((x) => (
        <Tap key={x.label} accessibilityLabel={x.label} disabled={x.off} depth={0.1} onPress={x.run} style={st.action}>
          <View style={st.disc}><Icon name={x.icon} size={22} color="#ffffff" /></View>
          <T v="small" color="#ffffffc0" maxFontSizeMultiplier={1.2} style={{ fontSize: 12.5 }}>{x.label}</T>
        </Tap>
      ))}
    </View>
  );
}

const st = StyleSheet.create({
  top: { position: "absolute", left: 14, right: 14, flexDirection: "row" },
  round: { borderRadius: 23, backgroundColor: "#ffffff1f" },
  bottom: { position: "absolute", left: 0, right: 0, bottom: 0 },
  actions: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 20 },
  action: { alignItems: "center", gap: 7, flex: 1 },
  disc: { width: 54, height: 54, borderRadius: 27, backgroundColor: "#ffffff1f", alignItems: "center", justifyContent: "center" },
  reveal: { position: "absolute", left: 0, right: 0, bottom: "24%", alignItems: "center" },
  show: { flexDirection: "row", alignItems: "center", gap: 8, height: 46, borderRadius: 23, paddingHorizontal: 20, backgroundColor: "#ffffff" },
});
