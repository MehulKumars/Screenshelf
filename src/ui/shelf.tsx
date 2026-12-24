import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { category } from "@/core/categories";
import { shade } from "@/core/tint";
import type { Shot } from "@/db/library";
import { useIndexState, useLoaded, useServices } from "@/state/hooks";
import { Button, IconButton, T, Tap } from "./basics";
import { count, plural } from "./dates";
import { Icon, type IconName } from "./icons";
import { Sheet } from "./sheet";
import { type ImageShot, ShotImage } from "./shot-image";
import { CATEGORY_COLOURS, GUTTER, type, useTheme } from "./theme";

/** Everything sorted: a card for each kind of screenshot with a hand of its newest ones, then collections and tools. */
export function Shelf({ active }: { active: boolean }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { library } = useServices();
  const { revision, waiting } = useIndexState();
  // Nothing is reloaded while this page is hidden, and clutter is only counted once reading has finished.
  const [version, setVersion] = useState(revision);
  if (active && version !== revision) setVersion(revision);
  const { data: tidy } = useLoaded(async () => (waiting ? undefined : library.clutter()), `${version}/${waiting > 0}`);
  const [adding, setAdding] = useState(false);
  const { data } = useLoaded(async () => {
    const counts = await library.categoryCounts();
    counts.sort((a, b) => Number(a.category === "other") - Number(b.category === "other") || b.count - a.count);
    const [covers, collections, favourites] = await Promise.all([
      Promise.all(counts.map((x) => library.list({ category: x.category }, 3))), library.collections(), library.list({ favourite: true }, 3),
    ]);
    return { groups: counts.map((x, i) => ({ ...x, covers: covers[i]! })), collections, favourites };
  }, String(version));

  const card = (Math.min(width, 720) - GUTTER * 2 - 10) / 2;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: GUTTER, paddingTop: insets.top + 22, paddingBottom: insets.bottom + 120, gap: 38 }}>
        <View style={{ gap: 20 }}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <T v="hero" accessibilityRole="header" style={{ flex: 1 }}>Shelf</T>
            <IconButton icon="settings" label="Settings" onPress={() => router.push("/settings")} style={{ borderRadius: 23, backgroundColor: c.raised }} />
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {data?.groups.map((g) => (
              <Card key={g.category} name={category(g.category).name} total={g.count} covers={g.covers} colour={CATEGORY_COLOURS[g.category]} width={card} onPress={() => router.push({ pathname: "/browse", params: { category: g.category } })} />
            ))}
          </View>
        </View>

        <View style={{ gap: 14 }}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <T v="title" accessibilityRole="header" style={{ flex: 1 }}>Collections</T>
            <IconButton icon="plus" label="New collection" onPress={() => setAdding(true)} style={{ marginRight: -8 }} />
          </View>
          {data && !data.collections.length && !data.favourites.length ? (
            <Tap onPress={() => setAdding(true)} depth={0.02} style={[s.blank, { backgroundColor: c.raised }]}>
              <T v="strong">Start one for a trip or a project</T>
              <T v="small" soft>Add screenshots by hand, or give it a search and it fills itself.</T>
            </Tap>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -GUTTER }} contentContainerStyle={{ gap: 10, paddingHorizontal: GUTTER }}>
              {data?.favourites.length ? <Card name="Favourites" covers={data.favourites} colour="#a07a12" width={card} onPress={() => router.push({ pathname: "/browse", params: { favourites: "1" } })} /> : null}
              {data?.collections.map((x) => (
                <Card key={x.id} name={x.name} total={x.query ? undefined : x.count} note={x.query ? "Fills itself" : undefined} covers={x.covers} colour={x.covers[0]?.tint ?? "#5b5b66"} width={card} onPress={() => router.push({ pathname: "/browse", params: { collection: x.id } })} />
              ))}
            </ScrollView>
          )}
        </View>

        <View style={{ flexDirection: "row", gap: 10 }}>
          <Tool icon="vault" name="Vault" note="Locked away" width={card} onPress={() => router.push("/vault")} />
          <Tool icon="tidy" name="Tidy up" note={tidy ? `${count(tidy)} to clear` : waiting ? "After reading" : "Nothing to clear"} width={card} onPress={() => router.push("/tidy")} />
        </View>
      </ScrollView>
      <LinearGradient pointerEvents="none" colors={[c.bg, c.bg + "00"]} style={{ position: "absolute", left: 0, right: 0, top: 0, height: insets.top + 14 }} />
      <NewCollection open={adding} onClose={() => setAdding(false)} />
    </View>
  );
}

