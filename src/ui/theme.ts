import { createContext, use } from "react";
import type { TextStyle } from "react-native";
import type { CategoryId } from "@/core/types";

const dark = {
  dark: true,
  bg: "#000000",
  raised: "#161618",
  raised2: "#232326",
  line: "#ffffff1c",
  ink: "#ffffff",
  soft: "#a4a4ab",
  danger: "#ff6b5e",
  glass: "#1c1c1f",
  scrim: "#000000b8",
};

const light: typeof dark = {
  dark: false,
  bg: "#efeff2",
  raised: "#ffffff",
  raised2: "#e3e3e8",
  line: "#00000014",
  ink: "#0b0b0c",
  soft: "#5f5f67",
  danger: "#d23b2c",
  glass: "#ffffff",
  scrim: "#00000066",
};

export type Theme = typeof dark;
export const themes = { light, dark };

/** Highlighter ink. Used only for what a search matched, so it always means the same thing. */
export const MARK = "#ffd24a";

export const CATEGORY_COLOURS: Record<CategoryId, string> = {
  money: "#1f8a5b", travel: "#2369c4", shopping: "#c8562a", chats: "#1f8f86", social: "#b8407f", food: "#c27a12", reading: "#6f51b8", code: "#4a6276",
  places: "#4b8f32", events: "#c23a34", documents: "#86663f", logins: "#8a4163", health: "#c94f56", media: "#4658c9", games: "#7440ab", other: "#6d6d75",
};

export const ThemeContext = createContext<Theme>(dark);
export const useTheme = () => use(ThemeContext);

export const face = { regular: "HostGrotesk_400Regular", medium: "HostGrotesk_500Medium", semibold: "HostGrotesk_600SemiBold", bold: "HostGrotesk_700Bold" };

export const type = {
  hero: { fontFamily: face.bold, fontSize: 38, lineHeight: 42, letterSpacing: -1.4 },
  title: { fontFamily: face.bold, fontSize: 25, lineHeight: 30, letterSpacing: -0.7 },
  heading: { fontFamily: face.semibold, fontSize: 19, lineHeight: 24, letterSpacing: -0.35 },
  strong: { fontFamily: face.semibold, fontSize: 16, lineHeight: 21, letterSpacing: -0.2 },
  body: { fontFamily: face.regular, fontSize: 16, lineHeight: 23, letterSpacing: -0.1 },
  small: { fontFamily: face.medium, fontSize: 14, lineHeight: 18, letterSpacing: -0.05 },
} satisfies Record<string, TextStyle>;

export const GUTTER = 18;

/** One spring for everything that moves, so the whole app feels like the same material. */
export const SPRING = { damping: 30, stiffness: 320, mass: 0.9 };
export const SNAPPY = { damping: 26, stiffness: 520, mass: 0.7 };
