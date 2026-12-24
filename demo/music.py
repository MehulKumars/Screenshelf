"""Writes the music for the demo, played on sampled instruments, and lays it under the finished scenes.

There is one sound effect in the film: the sound of finding something, two soft notes in tune with the chord underneath. It
plays when a search lands and at no other time. Typing, taps and swipes are silent, because a sound that repeats every
half second is what makes people reach for the mute button.

Usage: python3 demo/music.py <folder> <scene> [scene...]      needs numpy, scipy, pedalboard and tinysoundfont
SOUNDFONT names a General MIDI .sf2 file. The demo used GeneralUser GS, which may be used freely for music."""
import json, os, pathlib, subprocess, sys
import numpy as np
from pedalboard import Chorus, Compressor, Delay, Distortion, HighpassFilter, HighShelfFilter, LowpassFilter, LowShelfFilter, PeakFilter, Pedalboard, Reverb
from scipy.io import wavfile
from scipy.ndimage import maximum_filter1d
from tinysoundfont import Synth

SR = 48000
folder = pathlib.Path(sys.argv[1])
rng = np.random.default_rng(11)

events, starts, clock = [], {}, 0.0
for scene in sys.argv[2:]:
    starts[scene] = clock
    events += [{**e, "at": e["at"] + clock} for e in json.loads((folder / f"{scene}.json").read_text())]
    probe = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", folder / f"{scene}.mp4"], capture_output=True, text=True, check=True)
    clock += round(float(probe.stdout) * 30) / 30
LENGTH, TAIL = clock, 4
N = int((LENGTH + TAIL) * SR)
ASK, SHELF, TIDY, PRIVATE, END = (starts[s] for s in ("ask", "shelf", "tidy", "private", "end"))
BEAT, BAR = 0.5, 2.0

EPIANO, BELLS, PIANO, VIBES, CELESTE, MARIMBA, NYLON, BASS, PAD, BRUSHES = (0, 4), (12, 4), (0, 0), (0, 11), (0, 8), (0, 12), (0, 24), (0, 33), (0, 89), (128, 40)
parts = {}
LEAN = {"epiano": 20, "piano": 8}  # Played firmer and turned down: struck softly, these samples go dull.
def play(part, at, note, vel, length, loose=0.006):
    """Nobody plays exactly on the grid or twice at the same strength."""
    parts.setdefault(part, []).append((max(0, at + rng.normal(0, loose)), note, float(np.clip(vel + rng.normal(0, 2.5), 8, 120)), length))
def chord(part, at, notes, vel, length, roll=0.013):
    for i, n in enumerate(notes): play(part, at + i * roll, n, vel - 3 * (i == 0), length)
def perform(part, preset):
    synth = Synth(samplerate=SR, gain=-6)
    synth.program_select(0, synth.sfload(os.environ["SOUNDFONT"]), *preset, preset[0] == 128)
    todo = sorted([(int(a * SR), 1, n, v) for a, n, v, _ in parts.get(part, [])] + [(int((a + l) * SR), 0, n, 0) for a, n, _, l in parts.get(part, [])])
    out, now = [], 0
    for when, on, note, vel in todo + [(N, 2, 0, 0)]:
        when = min(when, N)
        if when > now:
            out.append(np.frombuffer(bytes(synth.generate(when - now)), np.float32).reshape(-1, 2).copy())
            now = when
        if on == 1: synth.noteon(0, note, int(min(vel + LEAN.get(part, 0), 118)))
        elif on == 0: synth.noteoff(0, note)
    return np.concatenate(out)[:N]

# F major, one chord to a bar. Close voicings around middle C, so the piano sounds like one warm hand.
F, DM, BB, C = dict(low=41, hand=[57, 60, 64, 67]), dict(low=38, hand=[57, 60, 64, 65]), dict(low=46 - 12, hand=[57, 60, 62, 65]), dict(low=36, hand=[58, 62, 65, 67])
ROUND = [F, DM, BB, C]

# ---- 0 to 6 s. One hand on the keys, getting quicker as the wall does, then letting go.
line = [53, 60, 64, 67, 72, 67, 64, 60]
at, i = 0.0, 0
while at < 3.75:
    k = at / 3.75
    play("epiano", at, line[i % 8] + (12 if i % 8 == 4 and k > 0.6 else 0), 34 + 26 * k, 1.1)
    play("piano", at, line[i % 8] + 12, 24 + 22 * k, 0.9)
    at += 0.5 if at < 1.5 else 0.25 if at < 3 else 0.125
    i += 1
play("bass", 0, 41, 46, 1.9); play("bass", 2, 38, 50, 1.8)
for n in (53, 60, 64): play("pad", 0.0, n, 40, 3.6)

# ---- 6 s, it lifts out of the wall. 8 s, the name.
chord("epiano", 6, BB["hand"], 50, 1.9, 0.02); play("bass", 6, BB["low"], 56, 1.7); chord("pad", 5.9, [58, 62, 65], 44, 2.0, 0)
chord("epiano", 8, F["hand"] + [72], 60, 2.0, 0.018); chord("piano", 8, [29, 41], 50, 2.4, 0.004); play("bass", 8, 41, 62, 1.5); chord("pad", 7.95, [53, 60, 64, 69], 50, 2.2, 0)
for a, n in ((9.25, 60), (9.5, 64), (9.75, 67)): play("epiano", a, n, 44, 0.5)

