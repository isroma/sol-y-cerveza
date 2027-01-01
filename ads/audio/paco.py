"""Original score, effects and voice for the stop-motion ad. Notes are played on the
GarageBand/Logic instrument samples installed on this Mac. Bars of 2.375 s hang on the
phone's arrival (16.5 s) and the title (37 s)."""

import numpy as np, soundfile as sf, json, glob, re, os, sys
from scipy.signal import butter, sosfilt, resample_poly, fftconvolve

SR = 44100
LEN = 544 / 12  # at(): a moment of the long cut, in the film
N = int(SR * LEN)
rng = np.random.default_rng(4)
G = "/Library/Application Support/GarageBand/Instrument Library/Sampler/Sampler Files/"
SL = json.load(open("audio/slices.json"))
_c = {}


def wav(p):
    if p not in _c:
        a, sr = sf.read(p, always_2d=True)
        a = a if a.shape[1] == 2 else np.repeat(a[:, :1], 2, 1)
        _c[p] = a if sr == SR else resample_poly(a, SR, sr, axis=0)
    return _c[p]


def sl(n, i, d=None):
    s, l, _, _ = SL[n][i]
    a = wav(f"audio/s/{n}.wav")
    return a[int((s - 0.004) * SR) : int((s + min(d or l, l) - 0.02) * SR)].copy()


def fade(a, i=0.002, o=0.04):
    a = a.copy()
    k = min(len(a), int(i * SR))
    q = min(len(a), int(o * SR))
    a[:k] *= np.linspace(0, 1, k)[:, None]
    a[-q:] *= np.linspace(1, 0, q)[:, None]
    return a


def pitch(a, st):
    r = 2 ** (st / 12)
    x = np.arange(0, len(a) - 1, r)
    i = x.astype(int)
    f = (x - i)[:, None]
    return a[i] * (1 - f) + a[i + 1] * f


def filt(a, kind, f, o=2):
    return sosfilt(butter(o, f, kind, fs=SR, output="sos"), a, axis=0)


class Bus:
    def __init__(s):
        s.b = np.zeros((N, 2))

    def add(s, a, t, g=1, pan=0):
        i = int(t * SR)
        if i < 0:
            a = a[-i:]
            i = 0
        a = a[: N - i]
        s.b[i : i + len(a)] += a * g * np.array([min(1, 1 - pan), min(1, 1 + pan)])


gtr, bas, cla, brs, per, fx, vo = [Bus() for _ in range(7)]
# --- instruments
GN = [
    (i, round(float(p)))
    for i, (t, l, d, p) in enumerate(SL["guitar"])
    if 20 <= i < 74 and 38 < p < 80 and abs(p - round(p)) < 0.12
]


def guitar(m, d, g=1):
    i, p = min(GN, key=lambda q: (abs(q[1] - m), rng.random()))
    a = pitch(sl("guitar", i, min(5, d * 1.6 + 0.2)), m - p)
    a = a[: int(d * SR)]
    return fade(a, 0.001, min(0.12, d * 0.4)) * g


CH = dict(
    A=[45, 52, 57, 61, 64],
    Fm=[42, 49, 54, 57, 61],
    D=[50, 57, 62, 66],
    E=[40, 47, 52, 56, 59, 64],
    Am=[45, 52, 57, 60, 64],
    G=[43, 47, 50, 55, 59],
    F=[41, 48, 53, 57, 60],
    Bm=[47, 54, 59, 62, 66],
)


def strum(c, t, d, g, up=False):
    n = CH[c][::-1] if up else CH[c]
    if up:
        n = n[:4]
    for k, m in enumerate(n):
        gtr.add(
            guitar(m, d), t + k * 0.011 + rng.normal(0, 0.002), g * (0.9 if k else 1) * rng.uniform(0.85, 1.05), -0.18
        )


NM = {n: i for i, n in enumerate("C C# D D# E F F# G G# A A# B".split())}


def bank(d):
    o = []
    for p in glob.glob(G + d + "/*.wav"):
        q = re.search(r"_([A-G]#?)(-?\d)\.wav$", p)
        o.append((12 * (int(q[2]) + 1) + NM[q[1]], p)) if q else 0
    return o


