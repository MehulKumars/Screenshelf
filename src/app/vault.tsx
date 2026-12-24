import { Image } from "expo-image";
import { useState } from "react";
import { Modal, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useActions } from "@/state/actions";
import { useIndexState, useLoaded, useServices } from "@/state/hooks";
import { useLock } from "@/state/use-lock";
import { Button, Empty, IconButton, T, Tap } from "@/ui/basics";
import { dayOf } from "@/ui/dates";
import { Icon } from "@/ui/icons";
import { LockScreen } from "@/ui/lock-screen";
import { Sheet } from "@/ui/sheet";
import { Cover } from "@/ui/shot-image";
import { GUTTER, ThemeContext, themes, type, useTheme } from "@/ui/theme";
import { TopBar, useTopSpace } from "@/ui/top-bar";
import type { VaultItem } from "@/vault/vault";

export default function VaultScreen() {
  // No grace period here: leaving the app or this screen locks it at once.
  const { locked, unlock } = useLock(true, 0);
  if (!locked) return <Contents />;
  return (
    <View style={{ flex: 1 }}>
      <LockScreen title="Vault" body="For what should not sit in your gallery." onUnlock={() => unlock("Unlock the vault")} />
      <TopBar title="" />
    </View>
  );
}

function Contents() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const top = useTopSpace();
  const { width } = useWindowDimensions();
  const { vault, indexer } = useServices();
  const { say } = useActions();
  const { revision } = useIndexState();
  const [search, setSearch] = useState("");
  const { data, reload } = useLoaded(() => vault.items(search), `${revision}/${search}`);
  const [viewing, setViewing] = useState<{ item: VaultItem; uri: string }>();
  const [discarding, setDiscarding] = useState(false);
  const cell = (Math.min(width, 720) - GUTTER * 2 - 8) / 2;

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
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: GUTTER, paddingTop: top + 8, paddingBottom: insets.bottom + 40, gap: 16 }}>
        {data?.length || search ? (
          <View style={[s.field, { backgroundColor: c.raised }]}>
            <Icon name="search" size={20} color={c.soft} />
            <TextInput value={search} onChangeText={setSearch} placeholder="Search the vault" placeholderTextColor={c.soft} accessibilityLabel="Search the vault" autoCapitalize="none" autoCorrect={false}
              style={[type.body, { flex: 1, height: 52, color: c.ink, lineHeight: undefined, outlineStyle: "none" } as object]} />
          </View>
        ) : null}
        {data?.length === 0 ? <Empty title={search ? "No match" : "Nothing locked away"} body={search ? "Try fewer words." : "Open a screenshot with a password, ID or card on it and choose Vault. It is encrypted here and deleted from your gallery."} /> : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {data?.map((item) => (
            <Tap key={item.id} accessibilityLabel={`${item.title}, ${dayOf(item.takenAt)}`} onPress={() => void view(item)} depth={0.03} style={[s.item, { width: cell, height: cell * 1.15 }]}>
              <Cover tint={item.tint || "#3a3a44"} size={26} />
              <View style={s.label}>
                <T v="strong" color="#ffffff" numberOfLines={1}>{item.title || "Screenshot"}</T>
                <T v="small" color="#ffffffb0">{dayOf(item.takenAt)}</T>
              </View>
            </Tap>
          ))}
        </View>
      </ScrollView>
      <TopBar title="Vault" />

      <Modal visible={!!viewing} animationType="fade" onRequestClose={() => setViewing(undefined)} statusBarTranslucent navigationBarTranslucent>
        <ThemeContext value={themes.dark}>
          <View style={{ flex: 1, backgroundColor: "#000000", paddingTop: insets.top + 6, paddingBottom: insets.bottom + 14 }}>
            <View style={s.top}>
              <IconButton icon="close" label="Close" onPress={() => setViewing(undefined)} style={{ borderRadius: 23, backgroundColor: "#ffffff1f" }} />
              <T v="heading" numberOfLines={1} style={{ flex: 1 }}>{viewing?.item.title}</T>
            </View>
            {/* Kept in memory only, never written to the image cache. */}
            {viewing ? <Image source={viewing.uri} cachePolicy="none" contentFit="contain" style={{ flex: 1, marginVertical: 14 }} accessibilityLabel={viewing.item.title} /> : null}
            <View style={{ flexDirection: "row", gap: 10, paddingHorizontal: 14 }}>
              <Button label="Put back in gallery" style={{ flex: 1 }} onPress={() => viewing && void finish(vault.moveOut(viewing.item), "Back in your gallery", "Could not save it to your gallery. It is still in the vault")} />
              <Button kind="quiet" label="Delete" onPress={() => setDiscarding(true)} />
            </View>
            <Sheet open={discarding} title="Delete this for good?" onClose={() => setDiscarding(false)}>
              <T soft>This is the only copy. It cannot be brought back.</T>
              <Button kind="danger" label="Delete for good" onPress={() => viewing && void finish(vault.discard(viewing.item), "Deleted", "Could not delete it")} />
            </Sheet>
          </View>
        </ThemeContext>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  field: { height: 52, borderRadius: 26, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 18 },
  item: { borderRadius: 26, borderCurve: "continuous", overflow: "hidden" },
  label: { position: "absolute", left: 16, right: 16, bottom: 14 },
  top: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 14 },
});
