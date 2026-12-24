import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Linking, StyleSheet, TextInput, View } from "react-native";
import { CATEGORIES, category } from "@/core/categories";
import type { Entity, EntityKind } from "@/core/types";
import type { ShotDetail } from "@/db/library";
import { useActions } from "@/state/actions";
import { useServices } from "@/state/hooks";
import { Button, Chip, IconButton, T, Tap } from "./basics";
import { dayOf } from "./dates";
import { Icon, type IconName } from "./icons";
import { Sheet } from "./sheet";
import { CATEGORY_COLOURS, type, useTheme } from "./theme";

/**
 * Copies, and remembers what was copied for a moment so its own button can say so. The usual message at the bottom of the
 * screen is behind this sheet, where nobody would see it.
 */
function useCopy() {
  const actions = useActions();
  const [copied, setCopied] = useState<string>();
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(undefined), 1600);
    return () => clearTimeout(t);
  }, [copied]);
  const copy = (text: string, what: string) => void actions.copy(text, what).then((ok) => ok && setCopied(text));
  return { copied, copy };
}

/** Everything known about one screenshot, and the means to correct it. */
export function Details({ shot, open, onClose, onLeave }: { shot?: ShotDetail; open: boolean; onClose: () => void; onLeave: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} tall>
      {shot ? <Content key={shot.id} shot={shot} onLeave={onLeave} /> : null}
    </Sheet>
  );
}

function Content({ shot, onLeave }: { shot: ShotDetail; onLeave: () => void }) {
  const c = useTheme();
  const router = useRouter();
  const { library, indexer } = useServices();
  const { copied, copy } = useCopy();
  const [adding, setAdding] = useState(false);
  const [filing, setFiling] = useState(false);
  const change = async (job: Promise<unknown>) => {
    await job;
    await indexer.refresh();
  };

  return (
    <View style={{ gap: 30 }}>
      <View style={{ gap: 8 }}>
        <Line value={shot.title} label="Title" onSave={(t) => void change(library.setTitle(shot.id, t))} style={type.title} />
        <View style={s.meta}>
          <Chip label={category(shot.category).name} dot={CATEGORY_COLOURS[shot.category]} onPress={() => setFiling(!filing)} />
          <T v="small" soft>{dayOf(shot.takenAt)}{shot.app ? `, ${shot.app}` : ""}</T>
        </View>
        {filing ? (
          <View style={[s.wrap, { paddingTop: 8 }]}>
            {CATEGORIES.filter((x) => x.id !== shot.category).map((x) => (
              <Chip key={x.id} label={x.name} dot={CATEGORY_COLOURS[x.id]} onPress={() => { setFiling(false); void change(library.setCategory(shot.id, x.id)); }} />
            ))}
          </View>
        ) : null}
      </View>

      {shot.sensitive ? <Private kind={shot.sensitive} onClear={() => void change(library.clearSensitive(shot.id))} /> : null}
      <Found entities={shot.entities} />

      <View style={{ gap: 12 }}>
        <T v="heading" accessibilityRole="header">Tags</T>
        <View style={s.wrap}>
          {shot.tags.map((t) => (
            <Chip key={t.tag} label={t.tag} onPress={() => { onLeave(); router.push({ pathname: "/browse", params: { tag: t.tag } }); }} onRemove={() => void change(library.removeTag(shot.id, t.tag))} />
          ))}
          {adding ? null : <Chip label="Add tag" icon="plus" onPress={() => setAdding(true)} />}
        </View>
        {adding ? <Field label="Tag" action="Add" onSave={(t) => { setAdding(false); void change(library.addTag([shot.id], t)); }} /> : null}
      </View>

      <View style={{ gap: 12 }}>
        <T v="heading" accessibilityRole="header">Note</T>
        <Line value={shot.note} label="Note" placeholder="Anything you want to find it by" multiline onSave={(n) => void change(library.setNote(shot.id, n))} style={type.body} boxed />
      </View>

      {shot.text ? (
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <T v="heading" accessibilityRole="header" style={{ flex: 1 }}>Text on it</T>
            <Tap hitSlop={12} accessibilityLiveRegion="polite" onPress={() => copy(shot.text, "Text")}><T v="strong">{copied ? "Copied" : "Copy"}</T></Tap>
          </View>
          <T selectable soft style={{ color: c.soft }}>{shot.text}</T>
        </View>
      ) : null}
    </View>
  );
}