const FAN = [
  { left: "8%", rotate: "-11deg", top: 20 },
  { left: "57%", rotate: "11deg", top: 20 },
  { left: "31%", rotate: "0deg", top: 4 },
] as const;

/** A hand of screenshots held up behind the edge of the card. */
function Card({ name, total, note, covers, colour, width, onPress }: { name: string; total?: number; note?: string; covers: (Shot | ImageShot)[]; colour: string; width: number; onPress: () => void }) {
  const c = useTheme();
  const w = width * 0.38;
  // The newest goes in the middle, on top.
  const order = covers.length === 1 ? [undefined, undefined, covers[0]] : covers.length === 2 ? [covers[1], undefined, covers[0]] : [covers[1], covers[2], covers[0]];
  const fg = c.dark ? "#ffffff" : shade(colour, 0.16, 0.7);
  return (
    <Tap accessibilityLabel={`${name}${total === undefined ? "" : `, ${plural(total, "screenshot")}`}`} onPress={onPress} depth={0.03} style={[s.card, { width, height: width * 1.08 }]}>
      <LinearGradient colors={c.dark ? [shade(colour, 0.3, 0.62), shade(colour, 0.13, 0.6)] : [shade(colour, 0.9, 0.7), shade(colour, 0.78, 0.6)]} style={StyleSheet.absoluteFill} />
      <View style={{ padding: 16, paddingBottom: 0, gap: 1 }}>
        <T v="heading" color={fg} numberOfLines={1}>{name}</T>
        <T v="small" color={fg} style={{ opacity: 0.68 }}>{note ?? (total === undefined ? " " : count(total))}</T>
      </View>
      <View style={{ flex: 1, marginTop: 12 }}>
        {order.map((x, i) => x ? (
          <ShotImage key={x.id} shot={x} style={[s.cover, { width: w, height: w * 1.9, left: FAN[i]!.left, top: FAN[i]!.top, transform: [{ rotate: FAN[i]!.rotate }] }]} />
        ) : null)}
      </View>
    </Tap>
  );
}

function Tool({ icon, name, note, width, onPress }: { icon: IconName; name: string; note: string; width: number; onPress: () => void }) {
  const c = useTheme();
  return (
    <Tap accessibilityLabel={`${name}. ${note}`} onPress={onPress} depth={0.03} style={[s.tool, { width, backgroundColor: c.raised }]}>
      <Icon name={icon} size={26} color={c.ink} />
      <View>
        <T v="heading">{name}</T>
        <T v="small" soft>{note}</T>
      </View>
    </Tap>
  );
}

function NewCollection({ open, onClose }: { open: boolean; onClose: () => void }) {
  const c = useTheme();
  const router = useRouter();
  const { library, indexer } = useServices();
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");
  const create = async () => {
    const id = await library.createCollection(name, query.trim() || null);
    await indexer.refresh();
    setName("");
    setQuery("");
    onClose();
    router.push({ pathname: "/browse", params: { collection: id } });
  };
  const input = [type.body, s.input, { color: c.ink, backgroundColor: c.raised2, lineHeight: undefined, outlineStyle: "none" } as object];
  return (
    <Sheet open={open} title="New collection" onClose={onClose}>
      <TextInput value={name} onChangeText={setName} placeholder="Name" placeholderTextColor={c.soft} maxLength={60} autoFocus style={input} accessibilityLabel="Name" />
      <TextInput value={query} onChangeText={setQuery} placeholder="Fill it with a search, like goa" placeholderTextColor={c.soft} maxLength={200} autoCapitalize="none" style={input} accessibilityLabel="Search that fills this collection" />
      <T v="small" soft>With a search, new screenshots that match join on their own. Leave it empty to add them yourself.</T>
      <Button label="Create" onPress={() => void create()} disabled={!name.trim()} />
    </Sheet>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 28, borderCurve: "continuous", overflow: "hidden" },
  cover: { position: "absolute", borderRadius: 11, borderCurve: "continuous" },
  blank: { borderRadius: 28, borderCurve: "continuous", padding: 20, gap: 4 },
  tool: { borderRadius: 28, borderCurve: "continuous", padding: 18, gap: 30 },
  input: { height: 56, borderRadius: 28, paddingHorizontal: 22 },
});
