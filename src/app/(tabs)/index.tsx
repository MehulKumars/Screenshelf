import { useRouter } from "expo-router";
import { Linking, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { photoAccess } from "@/platform/photos";
import { useActions } from "@/state/actions";
import { useIndexState, useLoaded, useServices, useShots } from "@/state/hooks";
import { Button, Empty, IconButton, T, Tap } from "@/ui/basics";
import { count, plural } from "@/ui/dates";
import { Icon } from "@/ui/icons";
import { SelectionBar, useSelection } from "@/ui/selection";
import { Shelf } from "@/ui/shelf";
import { ShotGrid } from "@/ui/shot-grid";
import { useTheme } from "@/ui/theme";

export default function LibraryScreen() {
  const insets = useSafeAreaInsets();
  const index = useIndexState();
  const { shots, more } = useShots({});
  const selection = useSelection();
  const actions = useActions();
  const { data: access } = useLoaded(photoAccess, String(index.revision));

  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <ShotGrid
        shots={shots ?? []}
        onEnd={more}
        selection={selection}
        header={<Header />}
        empty={
          !shots || access === undefined ? undefined : access === "none" ? (
            <Empty title="Photo access is off" body="Turn it on in Settings to see and search your screenshots.">
              <Button label="Open Settings" onPress={() => void Linking.openSettings()} />
            </Empty>
          ) : (
            <Empty title="No screenshots yet" body="Take one and it will show up here. If yours are kept in a different folder, add that folder in Settings." />
          )
        }
      />
      <SelectionBar inTabs selection={selection} actions={actions} />
    </View>
  );
}

function Header() {
  const c = useTheme();
  const router = useRouter();
  const index = useIndexState();
  return (
    <View style={{ paddingHorizontal: 4 }}>
      <View style={s.top}>
        <T v="title" accessibilityRole="header" style={{ flex: 1 }}>{plural(index.total, "screenshot")}</T>
        <IconButton icon="tidy" label="Tidy up" onPress={() => router.push("/tidy")} />
        <IconButton icon="settings" label="Settings" onPress={() => router.push("/settings")} />
      </View>
      <Tap accessibilityRole="search" accessibilityLabel="Search your screenshots" onPress={() => router.navigate("/search")} style={[s.search, { backgroundColor: c.surface, borderColor: c.line }]}>
        <Icon name="search" size={21} color={c.primary} />
        <T soft style={{ flex: 1 }} numberOfLines={1}>Try “shoes” or “bill last month”</T>
      </Tap>
      <Reading />
      <Shelf />
    </View>
  );
}

/** Honest progress: how many are done, and that search already works on those. */
function Reading() {
  const c = useTheme();
  const { indexer } = useServices();
  const { total, waiting, paused } = useIndexState();
  if (!waiting || !total) return null;
  const done = total - waiting;
  return (
    <View style={[s.reading, { backgroundColor: c.wash }]}>
      <View style={{ flex: 1, gap: 6 }}>
        <T v="label" color={c.primary}>{paused ? `Paused at ${count(done)} of ${count(total)}` : `Read ${count(done)} of ${count(total)}. You can search those now`}</T>
        <View style={[s.track, { backgroundColor: c.dark ? c.sunken : c.surface }]}>
          <View style={{ height: 5, borderRadius: 3, backgroundColor: c.primary, width: `${Math.round((done / total) * 100)}%` }} />
        </View>
      </View>
      <IconButton icon={paused ? "play" : "pause"} label={paused ? "Continue reading" : "Pause reading"} color={c.primary} onPress={() => void indexer.setPaused(!paused)} />
    </View>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", paddingTop: 10, marginRight: -8 },
  search: { minHeight: 52, borderRadius: 16, borderWidth: 1, flexDirection: "row", alignItems: "center", gap: 11, paddingHorizontal: 16, marginTop: 8, marginBottom: 20 },
  reading: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 14, paddingLeft: 16, paddingRight: 6, paddingVertical: 8, marginBottom: 20 },
  track: { height: 5, borderRadius: 3, overflow: "hidden" },
});
