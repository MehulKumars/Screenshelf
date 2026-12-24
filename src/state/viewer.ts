import { createContext, use } from "react";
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

/** Tiles currently on screen, so a closing picture can fly back to its own. */
export const tiles = new Map<number, HostInstance>();

export function measure(view: HostInstance | null | undefined): Promise<Rect | undefined> {
  return new Promise((done) => {
    if (!view) return done(undefined);
    view.measureInWindow((x, y, w, h) => done(w > 0 && h > 0 ? { x, y, w, h } : undefined));
  });
}
