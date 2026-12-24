import type { Library } from "@/db/library";

export interface PrefValues {
  welcomed: boolean;
  theme: "system" | "light" | "dark";
  /** Ask for a fingerprint, face or passcode to open the app. */
  lock: boolean;
  /** Blank the preview in the app switcher, and block screenshots of this app on Android. */
  hidePreview: boolean;
  /** Blur screenshots that look private until they are tapped. */
  blurPrivate: boolean;
  hindi: boolean;
  allowCloud: boolean;
  columns: 2 | 3 | 4 | 5;
}

const DEFAULTS: PrefValues = { welcomed: false, theme: "system", lock: false, hidePreview: false, blurPrivate: true, hindi: false, allowCloud: true, columns: 3 };

export class Prefs {
  private listeners = new Set<() => void>();
  private constructor(private readonly library: Library, private values: PrefValues) {}

  static async load(library: Library, defaults: Partial<PrefValues>): Promise<Prefs> {
    const saved = await library.setting("prefs");
    return new Prefs(library, { ...DEFAULTS, ...defaults, ...(saved ? (JSON.parse(saved) as Partial<PrefValues>) : {}) });
  }

  get = () => this.values;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  async set(patch: Partial<PrefValues>) {
    this.values = { ...this.values, ...patch };
    this.listeners.forEach((fn) => fn());
    await this.library.setSetting("prefs", JSON.stringify(this.values));
  }
}
