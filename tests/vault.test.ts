import { beforeEach, describe, expect, it } from "vitest";
import { Vault, type VaultFiles } from "@/vault/vault";
import { sampleLibrary } from "./fixtures";

let gallery: Set<string>;
let sealed: Set<string>;
let files: VaultFiles;
let s: Awaited<ReturnType<typeof sampleLibrary>>;
let vault: Vault;
const idOf = async (asset: string) => (await s.library.list()).find((x) => x.assetId === asset)!.id;

beforeEach(async () => {
  s = await sampleLibrary();
  gallery = new Set((await s.library.list()).map((x) => x.assetId));
  sealed = new Set();
  files = {
    seal: async (id) => (sealed.add(id), { file: id, mime: "image/png" }),
    open: async (f) => `data:${f}`,
    restore: async (f) => void gallery.add(f),
    remove: async (f) => void sealed.delete(f),
    deleteOriginals: async (ids) => ids.filter((id) => gallery.delete(id)),
    list: async () => [...sealed],
  };
  vault = new Vault(s.db, s.library, files);
});

describe("vault", () => {
  it("moves a screenshot out of the gallery, the library and search", async () => {
    const id = await idOf("recovery");
    expect(await vault.moveIn([id])).toBe(1);
    expect(gallery.has("recovery")).toBe(false);
    expect(await s.library.detail(id)).toBeNull();
    expect((await vault.items()).map((i) => i.file)).toEqual(["recovery"]);
    expect(await vault.items("twelve words")).toHaveLength(1);
    expect(await vault.items("nothing like this")).toHaveLength(0);
  });

  it("changes nothing when the person declines", async () => {
    files.deleteOriginals = async () => [];
    const id = await idOf("recovery");
    expect(await vault.moveIn([id])).toBe(0);
    expect(gallery.has("recovery")).toBe(true);
    expect(sealed.size).toBe(0);
    expect(await vault.items()).toEqual([]);
    expect(await s.library.detail(id)).not.toBeNull();
  });

  it("never deletes an original when encrypting fails", async () => {
    let asked = false;
    files.deleteOriginals = async () => ((asked = true), []);
    const seal = files.seal;
    files.seal = async (id) => {
      if (id === "otp") throw new Error("disk full");
      return seal(id);
    };
    await expect(vault.moveIn([await idOf("recovery"), await idOf("otp")])).rejects.toThrow("disk full");
    expect(asked).toBe(false);
    expect(sealed.size).toBe(0);
  });

  it("keeps the copies whose originals are gone when only some were deleted", async () => {
    files.deleteOriginals = async (ids) => ids.filter((id) => id === "recovery" && gallery.delete(id));
    expect(await vault.moveIn([await idOf("recovery"), await idOf("otp")])).toBe(1);
    expect([...sealed]).toEqual(["recovery"]);
    expect(gallery.has("otp")).toBe(true);
  });

  it("keeps every copy when it cannot tell what was deleted", async () => {
    files.deleteOriginals = async (ids) => {
      ids.forEach((id) => gallery.delete(id));
      throw new Error("lost contact with the photo library");
    };
    await expect(vault.moveIn([await idOf("recovery")])).rejects.toThrow();
    expect([...sealed]).toEqual(["recovery"]);
    expect(await vault.items()).toHaveLength(1);
  });

  it("only discards the vault copy after the picture is back in the gallery", async () => {
    await vault.moveIn([await idOf("recovery")]);
    const [item] = await vault.items();
    files.restore = async () => {
      throw new Error("no space");
    };
    await expect(vault.moveOut(item!)).rejects.toThrow("no space");
    expect(sealed.has("recovery")).toBe(true);
    files.restore = async (f) => void gallery.add(f);
    await vault.moveOut(item!);
    expect(gallery.has("recovery")).toBe(true);
    expect(sealed.size).toBe(0);
  });

  it("clears files left by a crash, but nothing it knows about", async () => {
    await vault.moveIn([await idOf("recovery")]);
    sealed.add("stray");
    await vault.sweep();
    expect([...sealed]).toEqual(["recovery"]);
  });
});
