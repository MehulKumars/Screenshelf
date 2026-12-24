import screens from "../../../e2e/fixtures/screens.json";
import type { RawAnalysis } from "@/core/types";
import type { ScreenshotReader } from "./types";

export type * from "./types";

/** The browser preview has no photo library, so it uses the made-up sample screenshots. */
export const screenshotReader: ScreenshotReader = {
  list: async () =>
    screens.map((s) => ({ id: s.id, uri: `/samples/${s.file}`, filename: s.file, width: s.width, height: s.height, takenAt: Date.parse(s.takenAt) })),
  folders: async () => [],
  read: async (id) => {
    await new Promise((r) => setTimeout(r, 15));
    return screens.find((s) => s.id === id)!.raw as RawAnalysis;
  },
  copyToFile: async () => "image/png",
};
