import { useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Image } from "expo-image";
import type { Collection } from "@/db/library";
import { useIndexState, useLoaded, useServices } from "@/state/hooks";
import { Button, Empty, IconButton, T, Tap } from "@/ui/basics";
import { plural } from "@/ui/dates";
import { Icon } from "@/ui/icons";
import { Sheet } from "@/ui/sheet";
import { GUTTER, type, useTheme } from "@/ui/theme";

export default function CollectionsScreen() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { library, indexer } = useServices();
  const { revision } = useIndexState();
  const { data } = useLoaded(() => library.collections(), String(revision));
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");

  const close = () => {
    setAdding(false);
    setName("");
    setQuery("");
  };
  const create = async () => {
    const id = await library.createCollection(name, query.trim() || null);
    await indexer.refresh();
    close();
    router.push({ pathname: "/browse", params: { collection: id } });
  };
  const input = [type.body, s.input, { color: c.ink, backgroundColor: c.surface, borderColor: c.line }];

  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <View style={s.top}>
        <T v="title" accessibilityRole="header" style={{ flex: 1 }}>Collections</T>
        <IconButton icon="plus" label="New collection" onPress={() => setAdding(true)} />
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: GUTTER, paddingBottom: 30, gap: 12, flexGrow: 1 }}>
        {data?.length === 0 ? (
          <Empty title="Keep related screenshots together" body="Make a collection for a trip, a project or gift ideas. Add screenshots by hand, or give it a search and it fills itself.">
            <Button label="New collection" icon="plus" onPress={() => setAdding(true)} style={{ marginTop: 10 }} />
          </Empty>
        ) : null}
        {data?.map((x) => <CollectionCard key={x.id} item={x} onPress={() => router.push({ pathname: "/browse", params: { collection: x.id } })} />)}
      </ScrollView>

      <Sheet open={adding} title="New collection" onClose={close}>
        <View style={{ gap: 6 }}>
          <T v="label">Name</T>
          <TextInput value={name} onChangeText={setName} placeholder="Goa trip" placeholderTextColor={c.soft} maxLength={60} autoFocus style={input} accessibilityLabel="Name" />
        </View>
        <View style={{ gap: 6 }}>
          <T v="label">Fill it with a search (optional)</T>
          <TextInput value={query} onChangeText={setQuery} placeholder="goa" placeholderTextColor={c.soft} maxLength={200} autoCapitalize="none" style={input} accessibilityLabel="Search that fills this collection" />
          <T v="small" soft>New screenshots that match are added on their own. Leave this empty to add them yourself.</T>
        </View>
        <Button label="Create collection" onPress={() => void create()} disabled={!name.trim()} />
      </Sheet>
    </View>
  );
}

function CollectionCard({ item, onPress }: { item: Collection; onPress: () => void }) {
  const c = useTheme();
  return (
    <Tap onPress={onPress} style={[s.card, { backgroundColor: c.surface }]}>
      <View style={[s.covers, { backgroundColor: c.sunken }]}>
        {item.covers.length ? item.covers.map((uri) => <Image key={uri} source={uri} style={s.cover} contentFit="cover" contentPosition="top" />) : (
          <View style={s.blank}><Icon name={item.query ? "search" : "folder"} size={26} color={c.soft} /></View>
        )}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T v="strong" numberOfLines={2}>{item.name}</T>
        <T v="small" soft numberOfLines={2}>{item.query ? `Fills itself with “${item.query}”` : plural(item.count, "screenshot")}</T>
      </View>
      <Icon name="chevron" size={18} color={c.soft} />
    </Tap>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", paddingTop: 10, paddingLeft: GUTTER, paddingRight: 10, paddingBottom: 12 },
  input: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, height: 50, lineHeight: undefined },
  card: { flexDirection: "row", alignItems: "center", gap: 14, borderRadius: 14, padding: 10, paddingRight: 14 },
  covers: { flexDirection: "row", width: 132, height: 92, borderRadius: 9, overflow: "hidden", gap: 2 },
  cover: { flex: 1, height: "100%" },
  blank: { flex: 1, alignItems: "center", justifyContent: "center" },
});
