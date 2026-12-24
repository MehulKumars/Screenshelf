import { useEffect, useState } from "react";
import { AppState, Platform, StatusBar } from "react-native";
import { screenshotReader } from "screenshot-reader";

const stack: { light: boolean }[] = [];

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

function apply() {
  const light = !!stack.at(-1)?.light;
  if (Platform.OS === "ios") StatusBar.setBarStyle(light ? "light-content" : "dark-content", true);
  else screenshotReader.setLightClock?.(light).catch(() => {});
}
