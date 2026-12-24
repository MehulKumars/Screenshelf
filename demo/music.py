"""Writes the sound for the demo: an original track made from scratch, plus a click for every key, tap and swipe the film recorded.
Usage: python3 demo/music.py <folder> <scene> [scene...]"""
import json, pathlib, subprocess, sys
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, fftconvolve, sosfilt

SR = 48000
folder = pathlib.Path(sys.argv[1])
rng = np.random.default_rng(7)

events, starts, clock = [], {}, 0.0
for scene in sys.argv[2:]:
    starts[scene] = clock
    events += [{**e, "at": e["at"] + clock} for e in json.loads((folder / f"{scene}.json").read_text())]
    probe = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", folder / f"{scene}.mp4"], capture_output=True, text=True, check=True)
    clock += round(float(probe.stdout) * 30) / 30
LENGTH = clock
N = int(LENGTH * SR)
BEAT = 0.5

def bus(): return np.zeros((N + SR * 6, 2))
def put(b, at, sound, gain=1.0, pan=0.0):
    i = int(at * SR)
    if i < 0 or i >= N: return
    if sound.ndim == 1: sound = np.stack([sound * np.cos((pan + 1) * np.pi / 4), sound * np.sin((pan + 1) * np.pi / 4)], 1) * 1.414
    n = min(len(sound), len(b) - i)
    b[i:i + n] += sound[:n] * gain
def secs(s): return np.arange(int(s * SR)) / SR
def band(x, lo=None, hi=None, order=2):
    if lo and hi: return sosfilt(butter(order, [lo, hi], "band", fs=SR, output="sos"), x, axis=0)
    return sosfilt(butter(order, lo or hi, "high" if lo else "low", fs=SR, output="sos"), x, axis=0)
def noise(s): return rng.standard_normal(int(s * SR))
def ramp(x, a=0.004, r=0.02):
    n, m = int(a * SR), int(r * SR)
    x[:n] *= np.linspace(0, 1, n); x[-m:] *= np.linspace(1, 0, m)
    return x
def note(m): return 440 * 2 ** ((m - 69) / 12)
def warm(f, s, cutoff, detune=0.0):
    """A sawtooth with its top rolled off, built from sines so nothing folds back as harshness."""
    t, out = secs(s), 0
    for h in range(1, int(min(9000, cutoff * 5) / f) + 1):
        out = out + np.sin(2 * np.pi * h * f * (1 + detune) * t + h * 0.7) / h * np.exp(-h * f / cutoff)
    return out

# ---- instruments
def kick():
    t = secs(0.32)
    f = 46 + 95 * np.exp(-t * 38)
    return ramp(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 10.5) + 0.12 * band(noise(0.32), lo=2500) * np.exp(-t * 240), 0.001)
def clap():
    t = secs(0.24)
    hits = sum(np.where(t > d, np.exp(-np.maximum(t - d, 0) * k), 0) for d, k in ((0, 160), (0.011, 160), (0.023, 26)))
    return ramp(band(noise(0.24), 900, 5200) * hits, 0.001) * 0.5
def hat(decay): 
    t = secs(0.16)
    return ramp(band(noise(0.16), lo=7800) * np.exp(-t * decay), 0.0008) * 0.35
def stab(notes, s=0.5, cutoff=1500, fall=7.5):
    t = secs(s); l = r = 0
    for m in notes:
        l = l + warm(note(m), s, cutoff, -0.0021); r = r + warm(note(m), s, cutoff, 0.0021)
    return np.stack([ramp(l * np.exp(-t * fall)), ramp(r * np.exp(-t * fall))], 1) / len(notes)
def pad(notes, s, cutoff=700):
    t = secs(s); swell = np.minimum(1, t / 0.7) * np.minimum(1, (s - t) / 0.7)
    l = r = 0
    for i, m in enumerate(notes):
        wob = 1 + 0.12 * np.sin(2 * np.pi * (0.21 + i * 0.05) * t + i)
        l = l + warm(note(m), s, cutoff, -0.0032) * wob; r = r + warm(note(m), s, cutoff, 0.0032) * wob
    return np.stack([l * swell, r * swell], 1) / len(notes)
def bell(m, s=0.9):
    t, f = secs(s), note(m)
    return ramp(np.sin(2 * np.pi * f * t + 1.3 * np.exp(-t * 14) * np.sin(2 * np.pi * f * 2 * t)) * np.exp(-t * 6.5), 0.002)
