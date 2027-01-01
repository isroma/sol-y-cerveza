# How natural is the phrasing: speech rate, and silences inside sentences (from the recogniser's words and the sound level).
import sys, re, numpy as np, soundfile as sf


def segs(w, gap=0.12, th=0.012):
    a, sr = sf.read(w)
    a = a.mean(1) if a.ndim > 1 else a
    a = a / np.abs(a).max() * 0.6
    h = int(0.01 * sr)
    r = np.sqrt((a[: len(a) // h * h].reshape(-1, h) ** 2).mean(1))
    on = r > th
    o = []
    s = None
    q = 0
    for i, x in enumerate(on):
        if x:
            if s is None:
                s = i
            q = 0
        elif s is not None:
            q += 1
            if q > gap * 100:
                o.append((s / 100, (i - q) / 100))
                s = None
    if s is not None:
        o.append((s / 100, len(on) / 100))
    return [x for x in o if x[1] - x[0] > 0.05]


if __name__ == "__main__":
    for w in sys.argv[1:]:
        g = segs(w)
        print(w, "parts", len(g), "speech %.1f s" % sum(b - a for a, b in g), " ".join("%.2f-%.2f" % x for x in g))
