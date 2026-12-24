import { Image } from "expo-image";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Modal, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useActions } from "@/state/actions";
import { useIndexState, useLoaded, useServices } from "@/state/hooks";
import { useLock } from "@/state/use-lock";
import { Button, Empty, IconButton, T, Tap } from "@/ui/basics";
import { dayOf } from "@/ui/dates";
import { Icon } from "@/ui/icons";
import { LockScreen } from "@/ui/lock-screen";
import { Sheet } from "@/ui/sheet";
import { GUTTER, type, useTheme } from "@/ui/theme";
import type { VaultItem } from "@/vault/vault";

export default function VaultScreen() {
  // No grace period here: leaving the app or the tab locks it at once.
  const { locked, unlock, relock } = useLock(true, 0);
  const [here, setHere] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setHere(true);
      return () => {
        setHere(false);
        relock();
      };
    }, [relock]),
  );
  if (!here) return null;
  return locked ? <LockScreen title="The vault is locked" body="For screenshots you would not want in your gallery." onUnlock={() => unlock("Unlock the vault")} /> : <Contents />;
}

function Contents() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { vault, indexer } = useServices();
  const { say } = useActions();
  const { revision } = useIndexState();
  const [search, setSearch] = useState("");
  const { data, reload } = useLoaded(() => vault.items(search), `${revision}/${search}`);
  const [viewing, setViewing] = useState<{ item: VaultItem; uri: string }>();
  const [discarding, setDiscarding] = useState(false);

  const view = (item: VaultItem) => vault.open(item).then((uri) => setViewing({ item, uri }), () => say("Could not open this one"));
  const finish = async (job: Promise<void>, done: string, failed: string) => {
    try {
      await job;
      setViewing(undefined);
      setDiscarding(false);
      reload();
      say(done);
      void indexer.sync();
    } catch (e) {
      console.warn(e);
      say(failed);
    }
  };

  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <T v="title" accessibilityRole="header" style={s.title}>Vault</T>
      {data?.length || search ? (
        <View style={[s.field, { backgroundColor: c.surface, borderColor: c.line }]}>
          <Icon name="search" size={20} color={c.soft} />
          <TextInput value={search} onChangeText={setSearch} placeholder="Search the vault" placeholderTextColor={c.soft} accessibilityLabel="Search the vault" autoCapitalize="none" autoCorrect={false}
            style={[type.body, { flex: 1, height: 48, color: c.ink, lineHeight: undefined }]} />
        </View>
      ) : null}
      <ScrollView contentContainerStyle={{ paddingHorizontal: GUTTER, paddingBottom: 30 }}>
        {data?.length === 0 ? (
          <Empty title={search ? "No match in the vault" : "The vault is empty"} body={search ? "Try fewer words." : "Open a screenshot with a password, ID or card on it and choose Vault. It is encrypted here and deleted from your gallery."} />
        ) : null}
        {data?.map((item) => (
          <Tap key={item.id} onPress={() => void view(item)} style={[s.row, { borderColor: c.line }]}>
            <View style={[s.lock, { backgroundColor: c.wash }]}><Icon name="vault" size={20} color={c.primary} /></View>
            <View style={{ flex: 1 }}>
              <T v="strong" numberOfLines={1}>{item.title || "Screenshot"}</T>
              <T v="small" soft>{dayOf(item.takenAt)}</T>
            </View>
            <Icon name="chevron" size={18} color={c.soft} />
          </Tap>
        ))}
      </ScrollView>

      <Modal visible={!!viewing} animationType="fade" onRequestClose={() => setViewing(undefined)} statusBarTranslucent navigationBarTranslucent>
        <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top, paddingBottom: insets.bottom + 10 }}>
          <View style={s.viewTop}>
            <IconButton icon="close" label="Close" onPress={() => setViewing(undefined)} />
            <T v="strong" numberOfLines={1} style={{ flex: 1 }}>{viewing?.item.title}</T>
          </View>
          {/* Kept in memory only, never written to the image cache. */}
          {viewing ? <Image source={viewing.uri} cachePolicy="none" contentFit="contain" style={{ flex: 1 }} accessibilityLabel={viewing.item.title} /> : null}
          <View style={s.viewFoot}>
            <Button kind="quiet" label="Put back in gallery" style={{ flex: 1 }} onPress={() => viewing && void finish(vault.moveOut(viewing.item), "Back in your gallery", "Could not save it to your gallery. It is still in the vault")} />
            <Button kind="quiet" label="Delete" onPress={() => setDiscarding(true)} />
          </View>
          <Sheet open={discarding} title="Delete this for good?" onClose={() => setDiscarding(false)}>
            <T>This is the only copy. It cannot be brought back.</T>
            <Button kind="danger" label="Delete for good" icon="trash" onPress={() => viewing && void finish(vault.discard(viewing.item), "Deleted", "Could not delete it")} />
          </Sheet>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  title: { paddingTop: 10, paddingHorizontal: GUTTER, paddingBottom: 12 },
  field: { marginHorizontal: GUTTER, marginBottom: 8, borderRadius: 14, borderWidth: 1, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14 },
  row: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 68, borderBottomWidth: StyleSheet.hairlineWidth },
  lock: { width: 42, height: 42, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  viewTop: { flexDirection: "row", alignItems: "center", paddingHorizontal: 6 },
  viewFoot: { flexDirection: "row", gap: 10, paddingHorizontal: GUTTER, paddingTop: 12 },
});