BK = {
    k: bank(v)
    for k, v in dict(
        cs="Clarinet Solo/Clarinet_stac_mp1",
        cl="Clarinet Solo/Clarinet-L_pA_sus_mf",
        ts="Tuba Solo/Tuba_stac_mf1",
        tl="Tuba Solo/Tuba-L_nA_sus_mf",
        ps="Trumpets/Trumpets_stac_mf1",
        pl="Trumpets/Trumpets_nA_sus_mf",
        bs="Trombones/Trombones_stac_mf1",
        fs="Flute Solo/Flute_stac_mp1",
        fl="Flute Solo/Flute_LV_na_sus_mf",
    ).items()
}
LV = {}


def inst(k, m, d, bend=0):
    n, p = min(BK[k], key=lambda q: abs(q[0] - m))
    a = wav(p)
    if p not in LV:
        e = np.abs(a).max(1)
        LV[p] = (np.argmax(e > 0.08 * e.max()), np.sqrt((a[:SR] ** 2).mean()) + 1e-9)
    s, l = LV[p]
    a = pitch(a[max(0, s - 200) :][: int((d * 1.3 + 0.4) * SR)], m - n)[: int(d * SR)]
    if bend:
        x = np.cumsum(2 ** (bend * np.linspace(0, 1, len(a)) ** 2 / 12))
        x = x[x < len(a) - 1]
        i = x.astype(int)
        a = a[i]
    return fade(a, 0.004, min(0.09, d * 0.35)) / l * 0.09


def mel(bus, k, notes, t, g, pan=0.15, lk=None):
    for b, m, d in notes:
        bus.add(
            inst(lk if (lk and d > 0.3) else k, m, d), t + b + rng.normal(0, 0.006), g * rng.uniform(0.88, 1.06), pan
        )


BS = []


def yin(a):
    s = a[4000 : 4000 + 16384].mean(1)
    if len(s) < 16384:
        return 0
    S = np.fft.rfft(s * np.hanning(16384), 65536)
    c = np.fft.irfft(abs(S) ** 2)[:16384]
    q = int(SR / 220) + c[int(SR / 220) : int(SR / 30)].argmax()
    return 69 + 12 * np.log2(SR / q / 440)


for p in sorted(glob.glob(G + "Upright Jazz Bass/KONTBSTR*")) + sorted(glob.glob(G + "Upright Jazz Bass/*")):
    try:
        a = wav(p)
    except Exception:
        continue
    if len(a) < SR * 0.8:
        continue
    y = yin(a)
    if 27 < y < 56 and abs(y - round(y)) < 0.2:
        BS.append((round(y), p))
print("bass notes", sorted({b for b, _ in BS}))


def bass(m, d):
    n, p = min(BS, key=lambda q: abs(q[0] - m))
    a = wav(p)
    e = np.abs(a).max(1)
    s = np.argmax(e > 0.1 * e.max())
    a = pitch(a[max(0, s - 100) :][: int((d * 1.5 + 0.3) * SR)], m - n)[: int(d * SR)]
    return fade(a, 0.002, min(0.1, d * 0.4)) / (np.sqrt((a**2).mean()) + 1e-9) * 0.1


def clap(t, g, n=2):
    for k in range(n):
        a = sl("claps1" if k % 2 else "claps3", int(rng.integers(1, 30)))
        per.add(
            fade(filt(a, "highpass", 500), 0.001, 0.05) * 3,
            t + rng.normal(0, 0.006),
            g * rng.uniform(0.8, 1.1),
            rng.uniform(-0.5, 0.5),
        )


def cajon(t, g, hi=False):
    if hi:
        per.add(
            fade(filt(sl("snare", 13 + int(rng.integers(0, 2)), 0.14), "bandpass", [180, 4500]), 0.001, 0.08) * 1.6,
            t,
            g,
            0.1,
        )
    else:
        per.add(fade(filt(sl("toms", 2, 0.3), "lowpass", 900), 0.001, 0.15) * 2.2, t, g)
        per.add(fade(filt(sl("kick", 0, 0.2), "lowpass", 140), 0.001, 0.1) * 0.5, t, g)


