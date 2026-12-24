import { Image, type ImageStyle } from "expo-image";
import { type StyleProp, StyleSheet, View } from "react-native";
import type { Shot } from "@/db/library";
import { usePrefs } from "@/state/hooks";
import { Icon } from "./icons";
import { useTheme } from "./theme";

/** A screenshot, blurred if it looks private and that setting is on. */
export function ShotImage({ shot, style, reveal, position = "top", badge = true }: {
  shot: Pick<Shot, "id" | "uri" | "sensitive">; style?: StyleProp<ImageStyle>; reveal?: boolean; position?: "top" | "center"; badge?: boolean;
}) {
  const c = useTheme();
  const [prefs] = usePrefs();
  const hidden = !!shot.sensitive && prefs.blurPrivate && !reveal;
  return (
    <View style={[{ overflow: "hidden", backgroundColor: c.sunken }, style]}>
      <Image source={shot.uri} recyclingKey={String(shot.id)} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={position} transition={90} blurRadius={hidden ? 28 : 0} accessible={false} />
      {hidden && badge ? (
        <View style={s.badge}>
          <Icon name="vault" size={15} color="#ffffff" />
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  badge: { position: "absolute", left: 7, bottom: 7, width: 26, height: 26, borderRadius: 8, backgroundColor: "#14242ab8", alignItems: "center", justifyContent: "center" },
});
