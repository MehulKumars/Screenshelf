/** One line of recognised text. Positions are fractions of the image, 0 to 1, from the top left. */
export interface OcrLine {
  t: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Recogniser confidence, 0 to 1, when the platform gives one. */
  c?: number;
  /** Flat [left, width] pairs, one per whitespace-separated word in `t`. */
  wx?: number[];
}

export interface ImageLabel {
  name: string;
  c: number;
}

/** What the native reader returns for one screenshot. */
export interface RawAnalysis {
  lines: OcrLine[];
  /** Words the second reader saw start with a sign rather than a digit, and the middle of each. Android with Hindi on. */
  prices?: { t: string; x: number; y: number }[];
  labels: ImageLabel[];
  /** 64-bit difference hash as 16 hex characters. */
  hash: string;
  /** Average colours in a grid 8 wide and 16 high, as RRGGBB strings joined together. */
  grid: string;
}

export type EntityKind = "link" | "email" | "phone" | "amount" | "code" | "upi";

export interface Entity {
  kind: EntityKind;
  value: string;
}

export type SensitiveKind = "card" | "password" | "code" | "recovery" | "id";

export type CategoryId =
  | "money" | "travel" | "shopping" | "chats" | "social" | "food" | "reading" | "code"
  | "places" | "events" | "documents" | "logins" | "health" | "media" | "games" | "other";

/** Everything worked out about a screenshot from its text and picture. */
export interface Understanding {
  title: string;
  category: CategoryId;
  tags: string[];
  app: string | null;
  text: string;
  lines: OcrLine[];
  entities: Entity[];
  sensitive: SensitiveKind | null;
  /** The colour this screenshot is remembered by, as #rrggbb. */
  tint: string;
}
