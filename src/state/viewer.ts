import { createContext, use, useSyncExternalStore } from "react";
import type { HostInstance } from "react-native";
import type { Shot } from "@/db/library";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface OpenViewer {
  shots: Shot[];
  index: number;
  /** Where the tapped tile is on screen. The picture grows out of it. */
  from?: Rect;
  /** The search that led here, so the match can be pointed out. */
  q?: string;
}

export interface Viewer {
  open: (what: OpenViewer) => void;
}

export const ViewerContext = createContext<Viewer | null>(null);

export function useViewer(): Viewer {
  const v = use(ViewerContext);
  if (!v) throw new Error("useViewer needs ViewerContext");
  return v;
}

let showing = false;
const watchers = new Set<() => void>();
export function setViewerShowing(on: boolean): void {
  showing = on;
  for (const w of watchers) w();
}
/** Whether a picture is open, for things drawn above it that should match its dark surroundings. */
export const useViewerShowing = () =>
  useSyncExternalStore(
    (w) => {
      watchers.add(w);
      return () => watchers.delete(w);
    },
    () => showing,
  );

/** Tiles currently on screen, so a closing picture can fly back to its own. */
export const tiles = new Map<number, HostInstance>();

export function measure(view: HostInstance | null | undefined): Promise<Rect | undefined> {
  return new Promise((done) => {
    if (!view) return done(undefined);
    view.measureInWindow((x, y, w, h) => done(w > 0 && h > 0 ? { x, y, w, h } : undefined));
  });
}
