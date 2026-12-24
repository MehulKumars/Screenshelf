import { useEffect, useRef, useState } from "react";
import { BackHandler, Linking, type TextInputInstance, View } from "react-native";
import Animated, { useAnimatedStyle, useDerivedValue, withTiming } from "react-native-reanimated";
import { photoAccess } from "@/platform/photos";
import { useActions } from "@/state/actions";
import { useIndexState, useLoaded, useServices, useShots } from "@/state/hooks";
import { useVoice } from "@/state/use-voice";
import { Button, Empty } from "@/ui/basics";
import { count, plural } from "@/ui/dates";
import { Dock, type Page, SelectionDock } from "@/ui/dock";
import { SearchLayer } from "@/ui/search-layer";
import { useSelection } from "@/ui/selection";
import { Shelf } from "@/ui/shelf";
import { useTheme } from "@/ui/theme";
import { Wall } from "@/ui/wall";

export default function Home() {
  const c = useTheme();
  const actions = useActions();
  const { library } = useServices();
  const index = useIndexState();
  const { shots } = useShots({});
  const { data: access } = useLoaded(photoAccess, String(index.revision));
  const selection = useSelection();
  const input = useRef<TextInputInstance>(null);
  const [page, setPage] = useState<Page>("wall");
  const [visited, setVisited] = useState(false);
  const [searching, setSearching] = useState(false);
  const [text, setText] = useState("");

  const search = (on: boolean) => {
    setSearching(on);
    if (on) return;
    if (text) void library.rememberSearch(text);
    setText("");
    input.current?.blur();
  };
  const voice = useVoice({
    onText: (t) => {
      setSearching(true);
      setText(t);
    },
    onProblem: actions.say,
  });
  useEffect(() => {
    if (!searching) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => (search(false), true));
    return () => sub.remove();
  });

  const at = useDerivedValue(() => withTiming(page === "wall" ? 0 : 1, { duration: 190 }));
  const wall = useAnimatedStyle(() => ({ opacity: 1 - at.get(), transform: [{ scale: 1 - at.get() * 0.03 }] }));
  const shelf = useAnimatedStyle(() => ({ opacity: at.get(), transform: [{ scale: 0.97 + at.get() * 0.03 }] }));
  const done = index.total - index.waiting;
  const note = index.waiting && index.total ? (index.paused ? `Paused at ${count(done)} of ${count(index.total)}` : `Reading ${count(done)} of ${count(index.total)}`) : index.unreadable ? `${plural(index.total, "screenshot")}, ${count(index.unreadable)} could not be read` : plural(index.total, "screenshot");

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Animated.View style={[{ flex: 1 }, wall]} pointerEvents={page === "wall" ? "auto" : "none"} accessibilityElementsHidden={page !== "wall"} importantForAccessibility={page === "wall" ? "auto" : "no-hide-descendants"}>
        <Wall
          shots={shots}
          selection={selection}
          note={note}
          title={shots && !shots.length ? "Screenshots" : undefined}
          empty={
            access === undefined ? null : access === "none" ? (
              <Empty title="Photo access is off" body="Turn it on to see and search your screenshots.">
                <Button label="Open Settings" onPress={() => void Linking.openSettings()} style={{ marginTop: 12 }} />
              </Empty>
            ) : (
              <Empty title="Nothing here yet" body="Take a screenshot and it will show up. If yours are kept in another folder, add that folder in Settings." />
            )
          }
        />
      </Animated.View>
      {visited ? (
        <Animated.View style={[{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }, shelf]} pointerEvents={page === "shelf" ? "auto" : "none"} accessibilityElementsHidden={page !== "shelf"} importantForAccessibility={page === "shelf" ? "auto" : "no-hide-descendants"}>
          <Shelf active={page === "shelf"} />
        </Animated.View>
      ) : null}
      {searching ? <SearchLayer text={text} onText={setText} /> : null}
      <Dock
        page={page}
        onPage={(p) => {
          setVisited(true);
          setPage(p);
        }}
        text={text}
        onText={setText}
        searching={searching}
        onSearching={search}
        listening={voice.listening}
        onMic={voice.listening ? voice.stop : voice.start}
        input={input}
        hidden={selection.active}
      />
      <SelectionDock selection={selection} actions={actions} />
    </View>
  );
}
