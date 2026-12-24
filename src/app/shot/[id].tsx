import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Linking, Modal, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CATEGORIES, category } from "@/core/categories";
import { highlight } from "@/core/highlight";
import { parseQuery } from "@/core/query";
import type { Entity, EntityKind } from "@/core/types";
import type { ShotDetail } from "@/db/library";
import { useActions } from "@/state/actions";
import { useIndexState, useLoaded, usePrefs, useServices } from "@/state/hooks";
import { Button, Chip, Empty, IconButton, T, Tap } from "@/ui/basics";
import { dayOf } from "@/ui/dates";
import { Icon, type IconName } from "@/ui/icons";
import { ScreenTop } from "@/ui/screen-top";
import { Sheet } from "@/ui/sheet";
import { ShotImage } from "@/ui/shot-image";
import { CATEGORY_COLOURS, GUTTER, MARK, MARK_WASH, type, useTheme } from "@/ui/theme";
import { Zoomable } from "@/ui/zoomable";

export default function ShotScreen() {
  const { id: raw, q } = useLocalSearchParams<{ id: string; q?: string }>();
  const id = Number(raw);
  const { library } = useServices();
  const { revision } = useIndexState();
  const { data: shot } = useLoaded(() => library.detail(id), `${id}/${revision}`);

  if (shot === undefined) return <ScreenTop />;
  if (shot === null) {
    return (
      <View style={{ flex: 1 }}>
        <ScreenTop />
        <Empty title="This screenshot is gone" body="It was deleted from your phone or moved to the vault." />
      </View>
    );
  }
  return <Detail key={shot.id} shot={shot} q={q} />;
}

