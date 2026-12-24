import { FlashList } from "@shopify/flash-list";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Keyboard, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CATEGORIES, category } from "@/core/categories";
import { type Highlight, highlight } from "@/core/highlight";
import { isEmptyQuery, parseQuery, type Query } from "@/core/query";
import { shade } from "@/core/tint";
import type { Shot } from "@/db/library";
import type { SearchOutcome } from "@/db/search";
import { useIndexState, useLoaded, useServices } from "@/state/hooks";
import { useViewer } from "@/state/viewer";
import { Chip, Empty, T, Tap } from "./basics";
import { dayOf, plural } from "./dates";
import { ShotImage, useHidden } from "./shot-image";
import { Spotlight } from "./spotlight";
import { CATEGORY_COLOURS, GUTTER, type, useTheme } from "./theme";

interface Found extends SearchOutcome {
  text: string;
  query: Query;
  highlights: Map<number, Highlight>;
}

/** Highlights are worked out for this many results up front, and the rest as they are scrolled to. */
const EAGER = 16;

/** Search takes over the screen in place. Results change with every letter. */
export function SearchLayer({ text, onText }: { text: string; onText: (t: string) => void }) {
  const c = useTheme();
  const { library, searcher } = useServices();
  const { revision } = useIndexState();
  const [anyDateFor, setAnyDateFor] = useState<string>();
  const [found, setFound] = useState<Found>();
  const turn = useRef(0);

  useEffect(() => {
    const mine = ++turn.current;
    const query = parseQuery(text);
    if (anyDateFor === text) query.date = null;
    if (isEmptyQuery(query)) return;
    // A short wait so fast typing does not queue up a search for every letter.
    const wait = setTimeout(async () => {
      const outcome = await searcher.search(query);
      const lines = await library.linesFor(outcome.results.slice(0, EAGER).map((r) => r.shot.id));
      // Halfway through a word there is often no match yet. Saying so would only flash at someone who is still typing.
      if (!outcome.results.length) await new Promise((r) => setTimeout(r, 380));
      if (mine !== turn.current) return; // Something newer was typed.
      setFound({ ...outcome, text, query, highlights: new Map([...lines].map(([id, l]) => [id, highlight(l, outcome.groups)])) });
    }, 45);
    return () => clearTimeout(wait);
  }, [text, anyDateFor, searcher, library, revision]);

  const typed = !isEmptyQuery(parseQuery(text));
  // The last results stay up while more of the same search is typed, but never for a different one.
  const current = found && (text.startsWith(found.text) || found.text.startsWith(text));
  return (
    <Animated.View entering={FadeIn.duration(140)} exiting={FadeOut.duration(140)} style={[StyleSheet.absoluteFill, { backgroundColor: c.bg }]}>
      {typed ? current ? <Results found={found} onAnyDate={() => setAnyDateFor(text)} /> : null : <Ideas onPick={onText} />}
    </Animated.View>
  );
}

type Row = { kind: "note"; key: string; text: string } | { kind: "shot"; key: string; index: number };

