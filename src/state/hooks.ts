import { createContext, use, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ListFilter, Shot } from "@/db/library";
import { keepSame } from "./keep-same";
import type { Services } from "./services";

export const ServicesContext = createContext<Services | null>(null);

export function useServices(): Services {
  const s = use(ServicesContext);
  if (!s) throw new Error("useServices needs ServicesContext");
  return s;
}

export function useIndexState() {
  const { indexer } = useServices();
  return useSyncExternalStore(indexer.subscribe, indexer.getState, indexer.getState);
}

export function usePrefs() {
  const { prefs } = useServices();
  return [useSyncExternalStore(prefs.subscribe, prefs.get, prefs.get), (patch: Parameters<typeof prefs.set>[0]) => void prefs.set(patch)] as const;
}

/** Loads something whenever `key` changes, keeping the old value on screen until the new one is ready. */
export function useLoaded<T>(load: () => Promise<T>, key: string): { data: T | undefined; reload: () => void } {
  const [data, setData] = useState<T>();
  const [turn, setTurn] = useState(0);
  const latest = useRef(load);
  useEffect(() => {
    latest.current = load;
  });
  useEffect(() => {
    let live = true;
    latest.current().then((d) => live && setData(() => d), (e) => console.warn(e));
    return () => {
      live = false;
    };
  }, [key, turn]);
  return { data, reload: useCallback(() => setTurn((n) => n + 1), []) };
}

const FIRST = 90;
const ALL = 200_000;

/**
 * Every matching screenshot. The first screenful arrives on its own so there is something to look at straight away, and
 * the rest follows. Rows are small, and having all of them is what lets the wall jump to any year.
 */
export function useShots(filter: ListFilter): { shots: Shot[] | undefined } {
  const { library } = useServices();
  const { revision } = useIndexState();
  const key = JSON.stringify(filter);
  const [state, setState] = useState<{ key: string; shots: Shot[] }>();
  const loaded = useRef("");

  useEffect(() => {
    let live = true;
    void (async () => {
      const f = JSON.parse(key) as ListFilter;
      if (loaded.current !== key) {
        const shots = await library.list(f, FIRST);
        if (!live) return;
        setState({ key, shots });
        loaded.current = key;
        if (shots.length < FIRST) return;
      }
      const shots = await library.list(f, ALL);
      if (live) setState((old) => ({ key, shots: keepSame(old?.key === key ? old.shots : undefined, shots) }));
    })().catch(console.warn);
    return () => {
      live = false;
    };
  }, [library, key, revision]);

  return { shots: state?.key === key ? state.shots : undefined };
}
