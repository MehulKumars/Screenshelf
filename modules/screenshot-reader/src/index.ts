import { requireNativeModule } from "expo";
import type { ScreenshotReader } from "./types";

export type * from "./types";
export const screenshotReader = requireNativeModule<ScreenshotReader>("ScreenshotReader");
