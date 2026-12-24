import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, type PressableProps, type StyleProp, StyleSheet, Text, type TextProps, View, type ViewStyle } from "react-native";
import Animated, { interpolateColor, useAnimatedStyle, useDerivedValue, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { Icon, type IconName } from "./icons";
import { SNAPPY, type, useTheme } from "./theme";

export function T({ v = "body", soft, color, style, ...rest }: TextProps & { v?: keyof typeof type; soft?: boolean; color?: string }) {
  const c = useTheme();
  return <Text {...rest} style={[type[v], { color: color ?? (soft ? c.soft : c.ink) }, style]} />;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Everything tappable gives slightly under the finger and springs back. */
export function Tap({ style, children, depth = 0.04, onPressIn, onPressOut, ...rest }: Omit<PressableProps, "style" | "children"> & { style?: StyleProp<ViewStyle>; children?: ReactNode; depth?: number }) {
  const down = useSharedValue(0);
  const moved = useAnimatedStyle(() => ({ transform: [{ scale: 1 - down.get() * depth }] }));
  return (
    <AnimatedPressable
      accessibilityRole="button"
      {...rest}
      onPressIn={(e) => {
        down.set(withTiming(1, { duration: 80 }));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        down.set(withSpring(0, SNAPPY));
        onPressOut?.(e);
      }}
      style={[style, rest.disabled ? { opacity: 0.35 } : null, moved]}
    >
      {children}
    </AnimatedPressable>
  );
}

export function IconButton({ icon, label, onPress, color, filled, size = 24, style }: { icon: IconName; label: string; onPress: () => void; color?: string; filled?: boolean; size?: number; style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  return (
    <Tap accessibilityLabel={label} onPress={onPress} hitSlop={4} depth={0.14} style={[s.icon, style]}>
      <Icon name={icon} size={size} color={color ?? c.ink} filled={filled} />
    </Tap>
  );
}

export function Button({ label, onPress, icon, kind = "primary", busy, disabled, style }: {
  label: string; onPress: () => void; icon?: IconName; kind?: "primary" | "quiet" | "danger"; busy?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const c = useTheme();
  const bg = { primary: c.ink, quiet: c.raised2, danger: c.danger }[kind];
  const fg = { primary: c.bg, quiet: c.ink, danger: c.dark ? "#2b0703" : "#ffffff" }[kind];
  return (
    <Tap onPress={onPress} disabled={disabled || busy} style={[s.button, { backgroundColor: bg }, style]}>
      {busy ? <ActivityIndicator color={fg} /> : icon ? <Icon name={icon} size={20} color={fg} /> : null}
      <T v="strong" color={fg}>{label}</T>
    </Tap>
  );
}

export function Chip({ label, onPress, icon, selected, onRemove, dot }: { label: string; onPress?: () => void; icon?: IconName; selected?: boolean; onRemove?: () => void; dot?: string }) {
  const c = useTheme();
  const fg = selected ? c.bg : c.ink;
  const inside = (
    <>
      {dot ? <View style={[s.dot, { backgroundColor: dot }]} /> : null}
      {icon ? <Icon name={icon} size={16} color={fg} /> : null}
      <T v="small" color={fg} numberOfLines={1} style={{ flexShrink: 1 }}>{label}</T>
    </>
  );
  const main = [s.chipMain, onRemove ? { paddingRight: 4 } : null];
  // The remove button sits beside the label, not inside it, so screen readers can reach both.
  return (
    <View style={[s.chip, { backgroundColor: selected ? c.ink : c.raised2 }]}>
      {onPress ? <Tap onPress={onPress} accessibilityState={{ selected }} style={main}>{inside}</Tap> : <View style={main}>{inside}</View>}
      {onRemove ? (
        <Tap accessibilityLabel={`Remove ${label}`} hitSlop={{ top: 6, bottom: 6, right: 8 }} onPress={onRemove} style={s.chipRemove}>
          <Icon name="close" size={13} color={selected ? fg : c.soft} />
        </Tap>
      ) : null}
    </View>
  );
}

export function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (on: boolean) => void }) {
  const c = useTheme();
  const at = useDerivedValue(() => withSpring(value ? 1 : 0, SNAPPY));
  const track = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(at.get(), [0, 1], [c.raised2, c.ink]) }));
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: at.get() * 20 }], backgroundColor: interpolateColor(at.get(), [0, 1], [c.dark ? "#8e8e95" : "#ffffff", c.bg]) }));
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: value }} hitSlop={10} onPress={() => onChange(!value)}>
      <Animated.View style={[s.track, track]}>
        <Animated.View style={[s.knob, knob]} />
      </Animated.View>
    </Pressable>
  );
}

/** What to show when there is nothing to show: what this place is for, and the next step. */
export function Empty({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  return (
    <View style={s.empty}>
      <T v="title" style={{ textAlign: "center" }}>{title}</T>
      <T soft style={{ textAlign: "center" }}>{body}</T>
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  icon: { width: 46, height: 46, alignItems: "center", justifyContent: "center" },
  button: { minHeight: 54, borderRadius: 27, paddingHorizontal: 24, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9 },
  chip: { maxWidth: 270, borderRadius: 19, flexDirection: "row", alignItems: "stretch" },
  chipMain: { minHeight: 38, paddingHorizontal: 15, flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 },
  chipRemove: { paddingLeft: 6, paddingRight: 14, justifyContent: "center" },
  dot: { width: 9, height: 9, borderRadius: 5 },
  track: { width: 52, height: 32, borderRadius: 16, padding: 4 },
  knob: { width: 24, height: 24, borderRadius: 12 },
  empty: { paddingHorizontal: 40, paddingVertical: 60, gap: 10, alignItems: "center" },
});
