import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { category } from "@/core/categories";
import { parseQuery } from "@/core/query";
import type { CategoryId } from "@/core/types";
import type { ListFilter } from "@/db/library";
import { useActions } from "@/state/actions";
import { useIndexState, useLoaded, useServices, useShots } from "@/state/hooks";
import { Button, Empty, IconButton, T } from "@/ui/basics";
import { SelectionDock } from "@/ui/dock";
import { useSelection } from "@/ui/selection";
import { Sheet } from "@/ui/sheet";
import { useTheme } from "@/ui/theme";
import { BackButton } from "@/ui/top-bar";
import { Wall } from "@/ui/wall";

/** One category, tag or collection. */
export default function Browse() {
  const c = useTheme();
  const p = useLocalSearchParams<{ category?: CategoryId; tag?: string; collection?: string; favourites?: string }>();
  const collectionId = p.collection ? Number(p.collection) : undefined;
  const router = useRouter();
  const { library, searcher, indexer } = useServices();
  const { revision } = useIndexState();
  const actions = useActions();
  const selection = useSelection();
  const [deleting, setDeleting] = useState(false);

  const { data: collection } = useLoaded(async () => (collectionId === undefined ? null : ((await library.collections()).find((x) => x.id === collectionId) ?? null)), `${collectionId}/${revision}`);
  const filter: ListFilter = { category: p.category, tag: p.tag, collectionId, favourite: p.favourites === "1" || undefined };
  const { shots: listed } = useShots(filter);
  const saved = collection?.query ?? null;
  const { data: matched } = useLoaded(async () => {
    if (!saved) return null;
    const { results } = await searcher.search(parseQuery(saved), 500);
    return results.map((r) => r.shot).sort((a, b) => b.takenAt - a.takenAt);
  }, `${saved}/${revision}`);

  const waiting = collectionId !== undefined && collection === undefined;
  const shots = waiting ? undefined : saved ? (matched ?? undefined) : listed;
  const title = p.category ? category(p.category).name : p.tag ? p.tag : p.favourites ? "Favourites" : (collection?.name ?? "");

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Wall
        shots={shots}
        selection={selection}
        title={title}
        note=" "
        lead={<View style={{ marginRight: 14, marginTop: -1 }}><BackButton /></View>}
        trail={collectionId ? <IconButton icon="trash" label="Delete collection" size={21} onPress={() => setDeleting(true)} style={{ borderRadius: 23, backgroundColor: c.raised2, marginTop: -1 }} /> : null}
        empty={<Empty title="Nothing here yet" body={saved ? `Screenshots that match “${saved}” will appear here.` : collectionId ? "Hold any screenshot, then choose the folder to add it." : "New screenshots like this will appear here."} />}
      />
      <SelectionDock selection={selection} actions={actions} />
      <Sheet open={deleting} title={`Delete ${title}?`} onClose={() => setDeleting(false)}>
        <T soft>Only the collection goes. The screenshots stay where they are.</T>
        <Button
          kind="danger"
          label="Delete collection"
          onPress={() => {
            if (collectionId === undefined) return;
            void library.deleteCollection(collectionId).then(async () => {
              setDeleting(false);
              router.back();
              await indexer.refresh();
            });
          }}
        />
      </Sheet>
    </View>
  );
}