def shk(t, g):
    per.add(fade(sl("shaker", 5, 0.13), 0.004, 0.05) * 3.2, t + rng.normal(0, 0.003), g * rng.uniform(0.75, 1.1), 0.35)


BAR = 2.375
X = BAR / 16
T0 = 16.5
bt = lambda b, s=0: T0 + b * BAR + s * X - (11 * BAR / 8 if b >= 10 else 0)  # the bill scene is eleven eighths shorter


def groove(b, c, g=1, full=True):
    t = bt(b)
    R = {"A": 33, "Fm": 30, "D": 38, "E": 28, "Am": 33, "G": 31, "F": 29, "Bm": 35}[c]
    for s, d, q, u in (
        (0, 3, 1, 0),
        (3, 2.6, 0.7, 1),
        (6, 2, 0.85, 0),
        (8, 1.6, 0.55, 0),
        (10, 1, 0.5, 1),
        (11, 3, 0.8, 0),
        (14, 2, 0.6, 1),
    ):
        strum(c, t + s * X, d * X, 0.17 * g * q, u)
    for s, m, d in (
        (0, R, 3),
        (3, R, 2.5),
        (6, R + 7, 2),
        (8, R, 3),
        (11, R + 7, 2.5),
        (14, R + 12 if R < 33 else R + 5, 2),
    ):
        bas.add(bass(m, d * X), t + s * X, 0.95 * g)
    for s in (0, 6, 8):
        cajon(t + s * X, 0.42 * g)
    for s in (4, 12):
        cajon(t + s * X, 0.5 * g, True)
    for s in range(16):
        shk(t + s * X, (0.5 if s % 4 == 2 else 0.28) * g)
    if full:
        for s, q in ((4, 1), (6, 0.5), (7, 0.45), (12, 1), (14, 0.55), (15, 0.35)):
            clap(t + s * X, 0.4 * q * g, 3 if q == 1 else 1)


GONE = (397, 406, 407, 410, 411, 422, 423, 431, 432, *range(450, 480))  # frames taken out of the bill scene
fr = lambda f: (f - sum(g < f for g in GONE)) / 12
# --- 0-8.6 s: they arrive and sit down in the sun
for k, c in zip((-7, -6, -5, -4), "ADAE"):
    groove(k, c, 0.8 if k < -5 else 1, k >= -5)
mel(cla, "cs", [(0, 69, 0.14), (0.15, 71, 0.14), (0.3, 73, 0.14), (0.45, 76, 0.35)], 0.12, 0.5, 0.2, "cl")
mel(cla, "cs", [(0, 83, 0.14), (0.15, 80, 0.14), (0.3, 81, 0.45)], fr(47), 0.6, 0.2, "cl")
mel(brs, "ps", [(0, 73, 0.16), (0.15, 76, 0.16), (0.3, 81, 0.3)], fr(47), 0.16, -0.3)
CUT0 = fr(103)
for b_ in (gtr, bas, per, cla, brs):
    z = int(CUT0 * SR)
    w = int(0.25 * SR)
    b_.b[z - w : z] *= np.linspace(1, 0, w)[:, None]
    b_.b[z:] = 0
# --- 8.6-12.5 s: shade, and three heads turning
brs.add(inst("tl", 40, 0.55), fr(107), 0.34)
brs.add(inst("tl", 39, 0.55), fr(114), 0.32)
for k, f in enumerate((124, 129, 134)):
    bas.add(bass(33 - k, 0.3), fr(f), 0.8)
    per.add(fade(sl("sticks", 3), 0.001, 0.08), fr(f), 0.16, (-0.4, 0, 0.3)[k])
brs.add(inst("tl", 38, 0.95, bend=-2), fr(143), 0.36)
q8 = BAR / 8


