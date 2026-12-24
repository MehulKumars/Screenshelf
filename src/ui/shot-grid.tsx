import { FlashList } from "@shopify/flash-list";
import { useRouter } from "expo-router";
import type { ReactElement } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Shot } from "@/db/library";
import { usePrefs } from "@/state/hooks";
import { T, Tap } from "./basics";
import { dayOf, periodOf } from "./dates";
import { Icon } from "./icons";
import type { Selection } from "./selection";
import { ShotImage } from "./shot-image";
import { GUTTER, MARK, useTheme } from "./theme";

type Row = { kind: "period"; label: string; ids: number[] } | { kind: "shot"; shot: Shot };

function toRows(shots: Shot[]): Row[] {
  const rows: Row[] = [];
  let period: Extract<Row, { kind: "period" }> | undefined;
  for (const shot of shots) {
    const label = periodOf(shot.takenAt);
    if (period?.label !== label) rows.push((period = { kind: "period", label, ids: [] }));
    period.ids.push(shot.id);
    rows.push({ kind: "shot", shot });
  }
  return rows;
}

/** Screenshots by date. Tap opens one; holding starts selecting. */
export function ShotGrid({ shots, onEnd, header, empty, selection, bottom = 0 }: {
  shots: Shot[]; onEnd?: () => void; header?: ReactElement; empty?: ReactElement; selection: Selection; bottom?: number;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [{ columns }] = usePrefs();
  const rows = toRows(shots);

  return (
    <FlashList
      key={columns}
      data={rows}
      extraData={selection.ids}
      numColumns={columns}
      keyExtractor={(r) => (r.kind === "shot" ? String(r.shot.id) : r.label)}
      getItemType={(r) => r.kind}
      overrideItemLayout={(layout, r) => {
        layout.span = r.kind === "period" ? columns : 1;
      }}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      onEndReached={onEnd}
      onEndReachedThreshold={1.5}
      contentContainerStyle={{ paddingHorizontal: GUTTER - 4, paddingBottom: insets.bottom + bottom + 24 }}
      showsVerticalScrollIndicator={false}
      renderItem={({ item }) =>
        item.kind === "period" ? (
          <Period label={item.label} onSelectAll={selection.active ? () => selection.addAll(item.ids) : undefined} />
        ) : (
          <Tile
            shot={item.shot}
            picked={selection.ids.has(item.shot.id)}
            selecting={selection.active}
            onPress={() => (selection.active ? selection.toggle(item.shot.id) : router.push({ pathname: "/shot/[id]", params: { id: item.shot.id } }))}
            onLongPress={() => selection.toggle(item.shot.id)}
          />
        )
      }
    />
  );
}

function Period({ label, onSelectAll }: { label: string; onSelectAll?: () => void }) {
  const c = useTheme();
  return (
    <View style={s.period}>
      <T v="heading" accessibilityRole="header">{label}</T>
      {onSelectAll ? (
        <Tap onPress={onSelectAll} hitSlop={10}>
          <T v="label" color={c.primary}>Select all</T>
        </Tap>
      ) : null}
    </View>
  );
}

function Tile({ shot, picked, selecting, onPress, onLongPress }: { shot: Shot; picked: boolean; selecting: boolean; onPress: () => void; onLongPress: () => void }) {
  const c = useTheme();
  const private_ = shot.sensitive ? ", private" : "";
  return (
    <Tap
      accessibilityLabel={`${shot.title || "Screenshot"}, ${dayOf(shot.takenAt)}${private_}`}
      accessibilityRole="imagebutton"
      accessibilityState={selecting ? { selected: picked } : undefined}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={260}
      style={s.cell}
    >
      <ShotImage shot={shot} style={[s.image, picked && { transform: [{ scale: 0.9 }] }]} />
      {shot.favourite && !selecting ? <View style={s.star}><Icon name="star" size={16} color={MARK} filled /></View> : null}
      {selecting ? (
        <View style={[s.tick, { borderColor: "#ffffff", backgroundColor: picked ? c.primary : "#14242a66" }]}>
          {picked ? <Icon name="check" size={15} color={c.onPrimary} /> : null}
        </View>
      ) : null}
    </Tap>
  );
}

const s = StyleSheet.create({
  period: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", paddingHorizontal: 4, paddingTop: 22, paddingBottom: 8 },
  cell: { padding: 4 },
  image: { width: "100%", aspectRatio: 9 / 16, borderRadius: 9 },
  star: { position: "absolute", right: 11, top: 11 },
  tick: { position: "absolute", right: 10, top: 10, width: 26, height: 26, borderRadius: 13, borderWidth: 2, alignItems: "center", justifyContent: "center" },
});