function Detail({ shot, q }: { shot: ShotDetail; q?: string }) {
  const c = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const { library, indexer, searcher } = useServices();
  const actions = useActions();
  const [prefs] = usePrefs();
  const [revealed, setRevealed] = useState(false);
  const [full, setFull] = useState(false);
  const [editing, setEditing] = useState<"title" | "category" | "tag">();

  const change = async (job: Promise<unknown>) => {
    await job;
    await indexer.refresh();
  };
  const leave = (job: Promise<boolean>) => void job.then((done) => done && router.back());

  const hidden = !!shot.sensitive && prefs.blurPrivate && !revealed;
  const aspect = shot.width && shot.height ? shot.width / shot.height : 9 / 19;
  const maxWidth = Math.min(window.width - GUTTER * 2, 560);
  const height = Math.min(window.height * 0.54, maxWidth / aspect);
  const width = Math.min(height * aspect, maxWidth);
  const boxes = q && !hidden ? highlight(shot.lines, parseQuery(q).groups).boxes : [];

  return (
    <View style={{ flex: 1 }}>
      <ScreenTop>
        <IconButton icon="star" label={shot.favourite ? "Remove from favourites" : "Add to favourites"} filled={shot.favourite} color={shot.favourite ? MARK : c.ink} onPress={() => void actions.favourite([shot.id], !shot.favourite)} />
      </ScreenTop>
      <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
        <Pressable accessibilityRole="imagebutton" accessibilityLabel={hidden ? "Private screenshot. Tap to show" : `${shot.title}. Tap to enlarge`} onPress={() => (hidden ? setRevealed(true) : setFull(true))} style={{ alignSelf: "center", marginTop: 4 }}>
          <ShotImage shot={shot} reveal={revealed} badge={false} position={width / height > aspect * 1.05 ? "top" : "center"} style={{ width, height, borderRadius: 14 }} />
          {boxes.map((b, i) => (
            <View key={i} pointerEvents="none" style={{ position: "absolute", left: b.x * width - 2, top: b.y * (width / aspect) - 1, width: b.w * width + 4, height: b.h * (width / aspect) + 2, borderRadius: 3, backgroundColor: b.y * (width / aspect) < height ? MARK_WASH : "transparent" }} />
          ))}
          {hidden ? (
            <View style={s.reveal}><View style={s.revealPill}><Icon name="eye" size={18} color="#ffffff" /><T v="strong" color="#ffffff">Show</T></View></View>
          ) : null}
        </Pressable>

        <View style={s.body}>
          <View style={{ gap: 6 }}>
            <Tap accessibilityLabel={`Rename ${shot.title}`} onPress={() => setEditing("title")} style={s.titleRow}>
              <T v="heading" style={{ flex: 1, fontSize: 23, lineHeight: 28 }}>{shot.title || "Screenshot"}</T>
              <View style={{ paddingTop: 4 }}><Icon name="edit" size={18} color={c.soft} /></View>
            </Tap>
            <View style={s.meta}>
              <Tap accessibilityLabel={`Category: ${category(shot.category).name}. Tap to change`} hitSlop={8} onPress={() => setEditing("category")} style={s.category}>
                <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: CATEGORY_COLOURS[shot.category] }} />
                <T v="label">{category(shot.category).name}</T>
              </Tap>
              <T v="label" soft>{dayOf(shot.takenAt)}{shot.app ? ` in ${shot.app}` : ""}</T>
            </View>
          </View>

          {shot.sensitive ? <Private kind={shot.sensitive} onVault={() => leave(actions.moveToVault([shot.id]))} onClear={() => void change(library.clearSensitive(shot.id))} /> : null}

          <View style={s.actions}>
            <Action icon="share" label="Share" onPress={() => void actions.share(shot.assetId)} />
            <Action icon="copy" label="Copy text" disabled={!shot.text} onPress={() => void actions.copy(shot.text, "Text")} />
            <Action icon="folder" label="Collection" onPress={() => void actions.collect([shot.id])} />
            <Action icon="vault" label="Vault" onPress={() => leave(actions.moveToVault([shot.id]))} />
            <Action icon="trash" label="Delete" danger onPress={() => leave(actions.remove([shot.id]))} />
          </View>

          <Found entities={shot.entities} hidden={hidden} />

          <View style={{ gap: 10 }}>
            <T v="heading" accessibilityRole="header">Tags</T>
            <View style={s.wrap}>
              {shot.tags.map((t) => (
                <Chip key={t.tag} label={t.tag} onPress={() => router.push({ pathname: "/browse", params: { tag: t.tag } })} onRemove={() => void change(library.removeTag(shot.id, t.tag))} />
              ))}
              <Chip label="Add tag" icon="plus" onPress={() => setEditing("tag")} />
            </View>
          </View>

          <Note value={shot.note} onSave={(n) => void change(library.setNote(shot.id, n))} />

          {shot.text && !hidden ? (
            <View style={{ gap: 8 }}>
              <T v="heading" accessibilityRole="header">Text in this screenshot</T>
              <T selectable soft>{shot.text}</T>
            </View>
          ) : null}

          <Similar shot={shot} search={(tags) => searcher.similar(shot.id, tags)} onOpen={(id) => router.push({ pathname: "/shot/[id]", params: { id } })} />
        </View>
      </ScrollView>

      <Modal visible={full} animationType="fade" onRequestClose={() => setFull(false)} statusBarTranslucent navigationBarTranslucent>
        <Zoomable uri={shot.uri} aspect={aspect} label={shot.title} onClose={() => setFull(false)} />
      </Modal>

      <TextSheet open={editing === "title"} title="Rename" label="Title" initial={shot.title} action="Save title" onClose={() => setEditing(undefined)} onSave={(t) => void change(library.setTitle(shot.id, t))} />
      <TextSheet open={editing === "tag"} title="Add a tag" label="Tag" initial="" action="Add tag" onClose={() => setEditing(undefined)} onSave={(t) => void change(library.addTag([shot.id], t))} />
      <Sheet open={editing === "category"} title="Move to a category" onClose={() => setEditing(undefined)}>
        <View style={s.wrap}>
          {CATEGORIES.map((x) => (
            <Chip key={x.id} label={x.name} dot={CATEGORY_COLOURS[x.id]} selected={x.id === shot.category} onPress={() => { setEditing(undefined); void change(library.setCategory(shot.id, x.id)); }} />
          ))}
        </View>
      </Sheet>
    </View>
  );
}

