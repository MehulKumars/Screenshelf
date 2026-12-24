import type { RawAnalysis } from "@/core/types";

export interface FoundImage {
  id: string;
  uri: string;
  /** Empty on iOS, where names carry no information. */
  filename: string;
  width: number;
  height: number;
  /** Milliseconds since 1970. */
  takenAt: number;
}

export interface Folder {
  id: string;
  name: string;
  count: number;
}

export interface ReadOptions {
  hindi?: boolean;
  labels?: boolean;
  allowCloud?: boolean;
}

export interface ScreenshotReader {
  /** Screenshots on the phone, newest first. */
  list(options: { everything?: boolean; folders?: string[] }): Promise<FoundImage[]>;
  /** Other image folders that could be included. */
  folders(): Promise<Folder[]>;
  read(id: string, options: ReadOptions): Promise<RawAnalysis>;
  /** Copies the original to a file we own and returns its MIME type. */
  copyToFile(id: string, destination: string): Promise<string>;
  /** Android only: white clock and battery icons for dark screens, or dark ones for light screens. */
  setLightClock?(on: boolean): Promise<void>;
}
