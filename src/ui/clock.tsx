import { screenshotReader } from "screenshot-reader";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { AppState, Platform } from "react-native";

const stack: { light: boolean }[] = [];
const apply = () => void screenshotReader.setLightClock?.(!!stack.at(-1)?.light).catch(() => {});

/** On Android the usual status bar component gets one change through and then no more, so this sets the colour directly. */
function AndroidClock({ light }: { light: boolean }) {
  const [mine] = useState(() => ({ light }));
  useEffect(() => {
    stack.push(mine);
    // Android makes a new window in some cases, such as when the app is reopened after a while.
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

const OtherClock = ({ light }: { light: boolean }) => <StatusBar style={light ? "light" : "dark"} />;

/** Colours the phone's clock and battery so they can be read against what is behind them. The last one shown wins. */
export const Clock = Platform.OS === "android" ? AndroidClock : OtherClock;
