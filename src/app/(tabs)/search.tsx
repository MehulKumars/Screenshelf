import { FlashList } from "@shopify/flash-list";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Keyboard, ScrollView, StyleSheet, TextInput, type TextInputInstance, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CATEGORIES } from "@/core/categories";
import { type Highlight, highlight } from "@/core/highlight";
import { isEmptyQuery, parseQuery, type Query } from "@/core/query";
import type { SearchOutcome } from "@/db/search";
import { useActions } from "@/state/actions";
import { useIndexState, useLoaded, useServices } from "@/state/hooks";
import { useVoice } from "@/state/use-voice";
import { Chip, Empty, IconButton, T, Tap } from "@/ui/basics";
import { plural } from "@/ui/dates";
import { Icon } from "@/ui/icons";
import { ResultStrip } from "@/ui/result-strip";
import { CATEGORY_COLOURS, GUTTER, type, useTheme } from "@/ui/theme";

interface Found extends SearchOutcome {
  text: string;
  query: Query;
  highlights: Map<number, Highlight>;
}

/** Highlights are worked out for this many results up front, and the rest as they are scrolled to. */
const EAGER = 24;

export default function SearchScreen() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const actions = useActions();
  const { library, searcher } = useServices();
  const { revision, waiting, total } = useIndexState();
  const params = useLocalSearchParams<{ q?: string }>();
  const input = useRef<TextInputInstance>(null);
  const [text, setText] = useState(params.q ?? "");
  const [anyDate, setAnyDate] = useState(false);
  const [found, setFound] = useState<Found>();
  const turn = useRef(0);

  const change = (t: string) => {
    setText(t);
    setAnyDate(false);
  };

  const [seenParam, setSeenParam] = useState(params.q);
  if (params.q !== undefined && params.q !== seenParam) {
    setSeenParam(params.q);
    change(params.q);
  }

  useFocusEffect(
    useCallback(() => {
      const t = setTimeout(() => input.current?.focus(), 60);
      return () => clearTimeout(t);
    }, []),
  );

  useEffect(() => {
    const mine = ++turn.current;
    const query = parseQuery(text);
    if (anyDate) query.date = null;
    if (isEmptyQuery(query)) return;
    // A short wait so fast typing does not queue up a search for every letter.
    const wait = setTimeout(async () => {
      const outcome = await searcher.search(query);
      const lines = await library.linesFor(outcome.results.slice(0, EAGER).map((r) => r.shot.id));
      if (mine !== turn.current) return; // Something newer was typed.
      setFound({ ...outcome, text, query, highlights: new Map([...lines].map(([id, l]) => [id, highlight(l, outcome.groups)])) });
    }, 70);
    return () => clearTimeout(wait);
  }, [text, anyDate, searcher, library, revision]);

  const voice = useVoice({ onText: change, onProblem: actions.say });
  const searching = !isEmptyQuery(parseQuery(text));
  const shown = searching ? found : undefined;

  const open = (id: number) => {
    void library.rememberSearch(text);
    router.push({ pathname: "/shot/[id]", params: { id, q: text } });
  };

  return (
    <View style={{ flex: 1, paddingTop: insets.top + 10 }}>
      <View style={[s.field, { backgroundColor: c.surface, borderColor: voice.listening ? c.primary : c.line }]}>
        <Icon name="search" size={21} color={c.primary} />
        <TextInput
          ref={input}
          value={text}
          onChangeText={change}
          onSubmitEditing={() => void library.rememberSearch(text)}
          placeholder={voice.listening ? "Listening…" : "Describe the screenshot"}
          placeholderTextColor={c.soft}
          accessibilityLabel="Describe the screenshot"
          returnKeyType="search"
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={200}
          style={[type.body, { flex: 1, height: 52, color: c.ink, lineHeight: undefined }, { outlineStyle: "none" } as object]}
        />
        {text ? <IconButton icon="close" label="Clear" size={20} color={c.soft} onPress={() => change("")} /> : null}
        <Tap accessibilityLabel={voice.listening ? "Stop listening" : "Search by voice"} onPress={voice.listening ? voice.stop : voice.start} style={[s.mic, { backgroundColor: voice.listening ? c.primary : c.wash }]}>
          <Icon name="mic" size={20} color={voice.listening ? c.onPrimary : c.primary} />
        </Tap>
      </View>

      {shown ? (
        <Results found={shown} onOpen={open} onAnyDate={() => setAnyDate(true)} pending={waiting} total={total} />
      ) : searching ? null : (
        <Suggestions onPick={change} />
      )}
    </View>
  );
}

type Row = { kind: "note"; key: string; text: string } | { kind: "shot"; key: string; index: number };