def bass(m, s):
    t, f = secs(s), note(m)
    return ramp((np.sin(2 * np.pi * f * t) + 0.35 * warm(f, s, 260)) * np.minimum(1, np.exp(-(t - s * 0.6) * 9)), 0.006, 0.03)
def swish(s, lo, hi, peak=0.5):
    """Air moving past: noise whose tone climbs or falls."""
    x, t = noise(s), np.linspace(0, 1, int(s * SR)); out = np.zeros_like(x); parts = 10
    for i in range(parts):
        c = lo * (hi / lo) ** (i / (parts - 1))
        w = np.maximum(0, 1 - np.abs(t * (parts - 1) - i))
        out += band(x, c * 0.75, c * 1.33) * w
    return out * np.where(t < peak, (t / peak) ** 2.2, ((1 - t) / (1 - peak)) ** 1.6)

CHORDS = [([57, 64, 67, 71, 72], 33), ([53, 60, 64, 69, 67], 29), ([48, 55, 59, 64, 67], 36), ([55, 62, 64, 71, 67], 31)]
drums, tops, synth, low, wet, taps = bus(), bus(), bus(), bus(), bus(), bus()
duck = np.ones(N + SR * 6)
def thump(at, gain=1.0):
    put(drums, at, kick(), 0.74 * gain)
    i, d = int(at * SR), secs(0.30)
    if i < N: duck[i:i + len(d)] = np.minimum(duck[i:i + len(d)], 0.34 + 0.66 * (d / 0.30) ** 1.5)

go, end = starts["ask"], starts["end"]
quiet = starts["private"]

# Opening: something gathering behind a wall going past, then nothing but typing, then the answer.
put(synth, 0, pad([45, 52, 57, 64], 4.7, 620), 0.5)
for i in range(32):
    at = i * 0.125
    m = [69, 72, 76, 79, 81, 79, 76, 72][i % 8]
    put(synth, at, bell(m, 0.4), 0.035 + 0.11 * (i / 32) ** 1.6, 0.5 * (-1) ** i)
    if i >= 8: put(tops, at, hat(70), 0.12 + 0.5 * ((i - 8) / 24) ** 1.5, 0.25)
for i in range(4): thump(2 + i * 0.5, 0.55 + i * 0.1)
put(wet, 1.6, swish(2.55, 350, 5200, 0.93), 0.30)
put(wet, 4.02, swish(0.85, 3600, 240, 0.05), 0.34)
put(synth, 4.8, pad([45, 57], 1.4, 300), 0.35)

def land(at, chord, gain=1.0):
    notes, root = CHORDS[chord]
    thump(at, gain)
    put(synth, at, stab(notes, 2.4, 2300, 1.9), 0.62 * gain); put(wet, at, stab(notes, 1.6, 2600, 3), 0.34 * gain)
    t = secs(1.5); put(low, at, ramp(np.sin(2 * np.pi * (38 + 26 * np.exp(-t * 7)) * t) * np.exp(-t * 3.1)), 0.30 * gain)
land(6, 1)
put(wet, 6.6, swish(0.36, 1500, 4200, 0.6), 0.16)
land(8, 0)
for i, m in enumerate([76, 79, 83, 84]): put(synth, 8.5 + i * 0.25, bell(m, 1.2), 0.12, -0.4 + i * 0.27)
put(wet, 9.2, swish(0.85, 500, 5200, 0.94), 0.24)

# The groove, from the first search until things turn private.
at = go
while at < quiet - 0.01:
    bar = int(round((at - go) / 2))
    notes, root = CHORDS[bar % 4]
    last = at + 2 >= quiet - 0.01
    for b in range(4):
        if not (last and b == 3): thump(at + b * BEAT)
        if b % 2: put(drums, at + b * BEAT, clap(), 0.5); put(wet, at + b * BEAT, clap(), 0.12)
        put(tops, at + b * BEAT + 0.25, hat(26), 0.40, 0.18)
        for q in (0.125, 0.375): put(tops, at + b * BEAT + q, hat(95), 0.17, -0.3)
    for b, s in ((0, 0.34), (0.75, 0.2), (1.5, 0.34), (2.5, 0.2), (3.0, 0.22), (3.5, 0.2)):
        put(low, at + b * BEAT, bass(root + (12 if b in (0.75, 3.5) else 0), s), 0.27)
    bright = 1250 + 260 * min(bar, 6)
    for b, g in ((0, 0.9), (1.5, 0.75), (2.75, 0.6)):
        put(synth, at + b * BEAT, stab(notes[1:], 0.55, bright), 0.74 * g); put(wet, at + b * BEAT, stab(notes[1:], 0.4, bright), 0.13 * g)
    if at >= starts["shelf"] - 0.01:
        top = sorted(n + 12 for n in notes[1:])
        for i, k in enumerate((0, 2, 1, 3, 2, 0, 3, 1)):
            put(synth, at + i * 0.25, bell(top[k], 0.6), 0.16, 0.55 * np.sin(i * 1.7)); put(synth, at + i * 0.25 + 0.375, bell(top[k], 0.5), 0.055, -0.55 * np.sin(i * 1.7))
    at += 2

