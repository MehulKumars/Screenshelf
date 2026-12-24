import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { BackHandler } from "react-native";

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