function Results({ found, onOpen, onAnyDate, pending, total }: { found: Found; onOpen: (id: number) => void; onAnyDate: () => void; pending: number; total: number }) {
  const { library } = useServices();
  const { results, corrected, query } = found;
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
  if (corrected.length) rows.push({ kind: "note", key: "fix", text: `Nothing says “${corrected.map((x) => x.from).join(", ")}”. Showing ${corrected.map((x) => x.to).join(", ")}` });
  results.forEach((r, i) => {
    if (i === 0 && direct) rows.push({ kind: "note", key: "direct", text: plural(direct, "match", "matches") });
    if (i === direct) rows.push({ kind: "note", key: "related", text: direct ? "Related" : `Nothing says exactly that. ${plural(results.length, "related screenshot")}` });
    rows.push({ kind: "shot", key: String(r.shot.id), index: i });
  });

  return (
    <>
      {query.date || query.hasLink || query.favourite ? (
        <View style={s.filters}>
          {query.date ? <Chip label={query.date.label} selected onRemove={onAnyDate} /> : null}
          {query.hasLink ? <Chip label="Has a link" icon="link" selected /> : null}
          {query.favourite ? <Chip label="Favourites" icon="star" selected /> : null}
        </View>
      ) : null}
      <FlashList
        data={rows}
        extraData={extra}
        keyExtractor={(r) => r.key}
        getItemType={(r) => r.kind}
        keyboardShouldPersistTaps="handled"
        onScrollBeginDrag={Keyboard.dismiss}
        onViewableItemsChanged={({ viewableItems }) => {
          const last = Math.max(0, ...viewableItems.map((v) => v.index ?? 0));
          void loadMore(rows.slice(0, last + 12).flatMap((r) => (r.kind === "shot" ? [results[r.index]!.shot.id] : [])));
        }}
        contentContainerStyle={{ paddingHorizontal: GUTTER, paddingTop: 14, paddingBottom: 30 }}
        ListEmptyComponent={
          <Empty
            title="No match"
            body={query.date ? "Nothing from that time fits. Remove the date to search everything." : pending ? `${plural(pending, "screenshot")} of ${total.toLocaleString()} still to be read, so it may turn up soon.` : "Try fewer words, or something else you remember seeing on it."}
          />
        }
        renderItem={({ item }) => {
          if (item.kind === "note") return <T v="label" soft accessibilityRole="header" style={{ paddingBottom: 10, paddingTop: item.key === "related" && direct ? 12 : 0 }}>{item.text}</T>;
          const { shot } = results[item.index]!;
          return <ResultStrip shot={shot} highlight={found.highlights.get(shot.id) ?? extra?.get(shot.id)} onPress={() => onOpen(shot.id)} />;
        }}
      />
    </>
  );
}

const EXAMPLES = ["boarding pass", "wifi password", "bill last month", "recipe with paneer", "with a link"];

function Suggestions({ onPick }: { onPick: (q: string) => void }) {
  const c = useTheme();
  const router = useRouter();
  const { library } = useServices();
  const { revision } = useIndexState();
  const [cleared, setCleared] = useState(0);
  const { data } = useLoaded(async () => {
    const [recent, tags, counts] = await Promise.all([library.recentSearches(), library.popularTags(14), library.categoryCounts()]);
    return { recent, tags, counts: new Map(counts.map((x) => [x.category, x.count])) };
  }, `${revision}/${cleared}`);
  if (!data) return null;

  return (
    <ScrollView keyboardShouldPersistTaps="handled" onScrollBeginDrag={Keyboard.dismiss} contentContainerStyle={{ padding: GUTTER, paddingTop: 22, gap: 26 }}>
      {data.recent.length ? (
        <View>
          <View style={s.head}>
            <T v="heading" accessibilityRole="header">Recent</T>
            <Tap hitSlop={10} onPress={() => void library.clearSearches().then(() => setCleared((n) => n + 1))}>
              <T v="label" color={c.primary}>Clear</T>
            </Tap>
          </View>
          {data.recent.slice(0, 5).map((q) => (
            <Tap key={q} onPress={() => onPick(q)} style={[s.recent, { borderColor: c.line }]}>
              <T style={{ flex: 1 }} numberOfLines={1}>{q}</T>
              <Icon name="chevron" size={17} color={c.soft} />
            </Tap>
          ))}
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          <T v="heading" accessibilityRole="header">Try asking for</T>
          <View style={s.wrap}>{EXAMPLES.map((q) => <Chip key={q} label={q} onPress={() => onPick(q)} />)}</View>
        </View>
      )}
      <View style={{ gap: 12 }}>
        <T v="heading" accessibilityRole="header">Browse</T>
        <View style={s.wrap}>
          {CATEGORIES.filter((x) => data.counts.get(x.id)).map((x) => (
            <Chip key={x.id} label={x.name} dot={CATEGORY_COLOURS[x.id]} onPress={() => router.push({ pathname: "/browse", params: { category: x.id } })} />
          ))}
        </View>
      </View>
      {data.tags.length ? (
        <View style={{ gap: 12 }}>
          <T v="heading" accessibilityRole="header">Tags</T>
          <View style={s.wrap}>
            {data.tags.map((t) => <Chip key={t.tag} label={t.tag} onPress={() => router.push({ pathname: "/browse", params: { tag: t.tag } })} />)}
          </View>
        </View>
      ) : null}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  field: { marginHorizontal: GUTTER, borderRadius: 16, borderWidth: 1, flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 16, paddingRight: 7 },
  mic: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  filters: { flexDirection: "row", gap: 8, paddingHorizontal: GUTTER, paddingTop: 12 },
  head: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", paddingBottom: 2 },
  recent: { minHeight: 48, flexDirection: "row", alignItems: "center", borderBottomWidth: StyleSheet.hairlineWidth },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