function Action({ icon, label, onPress, danger, disabled }: { icon: IconName; label: string; onPress: () => void; danger?: boolean; disabled?: boolean }) {
  const c = useTheme();
  const colour = danger ? c.danger : c.primary;
  return (
    <Tap onPress={onPress} disabled={disabled} accessibilityLabel={label} style={s.action}>
      <View style={[s.actionIcon, { backgroundColor: c.surface }]}><Icon name={icon} size={22} color={colour} /></View>
      <T v="small" maxFontSizeMultiplier={1.2} numberOfLines={1}>{label}</T>
    </Tap>
  );
}

const WHY = {
  card: "This looks like it shows a payment card.", password: "This looks like it shows a password.", code: "This looks like a one-time code.",
  recovery: "This looks like a recovery phrase. Anyone who sees it could take over the account.", id: "This looks like it shows an ID number.",
};

function Private({ kind, onVault, onClear }: { kind: keyof typeof WHY; onVault: () => void; onClear: () => void }) {
  const c = useTheme();
  return (
    <View style={[s.private, { backgroundColor: c.wash }]}>
      <T>{WHY[kind]} {kind === "code" ? "It has probably stopped working, so you can delete it." : "It is safer in the vault than in your gallery."}</T>
      <View style={{ flexDirection: "row", gap: 22 }}>
        {kind !== "code" ? <Tap hitSlop={10} onPress={onVault}><T v="strong" color={c.primary}>Move to vault</T></Tap> : null}
        <Tap hitSlop={10} onPress={onClear}><T v="strong" color={c.primary}>It’s not private</T></Tap>
      </View>
    </View>
  );
}

const FOUND: Record<Exclude<EntityKind, "amount">, { icon: IconName; what: string; open?: (v: string) => string }> = {
  link: { icon: "link", what: "Link", open: (v) => (/^https?:\/\//i.test(v) ? v : `https://${v}`) },
  phone: { icon: "phone", what: "Number", open: (v) => `tel:${v.replace(/[^\d+]/g, "")}` },
  email: { icon: "mail", what: "Address", open: (v) => `mailto:${v}` },
  code: { icon: "key", what: "Code" },
  upi: { icon: "copy", what: "UPI ID" },
};

/** Links, numbers and codes spotted on the screenshot. Tap uses them, hold copies them. */
function Found({ entities, hidden }: { entities: Entity[]; hidden: boolean }) {
  const actions = useActions();
  const useful = entities.filter((e): e is Entity & { kind: keyof typeof FOUND } => e.kind !== "amount");
  if (!useful.length || hidden) return null;
  return (
    <View style={{ gap: 10 }}>
      <T v="heading" accessibilityRole="header">Found on it</T>
      {useful.slice(0, 6).map((e) => {
        const f = FOUND[e.kind];
        const copy = () => void actions.copy(e.value, f.what);
        return <FoundRow key={e.kind + e.value} icon={f.icon} value={e.value} onCopy={copy} onOpen={f.open ? () => Linking.openURL(f.open!(e.value)).catch(copy) : copy} />;
      })}
    </View>
  );
}

function FoundRow({ icon, value, onOpen, onCopy }: { icon: IconName; value: string; onOpen: () => void; onCopy: () => void }) {
  const c = useTheme();
  return (
    <View style={[s.found, { backgroundColor: c.surface }]}>
      <Tap onPress={onOpen} style={s.foundMain}>
        <Icon name={icon} size={20} color={c.primary} />
        <T v="strong" numberOfLines={1} style={{ flex: 1 }}>{value}</T>
      </Tap>
      <IconButton icon="copy" label={`Copy ${value}`} size={20} color={c.soft} onPress={onCopy} />
    </View>
  );
}

function Note({ value, onSave }: { value: string; onSave: (note: string) => void }) {
  const c = useTheme();
  const [text, setText] = useState(value);
  return (
    <View style={{ gap: 10 }}>
      <T v="heading" accessibilityRole="header">Note</T>
      <TextInput
        value={text} onChangeText={setText} onBlur={() => text.trim() !== value && onSave(text)} multiline placeholder="Add anything you want to find it by" placeholderTextColor={c.soft} accessibilityLabel="Note" maxLength={2000}
        style={[type.body, s.note, { color: c.ink, backgroundColor: c.surface, borderColor: c.line }]}
      />
    </View>
  );
}

function Similar({ shot, search, onOpen }: { shot: ShotDetail; search: (tags: string[]) => Promise<{ id: number; uri: string; title: string; sensitive: ShotDetail["sensitive"] }[]>; onOpen: (id: number) => void }) {
  const tags = shot.tags.map((t) => t.tag);
  const { data } = useLoaded(() => search(tags), `${shot.id}/${tags.join()}`);
  if (!data?.length) return null;
  return (
    <View style={{ gap: 10 }}>
      <T v="heading" accessibilityRole="header">More like this</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -GUTTER }} contentContainerStyle={{ gap: 8, paddingHorizontal: GUTTER }}>
        {data.map((x) => (
          <Tap key={x.id} accessibilityLabel={x.title} onPress={() => onOpen(x.id)}>
            <ShotImage shot={x} style={{ width: 86, height: 152, borderRadius: 9 }} />
          </Tap>
        ))}
      </ScrollView>
    </View>
  );
}

