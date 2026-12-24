import * as MediaLibrary from "expo-media-library";
import { getLocales } from "expo-localization";
import { Platform } from "react-native";
import { screenshotReader } from "screenshot-reader";
import type { PhotoAccess, Source } from "@/indexer/indexer";

function toAccess(p: MediaLibrary.PermissionResponse): PhotoAccess {
  if (p.accessPrivileges) return p.accessPrivileges;
  return p.granted ? "all" : "none";
}

export async function photoAccess(): Promise<PhotoAccess> {
  if (Platform.OS === "web") return "all";
  return toAccess(await MediaLibrary.getPermissionsAsync(false, ["photo"]));
}

export async function askForPhotos(): Promise<{ access: PhotoAccess; canAskAgain: boolean }> {
  if (Platform.OS === "web") return { access: "all", canAskAgain: true };
  const p = await MediaLibrary.requestPermissionsAsync(false, ["photo"]);
  return { access: toAccess(p), canAskAgain: p.canAskAgain };
}

export const pickMorePhotos = () => MediaLibrary.presentPermissionsPicker(["photo"]);

/** Hindi reading doubles the work per screenshot, so it starts on only where it is likely to be useful. */
export function hindiByDefault(): boolean {
  return getLocales().some((l) => l.regionCode === "IN" || ["hi", "mr", "ne", "sa"].includes(l.languageCode ?? ""));
}

export function photoSource(options: () => { hindi: boolean; allowCloud: boolean }): Source {
  return {
    access: photoAccess,
    list: (o) => screenshotReader.list(o),
    read: (id) => screenshotReader.read(id, { ...options(), labels: true }),
  };
}

/** The media library names pictures by address, where our reader uses the bare id. */
export const address = (id: string) => (Platform.OS === "ios" ? `ph://${id}` : `content://media/external/images/media/${id}`);
export const idFrom = (address: string) => (Platform.OS === "ios" ? address.replace(/^ph:\/\//, "") : address.slice(address.lastIndexOf("/") + 1));

/**
 * Asks the system to delete the originals. The system shows its own confirmation. Returns the ones that are really gone,
 * which can be none (the person said no) or only some of them.
 */
export async function deleteOriginals(assetIds: string[]): Promise<string[]> {
  if (Platform.OS === "web") return assetIds;
  try {
    await MediaLibrary.Asset.delete(assetIds.map((id) => new MediaLibrary.Asset(address(id))));
  } catch {
    // Declining and failing both land here, so look at what is actually left.
  }
  const left = new Set((await screenshotReader.list({ everything: true })).map((i) => i.id));
  return assetIds.filter((id) => !left.has(id));
}

/** What this phone calls a place pictures are kept in. */
export const FOLDER = Platform.OS === "ios" ? "album" : "folder";
