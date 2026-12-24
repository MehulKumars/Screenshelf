import { createContext, use } from "react";
import type { TextStyle } from "react-native";
import type { CategoryId } from "@/core/types";

const light = {
  dark: false,
  bg: "#eef1f2",
  surface: "#ffffff",
  sunken: "#e0e6e8",
  line: "#d0d9dc",
  ink: "#14242a",
  soft: "#4e6169",
  primary: "#0e5561",
  onPrimary: "#ffffff",
  wash: "#d3e4e6",
  danger: "#ad3226",
  scrim: "#0b1a1fb3",
};

const dark: typeof light = {
  dark: true,
  bg: "#172126",
  surface: "#213037",
  sunken: "#0f181c",
  line: "#34464e",
  ink: "#e9eff0",
  soft: "#a6b7bd",
  primary: "#92c8cb",
  onPrimary: "#0b2a30",
  wash: "#29444b",
  danger: "#f29a8d",
  scrim: "#060c0fcc",
};

export type Theme = typeof light;
export const themes = { light, dark };

/** Highlighter ink. Used only for what a search matched, so it always means the same thing. */
export const MARK = "#ffd24a";
export const MARK_WASH = "#ffcf3d5c";

export const CATEGORY_COLOURS: Record<CategoryId, string> = {
  money: "#2e8b62", travel: "#2f72ba", shopping: "#c9652c", chats: "#2f9a94", social: "#b8528c", food: "#cc8c17", reading: "#7a5db5", code: "#5d7282",
  places: "#5b9b3b", events: "#cb473d", documents: "#8d7050", logins: "#94506c", health: "#d56663", media: "#5869cb", games: "#7f4dab", other: "#8b999f",
};

export const ThemeContext = createContext<Theme>(light);
export const useTheme = () => use(ThemeContext);

const face = { regular: "AnekLatin_400Regular", medium: "AnekLatin_500Medium", semibold: "AnekLatin_600SemiBold", bold: "AnekLatin_700Bold" };

export const type = {
  title: { fontFamily: face.bold, fontSize: 30, lineHeight: 36, letterSpacing: -0.3 },
  heading: { fontFamily: face.semibold, fontSize: 20, lineHeight: 26 },
  body: { fontFamily: face.regular, fontSize: 16, lineHeight: 23 },
  strong: { fontFamily: face.semibold, fontSize: 16, lineHeight: 22 },
  label: { fontFamily: face.medium, fontSize: 14, lineHeight: 19 },
  small: { fontFamily: face.regular, fontSize: 13.5, lineHeight: 18 },
} satisfies Record<string, TextStyle>;

export const GUTTER = 18;
