import type { VaultFiles } from "@/vault/vault";

/** The browser preview has no protected storage, so the vault only pretends. */
const pretend = new Map<string, string>();

export const vaultFiles: VaultFiles = {
  async seal(assetId) {
    pretend.set(assetId, assetId);
    return { file: assetId, mime: "image/png" };
  },
  async open(file) {
    const { default: screens } = await import("../../e2e/fixtures/screens.json");
    return `/samples/${screens.find((s) => s.id === file)!.file}`;
  },
  restore: async () => null,
  remove: async (file) => void pretend.delete(file),
  deleteOriginals: async (ids) => ids,
  list: async () => [...pretend.keys()],
};
