import { Image } from "expo-image";
import { useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { IconButton } from "./basics";

const MAX = 6;

/** Full-screen picture. Pinch or double-tap to zoom, drag to look around. Tall screenshots start fitted to the width. */
export function Zoomable({ uri, aspect, label, onClose }: { uri: string; aspect: number; label: string; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const tall = width / aspect > height * 1.6;
  const w = tall ? width : Math.min(width, height * aspect);
  const h = w / aspect;
  const top = tall ? (h - height) / 2 : 0;

  const scale = useSharedValue(1);
  const fromScale = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(top);
  const fromX = useSharedValue(0);
  const fromY = useSharedValue(top);

  const limit = (v: number, size: number, view: number, s: number) => {
    "worklet";
    const room = Math.max((size * s - view) / 2, 0);
    return Math.min(Math.max(v, -room), room);
  };
  const settle = () => {
    "worklet";
    scale.value = withTiming(Math.max(scale.value, 1));
    x.value = withTiming(limit(x.value, w, width, Math.max(scale.value, 1)));
    y.value = withTiming(limit(y.value, h, height, Math.max(scale.value, 1)));
  };

  const pinch = Gesture.Pinch()
    .onStart(() => {
      fromScale.value = scale.value;
      fromX.value = x.value;
      fromY.value = y.value;
    })
    .onUpdate((e) => {
      const next = Math.min(Math.max(fromScale.value * e.scale, 0.8), MAX);
      const k = next / fromScale.value;
      // Keep the point between the fingers where it is.
      const cx = e.focalX - width / 2;
      const cy = e.focalY - height / 2;
      x.value = cx - (cx - fromX.value) * k;
      y.value = cy - (cy - fromY.value) * k;
      scale.value = next;
    })
    .onEnd(settle);
  const pan = Gesture.Pan()
    .averageTouches(true)
    .onStart(() => {
      fromX.value = x.value;
      fromY.value = y.value;
    })
    .onUpdate((e) => {
      x.value = fromX.value + e.translationX;
      y.value = fromY.value + e.translationY;
    })
    .onEnd(settle);
  const double = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd((e) => {
      const next = scale.value > 1.1 ? 1 : 2.4;
      const k = next / scale.value;
      const cx = e.x - width / 2;
      const cy = e.y - height / 2;
      x.value = withTiming(limit(cx - (cx - x.value) * k, w, width, next));
      y.value = withTiming(limit(cy - (cy - y.value) * k, h, height, next));
      scale.value = withTiming(next);
    });

  const moved = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }, { scale: scale.value }] }));
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: "#000000" }}>
      <GestureDetector gesture={Gesture.Simultaneous(pinch, pan, double)}>
        <View collapsable={false} style={{ flex: 1, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
          <Animated.View style={[{ width: w, height: h, flexShrink: 0 }, moved]}>
            <Image source={uri} style={{ width: w, height: h }} contentFit="contain" allowDownscaling={false} accessibilityLabel={label} />
          </Animated.View>
        </View>
      </GestureDetector>
      <View style={{ position: "absolute", top: insets.top + 6, left: 10, borderRadius: 14, backgroundColor: "#000000a0" }}>
        <IconButton icon="close" label="Close" color="#ffffff" onPress={onClose} />
      </View>
    </GestureHandlerRootView>
  );
}
