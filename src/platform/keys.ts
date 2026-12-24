import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";

/**
 * Both keys are random, made on this phone, and kept in the Android Keystore or iOS Keychain. They never leave it,
 * so a copy of the app's files is unreadable anywhere else.
 */
const DATABASE_KEY = "database-key-v1";
const VAULT_KEY = "vault-key-v1";

async function getOrCreate(name: string, keychainAccessible: number): Promise<{ key: string; created: boolean }> {
  const saved = await SecureStore.getItemAsync(name);
  if (saved) return { key: saved, created: false };
  const key = [...Crypto.getRandomBytes(32)].map((b) => b.toString(16).padStart(2, "0")).join("");
  await SecureStore.setItemAsync(name, key, { keychainAccessible });
  return { key, created: true };
}

/** Readable after the first unlock since restart, because background reading needs the database while the phone is locked. */
export const databaseKey = () => getOrCreate(DATABASE_KEY, SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY);

/** Readable only while the phone is unlocked. */
export const vaultKey = async () => (await getOrCreate(VAULT_KEY, SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY)).key;

export async function forgetKeys() {
  await SecureStore.deleteItemAsync(DATABASE_KEY);
  await SecureStore.deleteItemAsync(VAULT_KEY);
}
