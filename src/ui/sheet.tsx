import { type ReactNode, useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import { useReanimatedKeyboardAnimation } from "react-native-keyboard-controller";
import Animated, { useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { T } from "./basics";
import { SPRING, useTheme } from "./theme";

/** A panel that springs up from the bottom and can be flicked away. */
export function Sheet({ open, title, onClose, children, tall }: { open: boolean; title?: string; onClose: () => void; children: ReactNode; tall?: boolean }) {
  // Stays mounted until it has finished sliding out.
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);
  if (!mounted) return null;
  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Panel open={open} title={title} onClose={onClose} onGone={() => setMounted(false)} tall={tall}>{children}</Panel>
      </GestureHandlerRootView>
    </Modal>
  );
}

function Panel({ open, title, onClose, onGone, children, tall }: { open: boolean; title?: string; onClose: () => void; onGone: () => void; children: ReactNode; tall?: boolean }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const keyboard = useReanimatedKeyboardAnimation();
  const y = useSharedValue(height);

  useEffect(() => {
    if (open) y.set(withSpring(0, SPRING));
    else y.set(withTiming(height, { duration: 220 }, (done) => done && scheduleOnRN(onGone)));
    // Only opening and closing should move it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const letGo = (velocity: number) => {
    "worklet";
    if (y.get() > 110 || (y.get() > 0 && velocity > 900)) scheduleOnRN(onClose);
    else y.set(withSpring(0, SPRING));
  };
  const drag = Gesture.Pan()
    .onUpdate((e) => {
      y.set(e.translationY > 0 ? e.translationY : e.translationY / 8);
    })
    .onEnd((e) => letGo(e.velocityY));

  // Android hands the focus to any text that can be selected as soon as a panel opens, and would scroll down to it.
  const [touched, setTouched] = useState(false);

  // Pulling down on what is inside moves the panel too, as long as the pull began with that at its top.
  const scrolled = useSharedValue(0);
  const pulling = useSharedValue(false);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrolled.set(e.contentOffset.y);
  });
  const pull = Gesture.Pan()
    .activeOffsetY(10)
    .failOffsetY(-10)
    .failOffsetX([-24, 24])
    .onStart(() => {
      pulling.set(scrolled.get() <= 0);
    })
    .onUpdate((e) => {
      if (pulling.get()) y.set(Math.max(0, e.translationY));
    })
    .onEnd((e) => {
      if (pulling.get()) letGo(e.velocityY);
    });
  const moved = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() + keyboard.height.get() }] }));
  const shade = useAnimatedStyle(() => ({ opacity: 1 - Math.min(Math.max(y.get() / (height * 0.6), 0), 1) }));

  return (
    <View style={{ flex: 1, justifyContent: "flex-end" }}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim }, shade]}>
        <Pressable accessibilityLabel="Close" style={{ flex: 1 }} onPress={onClose} />
      </Animated.View>
      <Animated.View accessibilityViewIsModal style={[s.panel, { backgroundColor: c.raised, maxHeight: height * (tall ? 0.88 : 0.8) }, moved]}>
        <GestureDetector gesture={drag}>
          <View style={s.top}>
            <View style={[s.grip, { backgroundColor: c.soft }]} />
            {title ? <T v="title" accessibilityRole="header">{title}</T> : null}
          </View>
        </GestureDetector>
        <GestureDetector gesture={Gesture.Simultaneous(pull, Gesture.Native())} touchAction="pan-y">
          <Animated.ScrollView scrollsChildToFocus={touched} onTouchStart={() => setTouched(true)} onScroll={onScroll} scrollEventThrottle={16} bounces={false} overScrollMode="never" keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingHorizontal: 24, paddingBottom: insets.bottom + 26 }}>{children}</Animated.ScrollView>
        </GestureDetector>
        {/* Fills the gap that opens when the panel is pulled up past its rest. */}
        <View style={{ position: "absolute", left: 0, right: 0, bottom: -400, height: 400, backgroundColor: c.raised }} />
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  panel: { borderTopLeftRadius: 34, borderTopRightRadius: 34, borderCurve: "continuous", width: "100%", maxWidth: 640, alignSelf: "center" },
  top: { paddingTop: 10, paddingHorizontal: 24, paddingBottom: 14, gap: 16 },
  grip: { width: 38, height: 5, borderRadius: 3, alignSelf: "center", opacity: 0.45 },
});
