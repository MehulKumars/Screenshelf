import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import type { ReactNode } from "react";
import { type StyleProp, StyleSheet, View, type ViewStyle } from "react-native";
import { shade } from "@/core/tint";
import type { Shot } from "@/db/library";
import { usePrefs } from "@/state/hooks";
import { Icon } from "./icons";
import { useTheme } from "./theme";

export type ImageShot = Pick<Shot, "id" | "uri" | "sensitive" | "tint">;

export function useHidden(shot: Pick<Shot, "sensitive">): boolean {
  const [prefs] = usePrefs();
  return !!shot.sensitive && prefs.blurPrivate;
}

/**
 * A screenshot on its own colour, so there is something of it to see before the picture has loaded. Private ones are
 * not loaded at all: only their colour is shown, which is both safer and faster than blurring.
 */
export function ShotImage({ shot, style, children }: { shot: ImageShot; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const c = useTheme();
  const hidden = useHidden(shot);
  const tint = shot.tint || (c.dark ? "#2a2a2d" : "#e4e4e8");
  return (
    <View style={[{ overflow: "hidden", backgroundColor: hidden ? shade(tint, 0.24) : c.dark ? shade(tint, 0.2) : shade(tint, 0.86) }, style]}>
      {hidden ? (
        <Cover tint={tint} />
      ) : (
        <Image source={shot.uri} recyclingKey={String(shot.id)} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top" cachePolicy="memory" transition={0} accessible={false} />
      )}
      {children}
    </View>
  );
}

export function Cover({ tint, size = 22 }: { tint: string; size?: number }) {
  return (
    <LinearGradient colors={[shade(tint, 0.34, 0.45), shade(tint, 0.13, 0.45)]} style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }]}>
      <Icon name="vault" size={size} color="#ffffffd0" />
    </LinearGradient>
  );
}