# Private: the drums leave the room.
for i in range(3):
    notes, root = CHORDS[(1, 3, 0)[i]]
    put(synth, quiet + i * 2, pad(notes, 2.5, 620), 0.62); put(wet, quiet + i * 2, pad(notes, 2.4, 800), 0.14)
    put(low, quiet + i * 2, bass(root + 12, 1.7), 0.13)
    for j, k in enumerate((1, 3, 2)): put(synth, quiet + i * 2 + 0.5 + j * 0.5, bell(notes[k] + 12, 1.3), 0.14, (-0.4, 0.4, 0)[j])
land(quiet, 1, 0.8)
put(wet, end - 0.85, swish(0.85, 500, 5200, 0.94), 0.22)
land(end, 2)
put(synth, end + 0.1, pad([48, 55, 59, 64, 67], LENGTH - end, 720), 0.45)
for i, m in enumerate([79, 83, 84, 88, 91]): put(synth, end + 2.5 + i * 0.25, bell(m, 1.8), 0.10, -0.5 + i * 0.25)

# What the fingers did.
def key():
    t = secs(0.05); f = rng.uniform(1700, 2300)
    return ramp((0.5 * band(noise(0.05), 1500, 6500) * np.exp(-t * 190) + 0.55 * np.sin(2 * np.pi * f * t) * np.exp(-t * 150) + 0.5 * np.sin(2 * np.pi * 240 * t) * np.exp(-t * 90)), 0.0006, 0.01)
def tap():
    t = secs(0.11); f = 330 + 420 * np.exp(-t * 60)
    return ramp(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 42) + 0.15 * band(noise(0.11), lo=3000) * np.exp(-t * 260), 0.001, 0.01)
for e in events:
    if e["kind"] == "key": put(taps, e["at"], key(), rng.uniform(0.34, 0.46) * (1.35 if e["at"] < go or e["at"] > end else 1), rng.uniform(-0.15, 0.15))
    elif e["kind"] == "tap": put(taps, e["at"], tap(), 0.62, 0.3); put(wet, e["at"], tap(), 0.08, 0.3)
    elif e["kind"] == "drag": put(taps, e["at"] - 0.03, swish(0.42, 900, 2800, 0.4), 0.17, 0.3)
# Air under each change of colour.
for at in (go + 5, go + 8, starts["shelf"], starts["tidy"], starts["private"]): put(wet, at - 0.12, swish(0.62, 420, 2100, 0.45), 0.15)

# ---- mix
s = secs(1.7)
room = np.stack([band(noise(1.7), 260, 6800) * np.exp(-s * 4.6), band(noise(1.7), 260, 6800) * np.exp(-s * 4.6)], 1)
room[:int(0.012 * SR)] = 0
room /= np.sqrt((room ** 2).sum(0))
sent = wet + synth * 0.14
hall = np.stack([fftconvolve(sent[:, c], room[:, c])[:len(sent)] for c in (0, 1)], 1)
d = duck[:, None]
mix = drums + tops * 0.8 + band(synth, lo=165) * d + low * (0.25 + 0.75 * d) + wet * 0.5 * d + hall * 0.85 * (0.4 + 0.6 * d) + taps
mix = mix[:N]
mix = np.tanh(band(mix, lo=28) * 1.15 / np.percentile(np.abs(mix), 99.7) * 0.72)
fade = int(1.1 * SR); mix[-fade:] *= (np.linspace(1, 0, fade) ** 1.5)[:, None]
mix *= 0.89 / np.abs(mix).max()
out = folder / "music.wav"
wavfile.write(out, SR, (mix * 32767).astype(np.int16))
heard = subprocess.run(["ffmpeg", "-hide_banner", "-i", out, "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True).stderr
loud = float(heard.rsplit("I:", 1)[1].split("LUFS")[0])
mix *= min(10 ** ((-14 - loud) / 20), 0.89 / np.abs(mix).max())  # The level video sites play at.
wavfile.write(out, SR, (mix * 32767).astype(np.int16))
print(f"{LENGTH:.2f} s, {len(events)} sounds")
