import { createContext, use, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ListFilter, Shot } from "@/db/library";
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

const PAGE = 120;

/** A list of screenshots that loads more as it is scrolled and refreshes in place when the library changes. */
export function useShots(filter: ListFilter): { shots: Shot[] | undefined; more: () => void } {
  const { library } = useServices();
  const { revision } = useIndexState();
  const key = JSON.stringify(filter);
  const [state, setState] = useState<{ key: string; shots: Shot[]; end: boolean }>();
  const loading = useRef(false);
  const size = useRef(PAGE);

  useEffect(() => {
    size.current = PAGE;
  }, [key]);

  useEffect(() => {
    let live = true;
    const want = size.current;
    library.list(JSON.parse(key) as ListFilter, want).then((shots) => {
      if (live) setState({ key, shots, end: shots.length < want });
    }, console.warn);
    return () => {
      live = false;
    };
  }, [library, key, revision]);

  const current = state?.key === key ? state : undefined;
  const more = () => {
    const last = current?.shots.at(-1);
    if (!current || current.end || !last || loading.current) return;
    loading.current = true;
    library
      .list(filter, PAGE, last)
      .then((next) => {
        setState((s) => (s === current ? { key, shots: [...current.shots, ...next], end: next.length < PAGE } : s));
        size.current = current.shots.length + next.length;
      }, console.warn)
      .finally(() => (loading.current = false));
  };
  return { shots: current?.shots, more };
}