const WHY = {
  card: "This looks like it shows a payment card.", password: "This looks like it shows a password.", code: "This looks like a one-time code. It has probably stopped working.",
  recovery: "This looks like a recovery phrase. Anyone who sees it could take over the account.", id: "This looks like it shows an ID number.",
};

function Private({ kind, onClear }: { kind: keyof typeof WHY; onClear: () => void }) {
  const c = useTheme();
  return (
    <View style={[s.private, { backgroundColor: c.raised2 }]}>
      <T>{WHY[kind]}{kind === "code" ? "" : " It is safer in the vault than in your gallery."}</T>
      <Tap hitSlop={10} onPress={onClear} style={{ alignSelf: "flex-start" }}><T v="strong">It’s not private</T></Tap>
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

/** Links, numbers and codes spotted on the screenshot, ready to use. */
function Found({ entities }: { entities: Entity[] }) {
  const c = useTheme();
  const { copied, copy } = useCopy();
  const useful = entities.filter((e): e is Entity & { kind: keyof typeof FOUND } => e.kind !== "amount").slice(0, 6);
  if (!useful.length) return null;
  return (
    <View style={[s.found, { backgroundColor: c.raised2 }]}>
      {useful.map((e) => {
        const f = FOUND[e.kind];
        const take = () => copy(e.value, f.what);
        const done = copied === e.value;
        return (
          <View key={e.kind + e.value} style={s.foundRow}>
            <Tap depth={0.02} onPress={f.open ? () => Linking.openURL(f.open!(e.value)).catch(take) : take} style={s.foundMain}>
              <Icon name={f.icon} size={20} color={c.ink} />
              <T v="strong" numberOfLines={1} style={{ flex: 1 }}>{e.value}</T>
              {done && !f.open ? <T v="small" soft>Copied</T> : null}
            </Tap>
            {f.open ? <IconButton icon={done ? "check" : "copy"} label={done ? "Copied" : `Copy ${e.value}`} size={19} color={done ? c.ink : c.soft} onPress={take} /> : null}
          </View>
        );
      })}
    </View>
  );
}

/** Text that turns into a field when touched, and saves itself when left. */
function Line({ value, label, onSave, style, placeholder, multiline, boxed }: { value: string; label: string; onSave: (t: string) => void; style: object; placeholder?: string; multiline?: boolean; boxed?: boolean }) {
  const c = useTheme();
  const [text, setText] = useState(value);
  return (
    <TextInput
      value={text} onChangeText={setText} accessibilityLabel={label} placeholder={placeholder} placeholderTextColor={c.soft} multiline={multiline} maxLength={multiline ? 2000 : 120}
      onBlur={() => (text.trim() !== value && (text.trim() || multiline) ? onSave(text) : setText(value))}
      style={[style, { color: c.ink, padding: 0, outlineStyle: "none" } as object, boxed && { backgroundColor: c.raised2, borderRadius: 18, padding: 16, minHeight: 84, textAlignVertical: "top" }]}
    />
  );
}

export function Field({ label, action, onSave, placeholder }: { label: string; action: string; onSave: (t: string) => void; placeholder?: string }) {
  const c = useTheme();
  const [text, setText] = useState("");
  const save = () => text.trim() && onSave(text);
  return (
    <View style={{ flexDirection: "row", gap: 10 }}>
      <TextInput value={text} onChangeText={setText} onSubmitEditing={save} autoFocus maxLength={60} placeholder={placeholder} placeholderTextColor={c.soft} accessibilityLabel={label} returnKeyType="done"
        style={[type.body, s.field, { color: c.ink, backgroundColor: c.raised2, lineHeight: undefined, outlineStyle: "none" } as object]} />
      <Button label={action} disabled={!text.trim()} onPress={save} />
    </View>
  );
}

const s = StyleSheet.create({
  meta: { flexDirection: "row", alignItems: "center", gap: 12 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  private: { borderRadius: 20, padding: 18, gap: 12 },
  found: { borderRadius: 20, paddingVertical: 4 },
  foundRow: { flexDirection: "row", alignItems: "center", paddingRight: 6 },
  foundMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: 13, minHeight: 52, paddingLeft: 18 },
  field: { flex: 1, height: 54, borderRadius: 27, paddingHorizontal: 20 },
});
