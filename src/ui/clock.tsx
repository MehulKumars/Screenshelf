import { useEffect, useState, useSyncExternalStore } from "react";
import { AppState, Platform, StatusBar } from "react-native";
import { screenshotReader } from "screenshot-reader";

const stack: { light: boolean }[] = [];
const listeners = new Set<() => void>();
const isLight = () => !!stack.at(-1)?.light;

/**
 * Colours the phone's clock and battery so they can be read against what is behind them. The last one shown wins.
 *
 * This keeps its own list instead of using the status bar component, because the router mounts one of those too, and tried on
 * both systems, changes made later through it did not reach the screen.
 */
export function Clock({ light }: { light: boolean }) {
  const [mine] = useState(() => ({ light }));
  useEffect(() => {
    stack.push(mine);
    // The system can start a new window, such as when the app is reopened after a while.
    const sub = AppState.addEventListener("change", (s) => s === "active" && apply());
    return () => {
      sub.remove();
      stack.splice(stack.indexOf(mine), 1);
      apply();
    };
  }, [mine]);
  useEffect(() => {
    stack[stack.indexOf(mine)]!.light = light;
    apply();
  }, [mine, light]);
  return null;
}

/**
 * On iPhone the screen in front decides the colour, so the navigator has to be told as well. Android has no need of this.
 * What `Clock` sets there only counts where there is no navigator, such as on the welcome screen.
 */
export function useClockOption(): { statusBarStyle?: "light" | "dark" } {
  const light = useSyncExternalStore((f) => (listeners.add(f), () => void listeners.delete(f)), isLight, isLight);
  return Platform.OS === "ios" ? { statusBarStyle: light ? "light" : "dark" } : {};
}

function apply() {
  const light = isLight();
  if (Platform.OS === "ios") StatusBar.setBarStyle(light ? "light-content" : "dark-content", true);
  else screenshotReader.setLightClock?.(light).catch(() => {});
  listeners.forEach((f) => f());
}