function TextSheet({ open, title, label, initial, action, onClose, onSave }: { open: boolean; title: string; label: string; initial: string; action: string; onClose: () => void; onSave: (t: string) => void }) {
  return (
    <Sheet open={open} title={title} onClose={onClose}>
      <TextForm label={label} initial={initial} action={action} onSave={(t) => { onSave(t); onClose(); }} />
    </Sheet>
  );
}

function TextForm({ label, initial, action, onSave }: { label: string; initial: string; action: string; onSave: (t: string) => void }) {
  const c = useTheme();
  const [text, setText] = useState(initial);
  const save = () => text.trim() && onSave(text);
  return (
    <>
      <TextInput value={text} onChangeText={setText} onSubmitEditing={save} autoFocus maxLength={120} accessibilityLabel={label} returnKeyType="done" style={[type.body, s.input, { color: c.ink, backgroundColor: c.surface, borderColor: c.line }]} />
      <Button label={action} disabled={!text.trim()} onPress={save} />
    </>
  );
}

const s = StyleSheet.create({
  body: { padding: GUTTER, paddingTop: 20, gap: 28, width: "100%", maxWidth: 640, alignSelf: "center" },
  titleRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  meta: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 14 },
  category: { flexDirection: "row", alignItems: "center", gap: 8 },
  actions: { flexDirection: "row", justifyContent: "space-between" },
  action: { alignItems: "center", gap: 6, flex: 1 },
  actionIcon: { width: 54, height: 54, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  private: { borderRadius: 14, padding: 16, gap: 12 },
  found: { flexDirection: "row", alignItems: "center", borderRadius: 13, paddingRight: 4 },
  foundMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12, minHeight: 50, paddingLeft: 15 },
  note: { borderWidth: 1, borderRadius: 14, padding: 14, minHeight: 84, textAlignVertical: "top" },
  input: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, height: 50, lineHeight: undefined },
  reveal: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  revealPill: { flexDirection: "row", alignItems: "center", gap: 9, backgroundColor: "#14242acc", borderRadius: 13, paddingHorizontal: 18, paddingVertical: 11 },
});