def tiptoe(t0, n, g=1):
    for k in range(n):
        m = (45, None, 44, None, 45, None, 40, None)[k % 8]
        t = t0 + k * q8
        if m:
            bas.add(bass(m - 12, q8 * 1.1), t, g)
            per.add(fade(sl("sticks", 3), 0.001, 0.08), t, 0.10 * g, 0.2)
        else:
            clap(t, 0.20 * g, 1)
            [
                gtr.add(guitar({0: x, 1: x - 1, 2: x, 3: y}[(k // 2) % 4], 0.16), t, 0.16 * g, 0.25)
                for x, y in ((57, 52), (60, 56))
            ]


tiptoe(fr(151), 12, 0.85)
mel(cla, "cs", [(0, 72, 0.13), (q8 / 2, 71, 0.13), (q8, 72, 0.13)], fr(151) + 6 * q8, 0.36, 0.2)
# --- 16.5-23.6 s: the app; to 28.4 s: sun again
for b, c in enumerate(["A", "Fm", "D", "A", "D", "A", "Fm"]):
    groove(b, c, 0.8 if b < 1 else 1, b >= 1)
for i in range(8):
    gtr.add(guitar([57, 61, 64, 66, 69, 73, 76, 78][i], 0.5), fr(246) + i * 0.24, 0.13 + 0.012 * i, 0.3)
mel(cla, "cs", [(0, 83, 0.3), (0.3, 80, 0.14), (0.45, 78, 0.14), (0.6, 76, 0.35)], fr(270), 0.6, 0.2, "cl")
mel(cla, "cs", [(0, 76, 0.28), (0.3, 73, 0.14), (0.45, 76, 0.14), (0.6, 81, 0.5)], bt(3), 0.6, 0.2, "cl")
mel(brs, "ps", [(0, 69, 0.16), (0.3, 73, 0.16), (0.6, 76, 0.3)], bt(3), 0.16, -0.3)
mel(cla, "cs", [(0, 74, 0.14), (0.15, 78, 0.14), (0.3, 81, 0.14), (0.45, 86, 0.4)], fr(317), 0.55, 0.2, "cl")
mel(cla, "cs", [(0, 81, 0.14), (0.15, 78, 0.14), (0.3, 76, 0.14), (0.45, 73, 0.35)], fr(339), 0.5, 0.2, "cl")
mel(cla, "cs", [(0, 76, 0.14), (0.15, 81, 0.14), (0.3, 85, 0.4)], fr(388), 0.55, 0.2, "cl")
mel(brs, "ps", [(0, 69, 0.16), (0.15, 73, 0.16), (0.3, 76, 0.3)], fr(391), 0.15, -0.3)
z = int((bt(7) - 0.02) * SR)
w = int(0.1 * SR)
for b_ in (gtr, bas, per, cla, brs):
    b_.b[z - w : z] *= np.linspace(1, 0, w)[:, None]
    b_.b[z:] = 0
tiptoe(bt(7) + 2 * q8, 10)
mel(cla, "cs", [(0, 69, 0.13), (q8 / 2, 68, 0.13), (q8, 69, 0.13)], fr(424), 0.42, 0.2)
brs.add(inst("tl", 38, 0.5, bend=-2), fr(439), 0.34)
brs.add(inst("tl", 33, 0.5, bend=-1), fr(445), 0.36)
# --- 39.4 s: the sun reaches the wall, the logo builds
for b, c in ((10, "A"), (11, "D")):
    groove(b, c, 1.0)
strum("E", bt(11, 8), 4 * X, 0.24)
strum("E", bt(11, 12), 3 * X, 0.24, True)
F = [
    (0, 76, 0.42),
    (0.445, 73, 0.14),
    (0.594, 76, 0.28),
    (0.89, 81, 0.55),
    (1.485, 80, 0.14),
    (1.63, 78, 0.14),
    (1.78, 76, 0.5),
    (2.375, 78, 0.42),
    (2.82, 74, 0.14),
    (2.97, 78, 0.28),
    (3.26, 83, 0.28),
    (3.56, 80, 0.28),
    (3.86, 83, 0.28),
    (4.16, 80, 0.28),
    (4.45, 83, 0.24),
]
T8 = bt(10)
mel(cla, "cs", F, T8, 0.6, 0.2, "cl")
mel(cla, "fs", [(a, m + 12 if m < 80 else m, d) for a, m, d in F], T8, 0.28, -0.2, "fl")
mel(brs, "ps", [(a, m - 12, d) for a, m, d in F], T8, 0.20, -0.3, "pl")
E0 = bt(12)
strum("A", E0, 3.2, 0.36)
bas.add(bass(33, 2.8), E0, 1.2)
for k, m in enumerate((69, 73, 76, 81)):
    gtr.add(
        guitar(m, 1.6), E0 + 1.19 + k * 0.297, 0.22 - 0.02 * k, 0.2
    )  # a last little answer while the address stays up
mel(cla, "cs", [(0, 76, 0.14), (0.15, 78, 0.14), (0.3, 81, 0.5)], E0 + 2.08, 0.34, 0.2, "cl")
if 1:
    0
    cajon(E0, 0.7)
    clap(E0, 0.6, 4)
    mel(brs, "pl", [(0, 69, 0.7), (0, 73, 0.7), (0, 76, 0.7)], E0, 0.2, -0.2)
    mel(cla, "cl", [(0, 81, 0.8)], E0, 0.6, 0.2)
    brs.add(inst("ts", 33, 0.4), E0, 0.7)


# --- effects
def tone(fs, d, dec, a=None):
    t = np.arange(int(d * SR)) / SR
    y = sum(
        (a[i] if a else 1 / (i + 1)) * np.sin(2 * np.pi * f * t) * np.exp(-t * dec * (1 + 0.35 * i))
        for i, f in enumerate(fs)
    )
    return np.stack([y, y], 1)


def noise(d, lo, hi, env):
    y = rng.normal(0, 1, (int(d * SR), 2))
    y = filt(y, "bandpass", [lo, hi])
    return y * env(np.linspace(0, 1, len(y)))[:, None]


def boing(t, f0, f1, g=0.12, d=0.24):
    x = np.arange(int(d * SR)) / SR
    k = x / d
    y = np.sin(2 * np.pi * np.cumsum(f0 + (f1 - f0) * k**0.6) / SR) * np.sin(np.pi * k) ** 0.7 * np.exp(-1.2 * k)
    fx.add(np.stack([y, y], 1), t, g)


def tap(t, g=0.5, p=0):
    fx.add(fade(pitch(filt(sl("toms", 5, 0.3), "lowpass", 2500), 5 + p), 0.001, 0.1) * 2, t, g)
    fx.add(fade(sl("sticks", 2), 0.001, 0.05), t, g * 0.35)


def clink(t, g=0.12, f=2350):
    for k in range(2):
        fx.add(
            tone([f * (1 + 0.09 * k) * r for r in (1, 1.58, 2.31, 3.07, 4.2)], 0.9, 7, [1, 0.6, 0.45, 0.3, 0.2]),
            t + k * 0.045,
            g,
            (-0.3, 0.3)[k],
        )


def whoosh(t, d=0.5, g=0.1, lo=300, hi=2600):
    fx.add(noise(d, lo, hi, lambda k: np.sin(np.pi * k) ** 2), t, g)


def chirp(t, g=0.012, p=0):
    for k in range(int(rng.integers(2, 5))):
        x = np.arange(int(0.055 * SR)) / SR
        y = np.sin(2 * np.pi * (4300 * x + 9000 * x**2 * (1 if k % 2 else -1) * 3)) * np.sin(np.pi * x / 0.055) ** 2
        fx.add(np.stack([y, y], 1), t + k * 0.085, g, p)


for t, p in ((0.5, 0.6), (2.6, -0.6), (5.0, 0.5), (7.4, -0.4), (24.3, 0.5), (27.6, -0.5), (38.8, -0.6), (43.0, 0.6)):
    chirp(t, 0.014, p)
fx.add(noise(8.5, 250, 900, lambda k: np.minimum(1, 8 * np.minimum(k, 1 - k))), 0, 0.006)
for i in range(4):  # the group hops in
    for h in range(4):
        a = i * 2 + h * 6 - 2
        boing(max(0, fr(a)), 300 + 40 * i, 560 + 50 * i, 0.045, 0.2)
        tap(fr(a + 4), 0.26, 2 + i)
boing(fr(46), 380, 820, 0.09)
tap(fr(49), 0.4)
for i in range(4):
    tap(fr(57 + i), 0.42, i)
[
    fx.add(
        tone([520 + 24 * (k % 3), 1240 + 40 * (k % 2)], 0.16, 16, [1, 0.35]),
        fr(102) + k * 0.17,
        0.018 * (1 - k / 16),
        -0.4 + k * 0.07,
    )
    for k in range(13)
]
whoosh(fr(104), 1.5, 0.09, 150, 900)
fx.add(noise(3.4, 250, 700, lambda k: np.sin(np.pi * k)), fr(108), 0.05)
for k in range(11):
    fx.add(fade(sl("sticks", 1 + k % 6), 0.001, 0.05), fr(138.5) + k * 0.045, 0.13 * (1 - 0.04 * k), 0.5)  # the stork
for k in range(40):
    fx.add(fade(sl("sticks", 9), 0.001, 0.03), fr(152) + k * 0.052 + (0.35 if k >= 20 else 0), 0.028, 0.1)  # teeth
fx.add(fade(filt(sl("kick", 2, 0.6), "lowpass", 200), 0.001, 0.3) * 1.3, fr(198), 0.9)
fx.add(fade(pitch(sl("toms", 8, 0.9), -7), 0.001, 0.4) * 2.4, fr(198), 0.7)
whoosh(fr(196), 0.25, 0.14)
for k, f in enumerate((880, 1108.7, 1318.5)):
    fx.add(tone([f, f * 2, f * 3], 1.2, 4, [1, 0.3, 0.1]), fr(202) + k * 0.07, 0.05, (-0.2, 0, 0.2)[k])
boing(fr(226), 380, 700, 0.06, 0.18)
tap(fr(229), 0.25, 3)
geo = json.load(open("app/slider.json"))
for p, q in zip(geo, geo[1:]):
    if p["m"] != q["m"]:
        fx.add(fade(pitch(sl("sticks", 4), 6 + (q["m"] - 600) / 60), 0.001, 0.03), fr(q["f"]), 0.14, 0.2)
for k, h in enumerate((1318.5, 1661.2, 1975.5)):
    fx.add(tone([h, h * 2, h * 3], 1.0, 5, [1, 0.3, 0.1]), fr(269) + k * 0.08, 0.05, (-0.2, 0, 0.2)[k])
whoosh(fr(316.5), 0.35, 0.07, 400, 2400)
boing(fr(319), 330, 620, 0.06, 0.22)
[tap(fr(a), 0.14, 3) for a in range(320, 331, 2)]
whoosh(fr(332), 0.35, 0.06, 500, 2600)
tap(fr(342), 0.35, 5)  # Paco gets the phone
fx.add(fade(filt(sl("kick", 2, 0.6), "lowpass", 200), 0.001, 0.3) * 1.1, fr(352), 0.6)
whoosh(fr(350.5), 0.25, 0.11)
for a in (362, 366):
    boing(fr(a), 330, 720, 0.07, 0.2)
    tap(fr(a + 4), 0.35, 2)
for a in (364, 368, 370):
    fx.add(fade(pitch(sl("sticks", 4), 8), 0.001, 0.03), fr(a), 0.22, 0.1)
for q_, h in enumerate((1975.5, 1318.5)):
    fx.add(tone([h, h * 2, h * 3], 0.9, 6, [1, 0.3, 0.1]), fr(385) + q_ * 0.08, 0.05, 0.2)
fx.add(noise(0.5, 900, 5000, lambda k: np.sin(np.pi * k) ** 1.5 * (1 - 0.5 * k)), fr(399), 0.07)
clink(fr(404.5), 0.05, 3300)
tap(fr(405), 0.5, 5)
for a in (416, 433):
    fx.add(noise(0.42, 900, 5000, lambda k: np.sin(np.pi * k) ** 1.5), fr(a), 0.07)
    clink(fr(a + 5), 0.05, 3300)
    tap(fr(a + 5), 0.4, 5)  # pushed away, pushed back
for k, f in enumerate((425, 427, 429)):
    per.add(fade(sl("sticks", 3), 0.001, 0.08), fr(f), 0.16, (-0.4, -0.2, 0)[k])
whoosh(fr(481), 1.4, 0.07, 250, 2200)
tap(fr(485), 0.6, -3)
boing(fr(497), 500, 240, 0.07, 0.2)
clink(fr(499), 0.07, 1900)
tap(fr(500), 0.5, 4)
for i in range(5):
    fx.add(
        tone([[880, 1108.7, 1318.5, 1760, 2217.5][i], 2 * [880, 1108.7, 1318.5, 1760, 2217.5][i]], 0.5, 9, [1, 0.25]),
        fr(502 + i),
        0.045,
        -0.3,
    )
for i in range(11):
    tap(fr(508 + i), 0.34, [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17][i] - 4)
tap(fr(538), 0.4, 8)
# --- voice: one take, cut at its own breaths and laid on the picture
v = filt(wav("voice/narration.wav") * 1.0, "highpass", 75)
v = v * (0.075 / np.sqrt((v[np.abs(v).max(1) > 0.02] ** 2).mean()))
CUT = json.load(open("cut.json"))  # whole sentences from one take, see lines.py
for a, b, t in CUT:
    s = v[int(a * SR) : int(b * SR)]
    vo.add(fade(s, 0.012, 0.05) * (0.075 / np.sqrt((s**2).mean())) ** 0.5, t)
json.dump([(t, t + b - a) for a, b, t in CUT], open("audio/vo_times.json", "w"))


def comp(x, th, ra, at=0.005, re=0.12):
    e = np.abs(x).max(1)
    h = 64
    e = e[: len(e) // h * h].reshape(-1, h).max(1)
    y = np.empty_like(e)
    c = 0
    ka, kr = np.exp(-h / SR / at), np.exp(-h / SR / re)
    for i, q in enumerate(e):
        k = ka if q > c else kr
        c = k * c + (1 - k) * q
        y[i] = c
    g = np.where(y > th, (np.maximum(y, 1e-9) / th) ** (1 / ra - 1), 1)
    return x * np.interp(np.arange(len(x)), np.arange(len(g)) * h, g)[:, None], y


vv, _ = comp(vo.b, 0.12, 2.6)
pres = filt(vv, "highpass", 3200)
vv = vv + 0.18 * pres
vv /= np.abs(vv).max()
vv *= 0.8
ir = rng.normal(0, 1, (int(0.9 * SR), 2)) * np.exp(-np.arange(int(0.9 * SR)) / SR * 7)[:, None]
ir = filt(filt(ir, "highpass", 300), "lowpass", 5500)
ir /= np.sqrt((ir**2).sum(0))
rev = lambda x: np.stack([fftconvolve(x[:, c], ir[:, c])[:N] for c in (0, 1)], 1)


def norm(b, r):
    m = np.sqrt((b[np.abs(b).max(1) > 1e-3] ** 2).mean())
    return b * r / m


music = norm(gtr.b, 0.050) + norm(bas.b, 0.062) + norm(cla.b, 0.052) + norm(brs.b, 0.034) + norm(per.b, 0.045)
music *= np.interp(np.arange(N) / SR, [0, T8 - 0.08, T8 + 0.02, E0 - 0.12, E0], [1, 1, 0.8, 0.8, 1.05])[:, None]
music += 0.16 * rev(music)
_, env = comp(vo.b, 0.1, 2, 0.03, 0.35)
duck = 1 - 0.62 * np.clip(np.interp(np.arange(N), np.arange(len(env)) * 64, env) / 0.09, 0, 1)
FX = fx.b + 0.12 * rev(fx.b)
mix = music * duck[:, None] * 1.25 + FX * (1 - 0.25 * (1 - duck[:, None]) / 0.58) * 0.95 + vv * 0.92 + 0.035 * rev(vv)
mix *= min(1, 0.97 / np.abs(mix).max())
k = int(0.9 * SR)
mix[-k:] *= np.linspace(1, 0, k)[:, None] ** 1.5
for n, b in (("mix", mix), ("voice", vv), ("music", music), ("fx", FX)):
    sf.write(f"audio/{n}.wav", np.clip(b / max(1, np.abs(b).max() / 0.98) if n == "mix" else b, -1, 1), SR)
r = lambda x, a, b: 20 * np.log10(np.sqrt((x[int(a * SR) : int(b * SR)] ** 2).mean()) + 1e-9)
for a, b, t in CUT:
    print(
        "%.2f vo %.1f music %.1f fx %.1f"
        % (t, r(vv, t, t + b - a), r(music * duck[:, None] * 1.25, t, t + b - a), r(FX, t, t + b - a))
    )
print("peak", np.abs(mix).max())
