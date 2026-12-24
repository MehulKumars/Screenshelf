import type { ReactNode } from "react";
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Shot } from "@/db/library";
import { useActions } from "@/state/actions";
import { useIndexState, useLoaded, useServices } from "@/state/hooks";
import { Button, Empty, T, Tap } from "@/ui/basics";
import { dayOf, plural } from "@/ui/dates";
import { Icon } from "@/ui/icons";
import { ShotImage } from "@/ui/shot-image";
import { GUTTER, useTheme } from "@/ui/theme";
import { TopBar, useTopSpace } from "@/ui/top-bar";

type Picks = ReadonlySet<number>;

/** Suggestions only: everything can be unticked, and the phone asks once more before anything is deleted. */
export default function Tidy() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const top = useTopSpace();
  const { library } = useServices();
  const { remove } = useActions();
  const { revision } = useIndexState();
  const { data } = useLoaded(async () => {
    const [duplicates, codes, tickets] = await Promise.all([library.duplicates(), library.oldCodes(), library.oldTickets()]);
    return { duplicates, codes, tickets, key: revision };
  }, String(revision));

  // Extra copies and dead codes start ticked. Old tickets do not: people keep those for memories and expenses.
  const [edited, setEdited] = useState<{ key: number; picks: Picks }>();
  const suggested = data ? new Set([...data.duplicates.flatMap((g) => g.slice(1).map((x) => x.id)), ...data.codes.map((x) => x.id)]) : new Set<number>();
  const picks: Picks = data && edited?.key === data.key ? edited.picks : suggested;
  const key = data?.key;
  const toggle = (id: number) => {
    if (key === undefined) return;
    const next = new Set(picks);
    if (!next.delete(id)) next.add(id);
    setEdited({ key, picks: next });
  };

  const nothing = data && !data.duplicates.length && !data.codes.length && !data.tickets.length;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: GUTTER, paddingTop: top + 12, gap: 40, paddingBottom: insets.bottom + 120 }}>
        {nothing ? <Empty title="All clear" body="No duplicates, expired codes or old tickets. Favourites, notes and anything in a collection are never suggested." /> : null}
        {data?.duplicates.length ? (
          <Section title="Duplicates" note="The one worth keeping comes first.">
            {data.duplicates.map((g) => <Row key={g[0]!.id} shots={g} picks={picks} onToggle={toggle} caption={(x, i) => (i ? dayOf(x.takenAt) : "Keep")} />)}
          </Section>
        ) : null}
        {data?.codes.length ? (
          <Section title="Expired codes" note="One-time codes more than a day old.">
            <Row shots={data.codes} picks={picks} onToggle={toggle} caption={(x) => dayOf(x.takenAt)} />
          </Section>
        ) : null}
        {data?.tickets.length ? (
          <Section title="Old trips and events" note="More than two months old. Tick any you are done with.">
            <Row shots={data.tickets} picks={picks} onToggle={toggle} caption={(x) => dayOf(x.takenAt)} />
          </Section>
        ) : null}
      </ScrollView>
      <TopBar title="Tidy up" />
      {data && !nothing ? (
        <View style={{ position: "absolute", left: 14, right: 14, bottom: insets.bottom + 12 }}>
          <Button kind="danger" label={picks.size ? `Delete ${plural(picks.size, "screenshot")}` : "Nothing ticked"} disabled={!picks.size} onPress={() => void remove([...picks])} />
        </View>
      ) : null}
    </View>
  );
}

function Section({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <View style={{ gap: 16 }}>
      <View style={{ gap: 2 }}>
        <T v="heading" accessibilityRole="header">{title}</T>
        <T v="small" soft>{note}</T>
      </View>
      {children}
    </View>
  );
}

function Row({ shots, picks, onToggle, caption }: { shots: Shot[]; picks: Picks; onToggle: (id: number) => void; caption: (shot: Shot, i: number) => string }) {
  const c = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -GUTTER }} contentContainerStyle={{ gap: 8, paddingHorizontal: GUTTER }}>
      {shots.map((x, i) => {
        const on = picks.has(x.id);
        return (
          <Tap key={x.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`${x.title}, ${dayOf(x.takenAt)}`} onPress={() => onToggle(x.id)} style={{ gap: 8 }}>
            <ShotImage shot={x} style={[s.image, { opacity: on ? 0.42 : 1 }]} />
            <View style={[s.tick, { borderColor: on ? c.danger : "#ffffffcc", backgroundColor: on ? c.danger : "#00000055" }]}>{on ? <Icon name="check" size={15} color={c.dark ? "#2b0703" : "#ffffff"} /> : null}</View>
            <T v="small" soft style={{ textAlign: "center" }}>{caption(x, i)}</T>
          </Tap>
        );
      })}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  image: { width: 124, height: 214, borderRadius: 18, borderCurve: "continuous" },
  tick: { position: "absolute", right: 9, top: 9, width: 27, height: 27, borderRadius: 14, borderWidth: 2, alignItems: "center", justifyContent: "center" },
});
