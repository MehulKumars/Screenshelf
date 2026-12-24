import * as Clipboard from "expo-clipboard";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, StyleSheet, TextInput, View } from "react-native";
import Animated, { FadeInDown, FadeOutDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Collection } from "@/db/library";
import { deleteOriginals } from "@/platform/photos";
import { shareOriginal } from "@/platform/share";
import { ActionsContext, type ShotActions } from "@/state/actions";
import { useServices } from "@/state/hooks";
import { Button, T, Tap } from "./basics";
import { plural } from "./dates";
import { Icon } from "./icons";
import { Sheet } from "./sheet";
import { type, useTheme } from "./theme";

type Ask =
  | { kind: "collect"; ids: number[]; done: (ok: boolean) => void }
  | { kind: "vault"; ids: number[]; done: (ok: boolean) => void };

/** Carries out actions on screenshots and shows what they need: a choice, an explanation, or a short confirmation. */
export function ActionsHost({ children }: { children: ReactNode }) {
  const { library, indexer, vault } = useServices();
  const [message, setMessage] = useState<string>();
  const [ask, setAsk] = useState<Ask>();
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const say = (text: string) => {
    clearTimeout(timer.current);
    setMessage(text);
    AccessibilityInfo.announceForAccessibility(text);
    timer.current = setTimeout(() => setMessage(undefined), 2600);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  const attempt = async (job: () => Promise<boolean>, failed: string) => {
    try {
      return await job();
    } catch (e) {
      console.warn(e);
      say(failed);
      return false;
    }
  };

  const actions: ShotActions = {
    say,
    favourite: (ids, on) =>
      attempt(async () => {
        await library.setFavourite(ids, on);
        await indexer.refresh();
        return true;
      }, "Could not change favourites"),
    collect: (ids) => new Promise((done) => setAsk({ kind: "collect", ids, done })),
    moveToVault: (ids) => new Promise((done) => setAsk({ kind: "vault", ids, done })),
    remove: (ids) =>
      attempt(async () => {
        const shots = await library.byIds(ids);
        const gone = new Set(await deleteOriginals(shots.map((x) => x.assetId)));
        await library.forget(shots.filter((x) => gone.has(x.assetId)).map((x) => x.id));
        await indexer.refresh();
        if (gone.size) say(`Deleted ${plural(gone.size, "screenshot")}`);
        return gone.size > 0;
      }, "Could not delete. Check photo access in Settings"),
    share: (assetId) => attempt(() => shareOriginal(assetId), "Could not share this screenshot"),
    copy: (text, what) =>
      attempt(async () => {
        await Clipboard.setStringAsync(text);
        say(`${what} copied`);
        return true;
      }, "Could not copy"),
  };

  const close = (ok: boolean) => {
    ask?.done(ok);
    setAsk(undefined);
  };

  const confirmVault = async () => {
    if (ask?.kind !== "vault") return;
    setBusy(true);
    const ok = await attempt(async () => {
      const moved = await vault.moveIn(ask.ids);
      await indexer.refresh();
      say(moved ? `Moved ${plural(moved, "screenshot")} to the vault` : "Nothing was moved");
      return moved > 0;
    }, "Could not move to the vault. Nothing was deleted");
    setBusy(false);
    close(ok);
  };

  return (
    <ActionsContext value={actions}>
      {children}
      <CollectSheet ask={ask?.kind === "collect" ? ask : undefined} onClose={close} say={say} />
      <Sheet open={ask?.kind === "vault"} title="Move to the vault?" onClose={() => close(false)}>
        <T>An encrypted copy is kept here and the original is deleted from your gallery. Your phone will ask you to confirm the deletion.</T>
        <T soft>Vault screenshots exist only on this phone. Removing the app deletes them, so move them out first if you change phones. Copies already in a cloud backup or your gallery’s recently deleted folder are not affected.</T>
        <Button label="Move to vault" icon="vault" busy={busy} onPress={() => void confirmVault()} />
      </Sheet>
      {message ? <Message text={message} /> : null}
    </ActionsContext>
  );
}

function CollectSheet({ ask, onClose, say }: { ask?: Extract<Ask, { kind: "collect" }>; onClose: (ok: boolean) => void; say: (m: string) => void }) {
  const c = useTheme();
  const { library, indexer } = useServices();
  const [name, setName] = useState("");
  const [all, setAll] = useState<Collection[]>([]);
  const open = !!ask;
  useEffect(() => {
    if (open) library.collections().then((x) => setAll(x.filter((y) => !y.query)), console.warn);
  }, [open, library]);

  const add = async (id: number, to: string) => {
    if (!ask) return;
    await library.addToCollection(id, ask.ids);
    await indexer.refresh();
    say(`Added to ${to}`);
    setName("");
    onClose(true);
  };
  const create = async () => {
    const n = name.trim();
    if (n) await add(await library.createCollection(n), n);
  };
  return (
    <Sheet open={open} title="Add to a collection" onClose={() => onClose(false)}>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <TextInput value={name} onChangeText={setName} onSubmitEditing={() => void create()} placeholder="New collection" placeholderTextColor={c.soft} maxLength={60} returnKeyType="done"
          style={[type.body, s.input, { color: c.ink, backgroundColor: c.surface, borderColor: c.line }]} />
        <Button label="Create" onPress={() => void create()} disabled={!name.trim()} />
      </View>
      {all.map((x) => (
        <Tap key={x.id} onPress={() => void add(x.id, x.name)} style={[s.row, { borderColor: c.line }]}>
          <Icon name="folder" size={22} color={c.soft} />
          <T v="strong" style={{ flex: 1 }} numberOfLines={1}>{x.name}</T>
          <T v="small" soft>{x.count}</T>
        </Tap>
      ))}
    </Sheet>
  );
}

function Message({ text }: { text: string }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Animated.View entering={FadeInDown.duration(180)} exiting={FadeOutDown.duration(140)} pointerEvents="none" style={[s.message, { bottom: insets.bottom + 84 }]}>
      <View style={[s.pill, { backgroundColor: c.ink }]}>
        <T v="label" color={c.bg}>{text}</T>
      </View>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  input: { flex: 1, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, height: 50 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 54, borderBottomWidth: StyleSheet.hairlineWidth },
  message: { position: "absolute", left: 24, right: 24, alignItems: "center" },
  pill: { paddingHorizontal: 18, paddingVertical: 11, borderRadius: 13 },
});
