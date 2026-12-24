import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Shot } from "@/db/library";
import { useActions } from "@/state/actions";
import { useIndexState, useLoaded, useServices } from "@/state/hooks";
import { Button, Empty, T, Tap } from "@/ui/basics";
import { dayOf, plural } from "@/ui/dates";
import { Icon } from "@/ui/icons";
import { ScreenTop } from "@/ui/screen-top";
import { ShotImage } from "@/ui/shot-image";
import { GUTTER, useTheme } from "@/ui/theme";

type Picks = ReadonlySet<number>;

/** Suggestions only: everything can be unticked, and the phone asks once more before anything is deleted. */
export default function Tidy() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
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
    <View style={{ flex: 1 }}>
      <ScreenTop title="Tidy up" />
      {nothing ? <Empty title="Nothing to tidy" body="No duplicates, expired codes or old tickets. Favourites, notes and anything in a collection are never suggested." /> : null}
      <ScrollView contentContainerStyle={{ padding: GUTTER, paddingTop: 8, gap: 34, paddingBottom: insets.bottom + 110 }}>
        {data?.duplicates.length ? (
          <Section title="Duplicates" note="The copy worth keeping comes first and is left unticked.">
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
      {data && !nothing ? (
        <View style={[s.foot, { backgroundColor: c.bg, borderColor: c.line, paddingBottom: insets.bottom + 12 }]}>
          <Button kind="danger" icon="trash" label={picks.size ? `Delete ${plural(picks.size, "screenshot")}` : "Nothing ticked"} disabled={!picks.size} onPress={() => void remove([...picks])} />
        </View>
      ) : null}
    </View>
  );
}

function Section({ title, note, children }: { title: string; note: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 12 }}>
      <View>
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
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -GUTTER }} contentContainerStyle={{ gap: 10, paddingHorizontal: GUTTER }}>
      {shots.map((x, i) => {
        const on = picks.has(x.id);
        return (
          <Tap key={x.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`${x.title}, ${dayOf(x.takenAt)}`} onPress={() => onToggle(x.id)} style={{ gap: 6 }}>
            <ShotImage shot={x} badge={false} style={s.image} />
            <View style={[s.tick, { borderColor: "#ffffff", backgroundColor: on ? c.danger : "#14242a66" }]}>{on ? <Icon name="check" size={15} color={c.dark ? "#33100b" : "#ffffff"} /> : null}</View>
            <T v="small" soft>{caption(x, i)}</T>
          </Tap>
        );
      })}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  image: { width: 104, height: 184, borderRadius: 10 },
  tick: { position: "absolute", right: 7, top: 7, width: 26, height: 26, borderRadius: 13, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  foot: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: GUTTER, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
});
