import { View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { type Box, joinBoxes } from "@/core/highlight";
import { shade } from "@/core/tint";
import { MARK } from "./theme";

const hole = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}z`;

/** Sinks a screenshot into its own colour except for what matched. Works on any picture, light or dark, and leaves the text itself alone. */
export function Spotlight({ boxes, width, height, tint, dim = 0.62 }: { boxes: Box[]; width: number; height: number; tint: string; dim?: number }) {
  const px = joinBoxes(boxes, height / width).map((b) => {
    const pad = Math.min(b.h * height * 0.22, 7);
    return { x: b.x * width - pad, y: b.y * height - pad * 0.7, w: b.w * width + pad * 2, h: b.h * height + pad * 1.4 };
  });
  const cut = px.map((b) => hole(b.x, b.y, b.w, b.h, Math.min(8, b.h / 2, b.w / 2))).join("");
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, width, height }}>
      <Svg width={width + 1} height={height + 1}>
        <Path d={`M-2 -2H${width + 2}V${height + 2}H-2z${cut}`} fill={shade(tint || "#2c2c30", 0.1, 0.75)} fillOpacity={dim} fillRule="evenodd" />
      </Svg>
      {px.map((b, i) => (
        <View key={i} style={{ position: "absolute", left: b.x + 5, top: b.y + b.h + 2, width: Math.max(b.w - 10, 4), height: 3, borderRadius: 2, backgroundColor: MARK }} />
      ))}
    </View>
  );
}