# ---- The searches, the shelf and the tidying: an easy groove that gains a player at each change of scene.
at, bar = ASK, 0
while at < PRIVATE - 0.01:
    c = ROUND[bar % 4]
    lively = at >= ASK + 4 - 0.01
    calm = ASK + 10.9 < at + 1 < ASK + 12.9  # The screenshot opens. Let it.
    last = at + BAR > PRIVATE - 0.01
    chord("epiano", at, c["hand"], 54, 0.95)
    chord("epiano", at + 1.5 * BEAT, c["hand"][1:], 42, 0.4)
    if not last: chord("epiano", at + 2.75 * BEAT, c["hand"][1:], 46, 0.5)
    play("bass", at, c["low"], 70, 0.9); play("bass", at + 2.5 * BEAT, c["low"] + 7, 54, 0.3)
    if not last: play("bass", at + 3 * BEAT, c["low"] + 12, 60, 0.42)
    if bar >= 1 and not calm:
        play("kick", at, 0, 100, 0); play("kick", at + 2.5 * BEAT, 0, 74, 0)
    if lively and not calm:
        if not last: play("brush", at + 2 * BEAT, 38, 50, 0.4)
        for e in range(8): play("shaker", at + e * 0.25, 0, (44, 26, 36, 24)[e % 4], 0)
    if at >= ASK + 8 - 0.01 and not calm:
        for b, n, v in ((0.5, 2, 44), (1.0, 3, 48), (2.0, 1, 40), (3.5, 3, 42)): play("nylon", at + b * BEAT, c["hand"][n] + 12, v, 0.5)
    if at >= SHELF - 0.01:
        for e, k in enumerate((0, 2, 3, 2, 1, 3, 2, 3)): play("marimba", at + e * 0.25, c["hand"][k] + 12, (50, 34, 42, 34)[e % 4], 0.3)
        chord("pad", at, c["hand"][:3], 34, 2.0, 0)
    if at >= TIDY - 0.01:
        for b, n in ((0, 3), (1.5, 2), (3, 1)): play("piano", at + b * BEAT, c["hand"][n] + 12, 50, 0.9)
    at += BAR; bar += 1

# ---- What is private. Everyone else stops.
for i, c in enumerate((DM, BB, C)):
    a = PRIVATE + i * BAR
    chord("epiano", a, c["hand"], 48, 1.95, 0.03); play("bass", a, c["low"], 52, 1.7)
    chord("pad", a, c["hand"][:3], 46, 2.1, 0)
    play("piano", a + 1, c["hand"][3] + 12, 36, 1.0); play("piano", a + 1.5, c["hand"][2] + 12, 34, 0.6)

# ---- Home.
chord("epiano", END, F["hand"] + [72], 58, 3.4, 0.022); chord("piano", END, [29, 41, 53], 50, 4.5, 0.004); play("bass", END, 41, 60, 2.6)
chord("pad", END, [53, 60, 64, 69], 48, 4.2, 0)
for i, n in enumerate((60, 64, 67, 72, 76)): play("epiano", END + 3 + i * 0.25, n, 42 - i * 2, 2.4)

# ---- The one effect.
found = [e["at"] for e in events if e["kind"] == "found"]
for at, (a, b) in zip(found, ((77, 82), (81, 86), (79, 84), (84, 89))):
    for part, v in (("vibes", 62), ("celeste", 30)): play(part, at, a, v, 0.5, 0); play(part, at + 0.115, b, v + 8, 1.6, 0)
for part, v in (("vibes", 52), ("celeste", 24)): play(part, END + 0.5, 84, v, 0.6, 0); play(part, END + 0.615, 89, v + 6, 2.4, 0)

# ---- Two drums made here, because the soft versions are easier to make than to find.
def thump(v):
    t = np.arange(int(0.34 * SR)) / SR
    f = 47 + 38 * np.exp(-t * 30)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.minimum(1, t / 0.005) * np.exp(-t * 11) * (v / 100) ** 1.4
def shake(v):
    t = np.arange(int(0.11 * SR)) / SR
    return rng.standard_normal(len(t)) * np.minimum(1, t / 0.018) * np.exp(-np.maximum(t - 0.018, 0) * 46) * (v / 100) ** 1.3
def strike(part, sound):
    out = np.zeros((N + SR, 2), np.float32)
    for at, _, v, _ in parts.get(part, []):
        s = sound(v); i = int(at * SR); out[i:i + len(s)] += s[:, None]
    return out[:N]

