"""The sound of the film: every blast and shot the camera could hear, and music, made from nothing but numbers.
Usage: python scripts/film-sound.py film/sounds.json film/sound.wav"""
import json, sys
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, fftconvolve, sosfilt

SR = 48000
told = json.load(open(sys.argv[1]))
LONG = told['long']
N = int((LONG + 0.05) * SR)
rng = np.random.default_rng(4)
cut = {name: (at, long) for name, at, long in told['cuts']}
at_ = lambda name, more=0.0: cut[name][0] + more if name in cut else None

def band(x, lo=None, hi=None, order=2):
    if lo and hi: s = butter(order, [lo, hi], 'band', fs=SR, output='sos')
    elif lo: s = butter(order, lo, 'high', fs=SR, output='sos')
    else: s = butter(order, hi, 'low', fs=SR, output='sos')
    return sosfilt(s, x)
secs = lambda d: np.arange(int(d * SR)) / SR
noise = lambda d: rng.standard_normal(int(d * SR))

def blast(big, slow=1.0):
    """A thump that falls in pitch, a crack, and earth coming down."""
    d = (2.4 + big * 0.5) / slow ** 0.5
    t = secs(d)
    f = (34 + 62 * np.exp(-t * 9 * slow)) * slow ** 0.45
    low = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 2.6 * slow ** 0.6)
    body = band(noise(d), 40, 520 * slow ** 0.4) * np.exp(-t * 3.4 * slow ** 0.6) * 1.9
    crack = band(noise(d), 700, 5200 * slow ** 0.5) * np.exp(-t * 26 * slow) * 0.9
    dirt = band(noise(d), 1100, 6000 * slow ** 0.5) * np.clip(t * 3 * slow, 0, 1) * np.exp(-t * 2.4 * slow) * (rng.random(len(t)) > 0.86) * 0.55
    return np.tanh((low * 1.5 + body + crack + dirt) * 1.3)
def shot(kind, slow=1.0):
    d = 0.32 / slow
    t = secs(d)
    x = band(noise(d), 260, 3600 * slow ** 0.5) * np.exp(-t * (34 if kind == 0 else 46) * slow) + 0.5 * band(noise(d), 120, 900) * np.exp(-t * 14 * slow)
    return x * 0.9
def gun():
    t = secs(1.1)
    return np.tanh(2.2 * (np.sin(2 * np.pi * np.cumsum(48 + 90 * np.exp(-t * 22)) / SR) * np.exp(-t * 7) + band(noise(1.1), 90, 1800) * np.exp(-t * 11)))
def rubble():
    t = secs(3.2)
    x = band(noise(3.2), 70, 1500) * (0.35 + (rng.random(len(t)) > 0.9)) * np.clip(t * 5, 0, 1) * np.exp(-t * 1.25)
    return x * 1.2 + np.sin(2 * np.pi * 38 * t) * np.exp(-t * 2) * 0.6
def far_away(x, far):
    """Air takes the high tones first."""
    return band(x, None, float(np.clip(15000 * np.exp(-far / 95), 260, 15000)), 1)

BLASTS = {s: [blast(b, s) for b in (0.6, 1.0, 1.5)] for s in {1, *[v[5] for v in told['sounds']]}}
SHOTS = {s: [shot(k % 2, s) for k in range(8)] for s in BLASTS}
GUNS, FALLS = [gun() for _ in range(4)], [rubble() for _ in range(3)]

fx = np.zeros((N, 2)); wet = np.zeros((N, 2))
def put(bus, x, when, loud, pan=0.0):
    i = int(when * SR)
    if i >= N or i + len(x) <= 0: return
    if i < 0: x, i = x[-i:], 0
    x = x[:N - i]
    a = (np.clip(pan, -1, 1) * 0.75 + 1) * np.pi / 4
    bus[i:i + len(x), 0] += x * loud * np.cos(a); bus[i:i + len(x), 1] += x * loud * np.sin(a)

