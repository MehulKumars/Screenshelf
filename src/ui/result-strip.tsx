import { Image } from "expo-image";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { category } from "@/core/categories";
import type { Highlight } from "@/core/highlight";
import type { Shot } from "@/db/library";
import { usePrefs } from "@/state/hooks";
import { T, Tap } from "./basics";
import { dayOf } from "./dates";
import { Icon } from "./icons";
import { ShotImage } from "./shot-image";
import { CATEGORY_COLOURS, MARK, MARK_WASH, useTheme } from "./theme";

const STRIP = 118;

/**
 * One search result, cropped to the part that matched with the matching words marked. A whole phone screen shrunk to a
 * thumbnail is unreadable, so this shows the answer instead of making people open each one to check.
 */
export function ResultStrip({ shot, highlight, onPress }: { shot: Shot; highlight?: Highlight; onPress: () => void }) {
  const c = useTheme();
  const [prefs] = usePrefs();
  const [width, setWidth] = useState(0);
  const hidden = !!shot.sensitive && prefs.blurPrivate;
  const line = hidden ? null : (highlight?.line ?? null);

  return (
    <Tap onPress={onPress} accessibilityLabel={`${shot.title}, ${category(shot.category).name}, ${dayOf(shot.takenAt)}${line ? `. Matched: ${line.t}` : ""}`} style={[s.card, { backgroundColor: c.surface }]}>
      <View style={{ height: STRIP, backgroundColor: c.sunken, overflow: "hidden" }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {line && width ? <Crop shot={shot} width={width} highlight={highlight!} /> : <ShotImage shot={shot} style={StyleSheet.absoluteFill} badge={false} />}
        {hidden ? (
          <View style={s.private}>
            <Icon name="vault" size={16} color="#ffffff" />
            <T v="label" color="#ffffff">Private. Tap to view</T>
          </View>
        ) : null}
      </View>
      <View style={[s.caption, { borderColor: c.line }]}>
        <View style={[s.dot, { backgroundColor: CATEGORY_COLOURS[shot.category] }]} />
        <T v="strong" numberOfLines={1} style={{ flex: 1 }}>{shot.title || "Screenshot"}</T>
        <T v="small" soft>{dayOf(shot.takenAt)}</T>
      </View>
    </Tap>
  );
}

function Crop({ shot, width, highlight }: { shot: Shot; width: number; highlight: Highlight }) {
  const { line, boxes } = highlight;
  if (!line) return null;
  // Magnify short lines a little so they fill the strip, but never so much that text looks blown up.
  const zoom = Math.min(Math.max(0.86 / Math.max(line.w, 0.01), 1), 1.45);
  const w = width * zoom;
  const h = (w * shot.height) / Math.max(shot.width, 1);
  const x = Math.min(Math.max((line.x + line.w / 2) * w - width / 2, 0), w - width);
  const y = Math.min(Math.max((line.y + line.h / 2) * h - STRIP / 2, 0), Math.max(h - STRIP, 0));
  return (
    <View style={{ position: "absolute", width: w, height: h, left: -x, top: -y }}>
      <Image source={shot.uri} recyclingKey={String(shot.id)} style={StyleSheet.absoluteFill} contentFit="fill" accessible={false} />
      {boxes.map((b, i) => (
        <View key={i} style={{ position: "absolute", left: b.x * w - 3, top: b.y * h - 1, width: b.w * w + 6, height: b.h * h + 2, borderRadius: 4, borderBottomWidth: 2.5, borderColor: MARK, backgroundColor: MARK_WASH }} />
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 14, overflow: "hidden", marginBottom: 12 },
  caption: { borderTopWidth: StyleSheet.hairlineWidth, flexDirection: "row", alignItems: "center", gap: 9, paddingHorizontal: 14, paddingVertical: 11 },
  dot: { width: 9, height: 9, borderRadius: 3 },
  private: { position: "absolute", left: 12, bottom: 12, borderRadius: 9, backgroundColor: "#14242acc", flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 11, paddingVertical: 7 },
});