def fx(x, *chain): return Pedalboard(list(chain))(x.T.astype(np.float32), SR).T
def pan(x, p): return x * np.array([np.cos((p + 1) * np.pi / 4), np.sin((p + 1) * np.pi / 4)]) * 1.414
db = lambda g: 10 ** (g / 20)
def level(x, target):
    """Sets a part by how loud it is while it plays, not by its peaks."""
    e = np.sqrt(np.convolve((x ** 2).mean(1), np.ones(4800) / 4800, "same")[::480])
    busy = e[e > e.max() * 0.08]
    return x * db(target) / max(np.sqrt((busy ** 2).mean()), 1e-9)

keys = level(perform("epiano", EPIANO), -20) + level(fx(perform("epiano", BELLS), HighpassFilter(700)), -31)
# A little of it through a warm amplifier, for the upper harmonics that these samples lack and small speakers live on.
glow = level(fx(keys, HighpassFilter(500), Distortion(14), HighpassFilter(2200), HighpassFilter(2200), LowpassFilter(6500)), -39)
stems = {
    "epiano": glow + level(fx(keys, HighpassFilter(150), PeakFilter(320, -2.5, 0.8), HighShelfFilter(1900, 5), LowpassFilter(9000), Chorus(0.55, 0.14, 7, 0, 0.28), Compressor(-20, 1.6, 20, 180)), -23),
    "piano": level(fx(perform("piano", PIANO), HighpassFilter(60), PeakFilter(300, -2, 0.8), LowpassFilter(8000)), -27),
    "bass": level(fx(perform("bass", BASS), HighpassFilter(38), LowpassFilter(1500), PeakFilter(190, -2, 0.9), Compressor(-22, 2.5, 18, 140)), -26),
    "pad": level(fx(perform("pad", PAD), HighpassFilter(230), LowpassFilter(3200)), -35),
    "nylon": pan(level(fx(perform("nylon", NYLON), HighpassFilter(220), LowpassFilter(5200), Delay(0.375, 0.22, 0.16)), -31), -0.38),
    "marimba": pan(level(fx(perform("marimba", MARIMBA), HighpassFilter(260), LowpassFilter(2200), LowpassFilter(3000), Delay(0.375, 0.25, 0.18)), -32), 0.36),
    "brush": level(fx(perform("brush", BRUSHES), HighpassFilter(180), LowpassFilter(6000)), -35),
    "kick": level(strike("kick", thump), -27),
    "shaker": pan(level(fx(strike("shaker", shake), HighpassFilter(3600), LowpassFilter(7800)), -44), 0.3),
}
effect = level(fx(perform("vibes", VIBES), HighpassFilter(300), LowpassFilter(7500)), -24.5) + level(fx(perform("celeste", CELESTE), HighpassFilter(500), LowpassFilter(8000)), -32)

SEND = {"epiano": 0.34, "piano": 0.42, "pad": 0.4, "nylon": 0.38, "marimba": 0.36, "brush": 0.4, "shaker": 0.12}
room = fx(sum(stems[k] * g for k, g in SEND.items()) + effect * 0.75, HighpassFilter(260), Reverb(0.58, 0.55, 1.0, 0.0, 1.0), LowpassFilter(6500))
# The music leans back a little each time the effect speaks.
dip = np.ones(N)
for at in found:
    i, n = int((at - 0.06) * SR), int(0.95 * SR)
    dip[i:i + n] = np.minimum(dip[i:i + n], 1 - 0.30 * np.sin(np.pi * np.linspace(0, 1, n) ** 0.6))
mix = sum(stems.values()) * dip[:, None] + effect + room * db(-10.5)
mix = fx(mix, HighpassFilter(30), LowShelfFilter(110, -1.5), HighShelfFilter(2800, 3), Compressor(-18, 1.35, 30, 220))
mix = mix[:int(LENGTH * SR)]
fade = int(1.6 * SR); mix[-fade:] *= (np.cos(np.linspace(0, np.pi, fade)) * 0.5 + 0.5)[:, None]

def loudness(x):
    wavfile.write(folder / "check.wav", SR, (np.clip(x, -1, 1) * 32767).astype(np.int16))
    heard = subprocess.run(["ffmpeg", "-hide_banner", "-i", folder / "check.wav", "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True).stderr
    return float(heard.rsplit("I:", 1)[1].split("LUFS")[0])
mix = mix * 0.5 / np.abs(mix).max()
mix = mix * db(-16 - loudness(mix))
# Quiet enough that hardly anything needs holding back. What does is eased down ahead of time, not clipped.
over = np.maximum(np.abs(mix).max(1) / db(-1.5), 1)
hold = maximum_filter1d(over, int(0.012 * SR))
mix = mix / np.convolve(np.pad(hold, 480, "edge"), np.hanning(961) / np.hanning(961).sum(), "valid")[:, None]
(folder / "check.wav").unlink()
wavfile.write(folder / "music.wav", SR, (np.clip(mix, -1, 1) * 32767).astype(np.int16))
if os.environ.get("STEMS"):
    for k, x in {**stems, "effect": effect, "room": room}.items(): wavfile.write(folder / f"stem-{k}.wav", SR, (np.clip(x, -1, 1) * 32767).astype(np.int16))
print(f"{LENGTH:.2f} s, {len(found)} finds, {sum(map(len, parts.values()))} notes")
