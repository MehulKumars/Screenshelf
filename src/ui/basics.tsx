import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, type PressableProps, type StyleProp, StyleSheet, Text, type TextProps, View, type ViewStyle } from "react-native";
import { Icon, type IconName } from "./icons";
import { type, useTheme } from "./theme";

export function T({ v = "body", soft, color, style, ...rest }: TextProps & { v?: keyof typeof type; soft?: boolean; color?: string }) {
  const c = useTheme();
  return <Text {...rest} style={[type[v], { color: color ?? (soft ? c.soft : c.ink) }, style]} />;
}

/** Everything tappable dims slightly while pressed, on both platforms. */
export function Tap({ style, children, ...rest }: Omit<PressableProps, "style" | "children"> & { style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  return (
    <Pressable accessibilityRole="button" {...rest} style={({ pressed }) => [style, pressed && { opacity: 0.62 }, rest.disabled && { opacity: 0.4 }]}>
      {children}
    </Pressable>
  );
}

export function IconButton({ icon, label, onPress, color, filled, size = 24 }: { icon: IconName; label: string; onPress: () => void; color?: string; filled?: boolean; size?: number }) {
  const c = useTheme();
  return (
    <Tap accessibilityLabel={label} onPress={onPress} hitSlop={4} style={s.icon}>
      <Icon name={icon} size={size} color={color ?? c.ink} filled={filled} />
    </Tap>
  );
}

type Kind = "primary" | "quiet" | "danger";

export function Button({ label, onPress, icon, kind = "primary", busy, disabled, style }: {
  label: string; onPress: () => void; icon?: IconName; kind?: Kind; busy?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const c = useTheme();
  const bg = kind === "primary" ? c.primary : kind === "danger" ? c.danger : c.wash;
  const fg = kind === "primary" ? c.onPrimary : kind === "danger" ? (c.dark ? "#33100b" : "#ffffff") : c.primary;
  return (
    <Tap onPress={onPress} disabled={disabled || busy} style={[s.button, { backgroundColor: bg }, style]}>
      {busy ? <ActivityIndicator color={fg} /> : icon ? <Icon name={icon} size={20} color={fg} /> : null}
      <T v="strong" color={fg}>{label}</T>
    </Tap>
  );
}

export function Chip({ label, onPress, icon, selected, onRemove, dot }: { label: string; onPress?: () => void; icon?: IconName; selected?: boolean; onRemove?: () => void; dot?: string }) {
  const c = useTheme();
  const fg = selected ? c.onPrimary : c.ink;
  const inside = (
    <>
      {dot ? <View style={[s.dot, { backgroundColor: dot }]} /> : null}
      {icon ? <Icon name={icon} size={16} color={selected ? fg : c.soft} /> : null}
      <T v="label" color={fg} numberOfLines={1} style={{ flexShrink: 1 }}>{label}</T>
    </>
  );
  const main = [s.chipMain, onRemove ? { paddingRight: 4 } : null];
  // The remove button sits beside the label, not inside it, so screen readers can reach both.
  return (
    <View style={[s.chip, { backgroundColor: selected ? c.primary : c.surface, borderColor: selected ? c.primary : c.line }]}>
      {onPress ? <Tap onPress={onPress} accessibilityState={{ selected }} style={main}>{inside}</Tap> : <View style={main}>{inside}</View>}
      {onRemove ? (
        <Tap accessibilityLabel={`Remove ${label}`} hitSlop={{ top: 6, bottom: 6, right: 8 }} onPress={onRemove} style={s.chipRemove}>
          <Icon name="close" size={14} color={selected ? fg : c.soft} />
        </Tap>
      ) : null}
    </View>
  );
}

/** What to show when there is nothing to show: what this place is for, and the next step. */
export function Empty({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  return (
    <View style={s.empty}>
      <T v="heading" style={{ textAlign: "center" }}>{title}</T>
      <T soft style={{ textAlign: "center" }}>{body}</T>
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  icon: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  button: { minHeight: 50, borderRadius: 14, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9 },
  chip: { maxWidth: 260, borderRadius: 19, borderWidth: 1, flexDirection: "row", alignItems: "stretch" },
  chipMain: { minHeight: 38, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 7, flexShrink: 1 },
  chipRemove: { paddingLeft: 6, paddingRight: 13, justifyContent: "center" },
  dot: { width: 9, height: 9, borderRadius: 3 },
  empty: { paddingHorizontal: 34, paddingVertical: 48, gap: 10, alignItems: "center" },
});
