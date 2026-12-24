import { Directory, File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { screenshotReader } from "screenshot-reader";

/** Shares the original file. The temporary copy is cleared the next time something is shared. */
export async function shareOriginal(assetId: string): Promise<boolean> {
  const dir = new Directory(Paths.cache, "shared");
  if (dir.exists) dir.delete();
  dir.create({ intermediates: true });
  const plain = new File(dir, "screenshot");
  const mime = await screenshotReader.copyToFile(assetId, plain.uri);
  const named = new File(dir, `screenshot.${mime === "image/jpeg" ? "jpg" : (mime.split("/")[1] ?? "png")}`);
  plain.moveSync(named);
  await Sharing.shareAsync(named.uri, { mimeType: mime, dialogTitle: "Share screenshot" });
  return true;
}
