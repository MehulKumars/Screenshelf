import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { BackHandler, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { ShotActions } from "@/state/actions";
import { IconButton, T } from "./basics";
import { useTheme } from "./theme";

export interface Selection {
  ids: ReadonlySet<number>;
  active: boolean;
  toggle: (id: number) => void;
  addAll: (ids: number[]) => void;
  set: (ids: number[]) => void;
  clear: () => void;
}

export function useSelection(): Selection {
  const [ids, setIds] = useState<ReadonlySet<number>>(new Set());
  const active = ids.size > 0;
  useEffect(() => {
    if (!active) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => (setIds(new Set()), true));
    return () => sub.remove();
  }, [active]);
  return {
    ids,
    active,
    toggle: (id) => {
      void Haptics.selectionAsync().catch(() => {});
      setIds((old) => {
        const next = new Set(old);
        if (!next.delete(id)) next.add(id);
        return next;
      });
    },
    addAll: (more) => setIds((old) => new Set([...old, ...more])),
    set: (all) => setIds(new Set(all)),
    clear: () => setIds(new Set()),
  };
}

/** What can be done with several screenshots at once. Works the same on every screen that lists them. */
export function SelectionBar({ selection, actions, inTabs }: { selection: Selection; actions: ShotActions; inTabs?: boolean }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  if (!selection.active) return null;
  const ids = [...selection.ids];
  const then = (job: Promise<boolean>) => void job.then((done) => done && selection.clear());
  return (
    <View style={[s.bar, { backgroundColor: c.surface, borderColor: c.line, paddingBottom: (inTabs ? 0 : insets.bottom) + 6 }]}>
      <IconButton icon="close" label="Stop selecting" onPress={selection.clear} />
      <T v="strong" style={{ flex: 1 }}>{ids.length} selected</T>
      <IconButton icon="star" label="Add to favourites" onPress={() => then(actions.favourite(ids, true))} />
      <IconButton icon="folder" label="Add to a collection" onPress={() => then(actions.collect(ids))} />
      <IconButton icon="vault" label="Move to vault" onPress={() => then(actions.moveToVault(ids))} />
      <IconButton icon="trash" label="Delete" color={c.danger} onPress={() => then(actions.remove(ids))} />
    </View>
  );
}

const s = StyleSheet.create({
  bar: { position: "absolute", left: 0, right: 0, bottom: 0, borderTopWidth: StyleSheet.hairlineWidth, flexDirection: "row", alignItems: "center", paddingHorizontal: 8, paddingTop: 6 },
});
