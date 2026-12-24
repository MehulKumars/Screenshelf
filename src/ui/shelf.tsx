import { useRouter } from "expo-router";
import { ScrollView, StyleSheet, View } from "react-native";
import { category } from "@/core/categories";
import type { CategoryId } from "@/core/types";
import type { Shot } from "@/db/library";
import { useIndexState, useLoaded, useServices } from "@/state/hooks";
import { T, Tap } from "./basics";
import { count } from "./dates";
import { ShotImage } from "./shot-image";
import { CATEGORY_COLOURS, GUTTER, useTheme } from "./theme";

/** Categories standing on a shelf: each one a few of its newest screenshots, with its colour on the edge below. */
export function Shelf() {
  const c = useTheme();
  const { library } = useServices();
  const { revision } = useIndexState();
  const { data } = useLoaded(async () => {
    const counts = (await library.categoryCounts()).filter((x) => x.category !== "other" || x.count > 0);
    const covers = await Promise.all(counts.map((x) => library.list({ category: x.category }, 3)));
    return counts.map((x, i) => ({ ...x, covers: covers[i]! })).sort((a, b) => Number(a.category === "other") - Number(b.category === "other"));
  }, String(revision));

  if (!data?.length) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: GUTTER }} style={{ marginHorizontal: -GUTTER }}>
      {data.map((x) => (
        <Section key={x.category} id={x.category} total={x.count} covers={x.covers} line={c.line} />
      ))}
    </ScrollView>
  );
}

/** Taller in front, shorter behind, like things of different sizes on a real shelf. */
const SIZES = [
  { width: 50, height: 92 },
  { width: 44, height: 80 },
  { width: 40, height: 70 },
];

function Section({ id, total, covers, line }: { id: CategoryId; total: number; covers: Shot[]; line: string }) {
  const router = useRouter();
  const { name } = category(id);
  const width = covers.reduce((w, _, i) => w + SIZES[i]!.width + (i ? 4 : 0), 0);
  return (
    <Tap accessibilityLabel={`${name}, ${total} screenshots`} onPress={() => router.push({ pathname: "/browse", params: { category: id } })} style={{ minWidth: Math.max(width + 22, 92) }}>
      <View style={s.row}>
        {covers.map((shot, i) => (
          <ShotImage key={shot.id} shot={shot} badge={false} style={[SIZES[i]!, s.cover]} />
        ))}
      </View>
      <View style={[s.edge, { backgroundColor: line }]}>
        <View style={[s.colour, { width: Math.max(width, 34), backgroundColor: CATEGORY_COLOURS[id] }]} />
      </View>
      <T v="label" numberOfLines={1} style={{ marginTop: 8, paddingRight: 14 }}>{name}</T>
      <T v="small" soft>{count(total)}</T>
    </Tap>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-end", gap: 4, height: 96 },
  cover: { borderTopLeftRadius: 7, borderTopRightRadius: 7, borderBottomLeftRadius: 2, borderBottomRightRadius: 2 },
  edge: { height: 5 },
  colour: { height: 5 },
});