function Results({ found, onAnyDate }: { found: Found; onAnyDate: () => void }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const viewer = useViewer();
  const { library } = useServices();
  const { waiting } = useIndexState();
  const { results, corrected, query, text } = found;
  const [late, setLate] = useState<{ found: Found; map: Map<number, Highlight> }>({ found, map: new Map() });
  const extra = late.found === found ? late.map : undefined;

  const loadMore = async (ids: number[]) => {
    const missing = ids.filter((id) => !found.highlights.has(id) && !extra?.has(id));
    if (!missing.length) return;
    const lines = await library.linesFor(missing);
    setLate((old) => ({ found, map: new Map([...(old.found === found ? old.map : []), ...[...lines].map(([id, l]) => [id, highlight(l, found.groups)] as const)]) }));
  };

  const direct = results.filter((r) => r.direct).length;
  const rows: Row[] = [];
  results.forEach((r, i) => {
    if (i === direct && direct) rows.push({ kind: "note", key: "related", text: "Related" });
    rows.push({ kind: "shot", key: String(r.shot.id), index: i });
  });
  const headline = !results.length ? "" : corrected.length ? `Showing ${corrected.map((x) => x.to).join(", ")}` : direct ? plural(direct, "match", "matches") : `Related to ${found.groups.map((g) => g.term).join(" ")}`;
  const filtered = query.date || query.hasLink || query.favourite;

  return (
    <>
      <FlashList
        data={rows}
        extraData={extra}
        keyExtractor={(r) => r.key}
        getItemType={(r) => r.kind}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        onViewableItemsChanged={({ viewableItems }) => {
          const last = Math.max(0, ...viewableItems.map((v) => v.index ?? 0));
          void loadMore(rows.slice(0, last + 10).flatMap((r) => (r.kind === "shot" ? [results[r.index]!.shot.id] : [])));
        }}
        contentContainerStyle={{ paddingHorizontal: 14, paddingTop: insets.top + 18, paddingBottom: insets.bottom + 380 }}
        ListHeaderComponent={
          <View style={{ paddingHorizontal: 4, paddingBottom: 16, gap: 12 }}>
            {headline ? <T v="title" accessibilityRole="header">{headline}</T> : null}
            {filtered ? (
              <View style={{ flexDirection: "row", gap: 8 }}>
                {query.date ? <Chip label={query.date.label} selected onRemove={onAnyDate} /> : null}
                {query.hasLink ? <Chip label="Has a link" icon="link" selected /> : null}
                {query.favourite ? <Chip label="Favourites" icon="star" selected /> : null}
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <Empty
            title="No match"
            body={query.date ? "Nothing from that time fits. Remove the date to search everything." : waiting ? `${plural(waiting, "screenshot")} still to be read, so it may turn up soon.` : "Try fewer words, or something else you remember seeing on it."}
          />
        }
        renderItem={({ item }) => {
          if (item.kind === "note") return <T v="heading" soft accessibilityRole="header" style={{ paddingHorizontal: 4, paddingTop: 14, paddingBottom: 14 }}>{item.text}</T>;
          const { shot } = results[item.index]!;
          return (
            <Result
              shot={shot}
              first={item.index === 0}
              highlight={found.highlights.get(shot.id) ?? extra?.get(shot.id)}
              onPress={() => {
                Keyboard.dismiss();
                void library.rememberSearch(text);
                viewer.open({ shots: results.map((r) => r.shot), index: item.index, q: text });
              }}
            />
          );
        }}
      />
      <LinearGradient pointerEvents="none" colors={[c.bg, c.bg + "00"]} style={{ position: "absolute", left: 0, right: 0, top: 0, height: insets.top + 16 }} />
    </>
  );
}

/** One result, cropped to the part that matched and lit there, so the answer can be read without opening anything. */
function Result({ shot, highlight: h, first, onPress }: { shot: Shot; highlight?: Highlight; first: boolean; onPress: () => void }) {
  const { width: window } = useWindowDimensions();
  const c = useTheme();
  const hidden = useHidden(shot);
  const width = Math.min(window - 28, 640);
  const height = first ? 196 : 142;
  const line = hidden ? null : h?.line;
  return (
    <Tap onPress={onPress} depth={0.02} accessibilityLabel={`${shot.title}, ${category(shot.category).name}, ${dayOf(shot.takenAt)}${line ? `. Matched: ${line.t}` : ""}${hidden ? ", private" : ""}`} style={{ marginBottom: 24 }}>
      <View style={{ height, borderRadius: 24, borderCurve: "continuous", overflow: "hidden", backgroundColor: shade(shot.tint || "#2c2c30", c.dark ? 0.2 : 0.8) }}>
        {line && h ? <Crop shot={shot} width={width} height={height} highlight={h} /> : <ShotImage shot={shot} style={StyleSheet.absoluteFill} />}
      </View>
      <View style={s.caption}>
        <T v="strong" numberOfLines={1} style={{ flex: 1 }}>{shot.title || "Screenshot"}</T>
        <T v="small" soft>{hidden ? "Private" : dayOf(shot.takenAt)}</T>
      </View>
    </Tap>
  );
}

function Crop({ shot, width, height, highlight: h }: { shot: Shot; width: number; height: number; highlight: Highlight }) {
  const line = h.line!;
  // Magnify short lines a little so they fill the card, but never so much that text looks blown up.
  const zoom = Math.min(Math.max(0.84 / Math.max(line.w, 0.01), 1), 1.5);
  const w = width * zoom;
  const full = (w * shot.height) / Math.max(shot.width, 1);
  const x = Math.min(Math.max((line.x + line.w / 2) * w - width / 2, 0), w - width);
  const y = Math.min(Math.max((line.y + line.h / 2) * full - height / 2, 0), Math.max(full - height, 0));
  // Only what is inside the crop needs drawing.
  const near = h.boxes.filter((b) => (b.y + b.h) * full > y - 10 && b.y * full < y + height + 10).map((b) => ({ x: (b.x * w - x) / width, y: (b.y * full - y) / height, w: (b.w * w) / width, h: (b.h * full) / height }));
  return (
    <>
      <View style={{ position: "absolute", width: w, height: full, left: -x, top: -y }}>
        <Image source={shot.uri} recyclingKey={String(shot.id)} style={StyleSheet.absoluteFill} contentFit="fill" cachePolicy="memory" accessible={false} />
      </View>
      <Spotlight boxes={near} width={width} height={height} tint={shot.tint} dim={0.66} />
    </>
  );
}

const EXAMPLES = ["boarding pass", "bill last month", "wifi password", "paneer recipe", "with a link"];

/** Before anything is typed: your last searches, or a few to try, set large enough to hit without looking. */
function Ideas({ onPick }: { onPick: (q: string) => void }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { library } = useServices();
  const { revision } = useIndexState();
  const [cleared, setCleared] = useState(0);
  const { data } = useLoaded(async () => {
    const [recent, counts] = await Promise.all([library.recentSearches(), library.categoryCounts()]);
    return { recent, counts: new Map(counts.map((x) => [x.category, x.count])) };
  }, `${revision}/${cleared}`);
  if (!data) return null;
  const list = data.recent.length ? data.recent.slice(0, 6) : EXAMPLES;

  return (
    <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: GUTTER, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 380, gap: 34 }}>
      <View>
        <View style={{ flexDirection: "row", alignItems: "center", paddingBottom: 10 }}>
          <T v="small" soft style={{ flex: 1 }}>{data.recent.length ? "Recent" : "Try"}</T>
          {data.recent.length ? <Tap hitSlop={14} onPress={() => void library.clearSearches().then(() => setCleared((n) => n + 1))}><T v="small" soft>Clear</T></Tap> : null}
        </View>
        {list.map((q) => (
          <Tap key={q} accessibilityLabel={`Search for ${q}`} depth={0.02} onPress={() => onPick(q)} style={{ minHeight: 47, justifyContent: "center" }}>
            <T numberOfLines={1} style={[type.hero, { fontSize: 31, lineHeight: 38, letterSpacing: -1 }]}>{q}</T>
          </Tap>
        ))}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {CATEGORIES.filter((x) => data.counts.get(x.id)).map((x) => (
          <Tap key={x.id} onPress={() => router.push({ pathname: "/browse", params: { category: x.id } })} style={[s.category, { backgroundColor: shade(CATEGORY_COLOURS[x.id], c.dark ? 0.2 : 0.9, 0.6) }]}>
            <T v="small" color={shade(CATEGORY_COLOURS[x.id], c.dark ? 0.82 : 0.28, 0.75)}>{x.name}</T>
          </Tap>
        ))}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  caption: { flexDirection: "row", alignItems: "baseline", gap: 12, paddingHorizontal: 6, paddingTop: 11 },
  category: { height: 40, borderRadius: 20, paddingHorizontal: 16, justifyContent: "center" },
});
