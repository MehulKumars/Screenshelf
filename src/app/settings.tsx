import { type ReactNode, useState } from "react";
import { Linking, Platform, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { screenshotReader } from "screenshot-reader";
import { FOLDER, photoAccess, pickMorePhotos } from "@/platform/photos";
import { useActions } from "@/state/actions";
import { useIndexState, useLoaded, usePrefs, useServices } from "@/state/hooks";
import type { PrefValues } from "@/state/prefs";
import { authenticate } from "@/state/use-lock";
import { Button, Chip, T, Tap, Toggle as Switch } from "@/ui/basics";
import { count, plural } from "@/ui/dates";
import { Icon } from "@/ui/icons";
import { Sheet } from "@/ui/sheet";
import { useTheme } from "@/ui/theme";
import { TopBar, useTopSpace } from "@/ui/top-bar";

export default function Settings() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const top = useTopSpace();
  const { library, indexer } = useServices();
  const index = useIndexState();
  const [prefs, set] = usePrefs();
  const { say } = useActions();
  const [sheet, setSheet] = useState<"folders" | "again">();
  const { data: access } = useLoaded(photoAccess, String(index.revision));

  const setLock = async (on: boolean) => {
    // Prove it works before relying on it, and prove who is asking before turning it off.
    const r = await authenticate(on ? "Turn on app lock" : "Turn off app lock");
    if (r === "no-screen-lock") say("Set a screen lock on your phone first");
    if (r === "ok") set(on ? { lock: true, hidePreview: true } : { lock: false });
  };
  const readAgain = async () => {
    await library.requeue("all");
    setSheet(undefined);
    await indexer.refresh();
    void indexer.sync();
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 14, paddingTop: top + 8, gap: 30, paddingBottom: insets.bottom + 40 }}>
        <Group title="Screenshots">
          <Line title={index.waiting ? `Read ${count(index.ready)} of ${count(index.total)}` : `All ${count(index.total)} read`} note={index.waiting ? "New ones are read first. This continues in the background when your phone allows it." : "New screenshots are read when you open the app, and in the background."}>
            {index.waiting ? <TextButton label={index.paused ? "Continue" : "Pause"} onPress={() => void indexer.setPaused(!index.paused)} /> : null}
          </Line>
          {index.unreadable ? (
            <Line title={`${plural(index.unreadable, "screenshot")} could not be read`} note="The files may be damaged, or still in iCloud.">
              <TextButton label="Try again" onPress={() => void library.requeue("unreadable").then(() => indexer.sync())} />
            </Line>
          ) : null}
          <Line title="Photo access" note={access === "limited" ? "Only the photos you picked. New screenshots will not appear on their own." : access === "none" ? "Off. Turn it on to see your screenshots." : "All photos"}>
            {access === "limited" ? <TextButton label="Pick more" onPress={() => void pickMorePhotos().then(() => indexer.sync()).catch(() => {})} /> : <TextButton label="Change" onPress={() => void Linking.openSettings()} />}
          </Line>
          <Line title={`Other ${FOLDER}s`} note={`Include pictures from ${FOLDER}s that are not called Screenshots.`} onPress={() => setSheet("folders")} />
          {Platform.OS === "ios" ? (
            <Toggle title="Read screenshots stored in iCloud" note="iOS downloads them from your own iCloud Photos first." value={prefs.allowCloud} onChange={(v) => set({ allowCloud: v })} />
          ) : (
            <Toggle title="Read Hindi and Marathi" note="Reading each screenshot takes about twice as long." value={prefs.hindi} onChange={(v) => { set({ hindi: v }); if (v) setSheet("again"); }} />
          )}
          <Line title="Read everything again" onPress={() => setSheet("again")} />
        </Group>

        <Group title="Privacy">
          <Toggle title="App lock" note="Ask for your fingerprint, face or passcode after 30 seconds away." value={prefs.lock} onChange={(v) => void setLock(v)} />
          <Toggle title="Hide in app switcher" note={Platform.OS === "android" ? "Also blocks taking screenshots of this app." : "Covers the preview when you switch apps."} value={prefs.hidePreview} onChange={(v) => set({ hidePreview: v })} />
          <Toggle title="Cover private screenshots" note="Cards, passwords, codes and IDs stay hidden until you tap Show." value={prefs.blurPrivate} onChange={(v) => set({ blurPrivate: v })} />
        </Group>

        <Group title="Appearance">
          <Choice label="Theme" options={[["system", "Match phone"], ["light", "Light"], ["dark", "Dark"]]} value={prefs.theme} onChange={(theme) => set({ theme })} />
          <Choice label="Columns" options={[[2, "2"], [3, "3"], [4, "4"], [5, "5"]]} value={prefs.columns} onChange={(columns) => set({ columns })} />
        </Group>

        <Group title="What happens to your screenshots">
          <View style={{ padding: 20, gap: 10 }}>
            <T>They are read on this phone. What is read is kept in an encrypted database that only this app can open.</T>
            <T soft>
              {Platform.OS === "android"
                ? "This app does not have permission to use the internet. You can check: long-press its icon, then App info, then Permissions."
                : "This app has no servers, accounts or tracking. The only thing that may use the internet is iOS itself, when it fetches your own iCloud Photos."}
            </T>
          </View>
        </Group>
      </ScrollView>
      <TopBar title="Settings" />

      <Sheet open={sheet === "again"} title="Read everything again?" onClose={() => setSheet(undefined)}>
        <T>This takes a while with a large library. You can keep using the app, and your own titles, tags and notes are kept.</T>
        <Button label="Read again" onPress={() => void readAgain()} />
      </Sheet>
      <Folders open={sheet === "folders"} onClose={() => setSheet(undefined)} />
    </View>
  );
}