busy = {}
end_of = lambda t: next((at + long for at, long in cut.values() if at <= t < at + long), LONG)
for t, kind, far, pan, size, slow in told['sounds']:
    late = min(far / 343.0, 0.5) / slow if slow < 1 else min(far / 343.0, 0.5)
    near = 1 / (1 + far / 26)
    if kind == 'blast':
        put(fx, far_away(BLASTS[slow][int(np.clip((size - 2) / 1.2, 0, 2))], far), t + late, 1.5 * near * (0.6 + size * 0.16), pan)
        put(wet, far_away(BLASTS[slow][1], far + 60), t + late, 0.5 * near ** 0.6, pan)
    elif kind == 'shot':
        # A thousand rifles would be only noise: so many at once are enough.
        k = int(t * 14 * slow); busy[k] = busy.get(k, 0) + 1
        if busy[k] <= 2: put(fx, far_away(SHOTS[slow][rng.integers(8)], far), t + late + rng.random() * 0.05, 0.42 * near, pan)
        if busy[k] <= 2: put(wet, SHOTS[slow][rng.integers(8)], t + late, 0.07 * near, pan)
    elif kind == 'gun': put(fx, far_away(GUNS[rng.integers(4)], far), t + late, 0.85 * near, pan); put(wet, GUNS[0], t + late, 0.2 * near, pan)
    elif kind == 'fall': put(fx, far_away(FALLS[rng.integers(3)], far), t + late, 1.0 * near, pan)

# The front never falls silent: a rumble beyond the hills, and wind.
T = np.arange(N) / SR
rumble = band(noise(N / SR)[:N], 28, 120) * (0.55 + 0.45 * np.sin(T * 0.9) * np.sin(T * 0.37 + 1))
wind = band(noise(N / SR)[:N], 250, 900) * (0.6 + 0.4 * np.sin(T * 0.6))
for c in (0, 1): fx[:, c] += rumble * 0.10 + np.roll(wind, c * 900) * 0.018
if 'raid' in cut:
    a, long = cut['raid']; t = secs(long + 0.8)
    x = sum(np.sin(2 * np.pi * f * t + np.sin(t * w) * 1.4) / (1 + k * 0.6) for k, (f, w) in enumerate([(61, 3.1), (62.3, 2.3), (122, 4.2), (124.5, 3.7), (183, 5), (246, 6.1), (369, 7)]))
    put(fx, np.tanh(x * 1.1) * np.clip(t * 3, 0, 1) * np.clip((long + 0.8 - t) * 1.6, 0, 1), a - 0.1, 0.17)

# --- Music: D minor, a pulse that grows, great drums on the cuts. ---
music = np.zeros((N, 2)); hall = np.zeros((N, 2))
hz = lambda n: 440 * 2 ** ((n - 69) / 12)
def saw(f, d, cutoff, wide=0.006):
    t = secs(d); x = np.zeros((len(t), 2))
    for k, off in enumerate((-wide, -wide / 3, wide / 3, wide)):
        w = 2 * ((t * f * (1 + off) + k * 0.23) % 1) - 1
        x[:, 0] += w * (0.8 if k % 2 else 0.4); x[:, 1] += w * (0.4 if k % 2 else 0.8)
    return np.stack([band(x[:, c], None, cutoff) for c in (0, 1)], 1) * 0.3
def lay(bus, x, when, loud):
    i = int(when * SR)
    if i >= N or i < 0: return
    x = x[:N - i]; bus[i:i + len(x)] += x * loud
def swell(d, up, down): t = secs(d); return np.minimum(np.clip(t / up, 0, 1), np.clip((d - t) / down, 0, 1))[:, None]
def drum(deep=1.0):
    t = secs(1.8)
    x = np.sin(2 * np.pi * np.cumsum(44 * deep + 70 * np.exp(-t * 26)) / SR) * np.exp(-t * 4.2) + band(noise(1.8), 60, 900) * np.exp(-t * 17) * 0.5
    return np.tanh(x * 1.6)
def braam(when, loud=1.0, note=26):
    d = 3.2
    x = sum(saw(hz(note + k), d, 620 - 0 * k, 0.009) for k in (0, 7, 12, 12.08)) * swell(d, 0.05, 2.7)
    lay(music, np.tanh(x * 1.7), when, 0.42 * loud); lay(hall, x, when, 0.3 * loud); put(music, drum(0.8), when, 0.95 * loud); put(hall, drum(0.8), when, 0.4 * loud)

