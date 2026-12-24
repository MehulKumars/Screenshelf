import { createContext, use } from "react";

/** Things that can be done to screenshots from anywhere. Each resolves to true once it has actually happened. */
export interface ShotActions {
  favourite(ids: number[], on: boolean): Promise<boolean>;
  collect(ids: number[]): Promise<boolean>;
  moveToVault(ids: number[]): Promise<boolean>;
  remove(ids: number[]): Promise<boolean>;
  share(assetId: string): Promise<boolean>;
  copy(text: string, what: string): Promise<boolean>;
  say(message: string): void;
}

export const ActionsContext = createContext<ShotActions | null>(null);

export function useActions(): ShotActions {
  const a = use(ActionsContext);
  if (!a) throw new Error("useActions needs ActionsContext");
  return a;
}