function Folders({ open, onClose }: { open: boolean; onClose: () => void }) {
  const c = useTheme();
  const { library, indexer } = useServices();
  const { data, reload } = useLoaded(async () => {
    if (!open) return undefined;
    const [all, chosen] = await Promise.all([screenshotReader.folders(), library.setting("folders")]);
    return { all, chosen: JSON.parse(chosen ?? "[]") as string[] };
  }, String(open));
  const toggle = async (id: string) => {
    const chosen = data?.chosen ?? [];
    const next = chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id];
    await library.setSetting("folders", JSON.stringify(next));
    reload();
    void indexer.sync();
  };
  return (
    <Sheet open={open} title={`Other ${FOLDER}s`} onClose={onClose}>
      <T soft>{`Every picture in ${FOLDER === "album" ? "an album" : "a folder"} you tick is read and added to your library.`}</T>
      {data?.all.length === 0 ? <T>{`No other ${FOLDER}s found.`}</T> : null}
      {data?.all.map((f) => {
        const on = data.chosen.includes(f.id);
        return (
          <Tap key={f.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`${f.name}, ${f.count} pictures`} onPress={() => void toggle(f.id)} style={s.folder}>
            <View style={{ flex: 1 }}>
              <T v="strong" numberOfLines={1}>{f.name}</T>
              <T v="small" soft>{plural(f.count, "picture")}</T>
            </View>
            <View style={[s.box, { borderColor: on ? c.ink : c.soft, backgroundColor: on ? c.ink : "transparent" }]}>{on ? <Icon name="check" size={16} color={c.bg} /> : null}</View>
          </Tap>
        );
      })}
    </Sheet>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  const c = useTheme();
  return (
    <View style={{ gap: 12 }}>
      <T v="small" soft accessibilityRole="header" style={{ paddingHorizontal: 8 }}>{title}</T>
      <View style={{ backgroundColor: c.raised, borderRadius: 26, borderCurve: "continuous", overflow: "hidden" }}>{children}</View>
    </View>
  );
}

function Line({ title, note, onPress, children, }: { title: string; note?: string; onPress?: () => void; children?: ReactNode }) {
  const c = useTheme();
  const body = (
    <>
      <View style={{ flex: 1, gap: 1 }}>
        <T v="strong">{title}</T>
        {note ? <T v="small" soft>{note}</T> : null}
      </View>
      {children}
      {onPress ? <Icon name="chevron" size={18} color={c.soft} /> : null}
    </>
  );
  const style = [s.line];
  return onPress ? <Tap onPress={onPress} style={style}>{body}</Tap> : <View style={style}>{body}</View>;
}

function Toggle({ title, note, value, onChange, }: { title: string; note?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Line title={title} note={note}>
      <Switch label={title} value={value} onChange={onChange} />
    </Line>
  );
}

function Choice<K extends PrefValues[keyof PrefValues] & (string | number)>({ label, options, value, onChange, }: { label: string; options: [K, string][]; value: K; onChange: (v: K) => void }) {
  return (
    <View style={[s.choice]}>
      <T v="strong">{label}</T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{options.map(([k, name]) => <Chip key={k} label={name} selected={k === value} onPress={() => onChange(k)} />)}</View>
    </View>
  );
}

function TextButton({ label, onPress }: { label: string; onPress: () => void }) {
  return <Tap onPress={onPress} hitSlop={12}><T v="strong">{label}</T></Tap>;
}

const s = StyleSheet.create({
  line: { flexDirection: "row", alignItems: "center", gap: 16, minHeight: 60, paddingHorizontal: 20, paddingVertical: 13 },
  choice: { paddingHorizontal: 20, paddingVertical: 14, gap: 12 },
  folder: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 58 },
  box: { width: 27, height: 27, borderRadius: 14, borderWidth: 2, alignItems: "center", justifyContent: "center" },
});