slow_at, slow_long = cut.get('slow', (1e9, 0)); away = at_('away') or 1e9; end = at_('end') or LONG
calm = lambda t: slow_at - 0.05 <= t < slow_at + slow_long
# A low bed under everything.
bed = (saw(hz(26), LONG, 170) + 0.7 * saw(hz(33), LONG, 210) + 0.5 * saw(hz(38), LONG, 260)) * swell(LONG, 1.5, 1.6)
lay(music, bed, 0, 0.30)
BEAT = 60 / 108
chords = [(38, 41, 45), (34, 38, 41), (41, 45, 48), (36, 40, 43)]
for bar in range(int(LONG / (BEAT * 4)) + 1):
    t0 = bar * BEAT * 4
    ch = chords[(bar // 1) % 4]
    grown = min(t0 / max(away if away < 1e8 else LONG, 1), 1) if t0 < away else 1.25
    if t0 >= end: break
    for i in range(16):
        t = t0 + i * BEAT / 4
        if t < 4.6 or calm(t) or t >= end: continue
        # Low strings, short bows.
        n = ch[0] + (12 if i % 4 == 2 else 0) + (ch[1] - ch[0] if i % 8 == 6 else 0)
        x = saw(hz(n), 0.19, 700 + 900 * grown) * swell(0.19, 0.008, 0.13)
        lay(music, x, t, (0.34 if i % 4 == 0 else 0.20) * (0.5 + 0.7 * grown)); lay(hall, x, t, 0.10 * grown)
    for i, much in ((0, 1.0), (6, 0.55), (8, 0.8), (11, 0.45), (14, 0.6)):
        t = t0 + i * BEAT / 4
        if t < 9.5 or calm(t) or t >= end: continue
        put(music, drum(1.0 if i % 8 == 0 else 1.35), t, 0.42 * much * (0.5 + 0.6 * grown), 0.25 if i % 4 else -0.1); put(hall, drum(), t, 0.10 * much)
    # A choir of plain waves when the camera leaves the ground.
    if t0 + BEAT * 4 > away and t0 < end + 1:
        for n in (*ch, ch[0] + 12, ch[2] + 12, ch[0] + 24):
            d = BEAT * 4 + 0.6; t = secs(d)
            x = sum(np.sin(2 * np.pi * hz(n + 12) * h * t * (1 + 0.0008 * h) + 0.05 * np.sin(t * 31)) / h ** 1.7 for h in (1, 2, 3, 4))
            put(hall, x * swell(d, 0.4, 0.7)[:, 0], max(t0, away), 0.075, (n % 5 - 2) / 3); put(music, x * swell(d, 0.4, 0.7)[:, 0], max(t0, away), 0.05, (n % 3 - 1) / 2)
# Slow motion: a heart, and a high thin note.
if slow_at < 1e8:
    t = slow_at + 0.15
    while t < slow_at + slow_long - 0.4:
        for k, much in ((0, 1), (0.24, 0.6)): put(music, band(drum(0.7), None, 140), t + k, 0.9 * much)
        t += 1.05
    d = slow_long
    x = sum(np.sin(2 * np.pi * hz(n) * secs(d) + 0.6 * np.sin(secs(d) * w)) for n, w in ((74, 2.2), (81, 1.7), (77, 2.9))) * swell(d, 1.8, 0.5)[:, 0]
    put(hall, x, slow_at, 0.06)
for name, loud in (('title', 1.1), ('walker', 0.9), ('raid', 0.8), ('town', 0.8), ('away', 0.7), ('end', 1.25)):
    if name in cut: braam(cut[name][0], loud)
# A breath before the biggest cuts.
for name in ('title', 'slow', 'end'):
    if name in cut and cut[name][0] > 1.4:
        t = secs(1.3); x = band(noise(1.3), 500, 7000) * (t / 1.3) ** 3
        put(music, x, cut[name][0] - 1.3, 0.16)

ir_t = secs(2.6)
def room(x, tail):
    out = np.zeros_like(x)
    for c in (0, 1):
        ir = band(rng.standard_normal(len(ir_t)), 120, 4200) * np.exp(-ir_t * tail); ir /= np.sqrt(np.sum(ir ** 2))
        out[:, c] = fftconvolve(x[:, c], ir)[:N]
    return out
# The music gives way to near blasts.
level = np.sqrt(np.convolve(np.mean(fx[::48] ** 2, 1), np.ones(120) / 120, 'same')); duck = 1 / (1 + 1.5 * np.interp(np.arange(N), np.arange(len(level)) * 48, level))
mixed = fx * 0.85 + room(wet, 2.6) * 0.55 + (music + room(hall, 1.9) * 0.55) * 0.62 * duck[:, None]
mixed = np.stack([band(mixed[:, c], 26, None) for c in (0, 1)], 1)
mixed = np.tanh(mixed * 1.05)
fade = np.minimum(np.clip(T / 0.15, 0, 1), np.clip((LONG - T) / 0.9, 0, 1))[:, None]
mixed *= fade
wavfile.write(sys.argv[2], SR, (mixed / max(np.abs(mixed).max(), 1e-6) * 0.92 * 32767).astype(np.int16))
print(f'{LONG:.1f} s, {len(told["sounds"])} sounds heard')
