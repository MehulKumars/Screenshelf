import { AESEncryptionKey, AESSealedData, aesDecryptAsync, aesEncryptAsync, CryptoDigestAlgorithm, digest, randomUUID } from "expo-crypto";
import { Directory, File, Paths } from "expo-file-system";
import * as MediaLibrary from "expo-media-library";
import { screenshotReader } from "screenshot-reader";
import type { VaultFiles } from "@/vault/vault";
import { vaultKey } from "./keys";
import { deleteOriginals } from "./photos";

const EXTENSIONS: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif" };

function folder(): Directory {
  const dir = new Directory(Paths.document, "vault");
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
}

const key = async () => AESEncryptionKey.import(await vaultKey(), "hex");

/** A plain copy that is deleted again even if something fails half way. */
async function withTemporary<T>(extension: string, job: (f: File) => Promise<T>): Promise<T> {
  const f = new File(Paths.cache, `${randomUUID()}.${extension}`);
  try {
    return await job(f);
  } finally {
    if (f.exists) f.delete();
  }
}

async function sha256(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  return [...new Uint8Array(await digest(CryptoDigestAlgorithm.SHA256, bytes))].join();
}

/** AES-256-GCM, which also detects a file that was damaged or tampered with. Every file gets its own random nonce. */
export const vaultFiles: VaultFiles = {
  async seal(assetId) {
    return withTemporary("tmp", async (plain) => {
      const mime = await screenshotReader.copyToFile(assetId, plain.uri);
      const bytes = await plain.bytes();
      const k = await key();
      const name = `${randomUUID()}.bin`;
      const sealed = new File(folder(), name);
      try {
        await sealed.write(await (await aesEncryptAsync(bytes, k)).combined());
        const check = await aesDecryptAsync(AESSealedData.fromCombined(await sealed.bytes()), k);
        if ((await sha256(new Uint8Array(check))) !== (await sha256(bytes))) throw new Error("The encrypted copy did not match the original");
      } catch (e) {
        if (sealed.exists) sealed.delete();
        throw e;
      }
      return { file: name, mime };
    });
  },

  async open(file, mime) {
    const data = await new File(folder(), file).bytes();
    return `data:${mime};base64,${await aesDecryptAsync(AESSealedData.fromCombined(data), await key(), { output: "base64" })}`;
  },

  async restore(file, mime) {
    const data = await new File(folder(), file).bytes();
    const bytes = await aesDecryptAsync(AESSealedData.fromCombined(data), await key());
    await withTemporary(EXTENSIONS[mime] ?? "png", async (plain) => {
      await plain.write(bytes);
      await MediaLibrary.Asset.create(plain.uri);
    });
  },

  async remove(file) {
    const f = new File(folder(), file);
    if (f.exists) f.delete();
  },

  deleteOriginals,

  list: async () => folder().list().flatMap((f) => (f instanceof File ? [f.name] : [])),
};
