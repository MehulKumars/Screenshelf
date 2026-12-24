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
import { ScreenTop } from "@/ui/screen-top";
import { SelectionBar, useSelection } from "@/ui/selection";
import { Sheet } from "@/ui/sheet";
import { ShotGrid } from "@/ui/shot-grid";

/** One category, tag or collection. */
export default function Browse() {
  const p = useLocalSearchParams<{ category?: CategoryId; tag?: string; collection?: string; favourites?: string }>();
  const collectionId = p.collection ? Number(p.collection) : undefined;
  const router = useRouter();
  const { library, searcher, indexer } = useServices();
  const { revision } = useIndexState();
  const actions = useActions();
  const selection = useSelection();
  const [deleting, setDeleting] = useState(false);

  const { data: collection } = useLoaded(async () => (await library.collections()).find((x) => x.id === collectionId) ?? null, `${collectionId}/${revision}`);
  const filter: ListFilter = { category: p.category, tag: p.tag, collectionId, favourite: p.favourites === "1" || undefined };
  const listed = useShots(filter);
  const saved = collection?.query ?? null;
  const { data: matched } = useLoaded(async () => {
    if (!saved) return null;
    const { results } = await searcher.search(parseQuery(saved), 500);
    return results.map((r) => r.shot).sort((a, b) => b.takenAt - a.takenAt);
  }, `${saved}/${revision}`);

  const waiting = collectionId !== undefined && collection === undefined;
  const shots = waiting ? undefined : saved ? matched : listed.shots;
  const title = p.category ? category(p.category).name : p.tag ? p.tag : p.favourites ? "Favourites" : (collection?.name ?? "");

  return (
    <View style={{ flex: 1 }}>
      <ScreenTop title={title}>
        {collectionId ? <IconButton icon="trash" label="Delete collection" onPress={() => setDeleting(true)} /> : null}
      </ScreenTop>
      <ShotGrid
        shots={shots ?? []}
        onEnd={saved ? undefined : listed.more}
        selection={selection}
        empty={shots ? <Empty title="Nothing here yet" body={saved ? `Screenshots that match “${saved}” will appear here.` : collectionId ? "Open any screenshot and choose Collection to add it here." : "New screenshots like this will appear here."} /> : undefined}
      />
      <SelectionBar selection={selection} actions={actions} />
      <Sheet open={deleting} title={`Delete “${title}”?`} onClose={() => setDeleting(false)}>
        <T>Only the collection is deleted. The screenshots stay where they are.</T>
        <Button
          kind="danger"
          label="Delete collection"
          onPress={() =>
            void library.deleteCollection(collectionId!).then(async () => {
              await indexer.refresh();
              setDeleting(false);
              router.back();
            })
          }
        />
      </Sheet>
    </View>
  );
}
