import numpy as np, soundfile as sf, sys, json
from concurrent.futures import ProcessPoolExecutor as P


def an(n):
    a, sr = sf.read(f"audio/s/{n}.wav")
    m = a.mean(1) if a.ndim > 1 else a
    h = 441
    k = len(m) // h
    r = np.sqrt((m[: k * h].reshape(k, h) ** 2).mean(1) + 1e-12)
    db = 20 * np.log10(r)
    on = []
    for i in range(3, k - 3):
        if db[i + 1] > -48 and db[i + 1] - db[i - 2 : i].min() > 14 and (not on or i - on[-1] > 12):
            on.append(i)
    o = []
    for j, i in enumerate(on):
        e = on[j + 1] if j + 1 < len(on) else k
        s = m[(i + 6) * h : (i + 6) * h + 8192]
        f = 0
        if len(s) == 8192:
            S = np.fft.rfft(s * np.hanning(8192), 32768)
            c = np.fft.irfft(abs(S) ** 2)[:8192]
            lo, hi = int(sr / 1000), int(sr / 60)
            q = lo + c[lo:hi].argmax()
            f = sr / q
        o.append(
            (
                round(i * 0.01, 2),
                round((e - i) * 0.01, 2),
                round(float(db[i : i + 8].max()), 1),
                round(69 + 12 * np.log2(f / 440), 2) if f else 0,
            )
        )
    return n, o


if __name__ == "__main__":
    R = dict(P().map(an, ["guitar", "claps1", "claps3", "shaker", "tamb", "kick", "toms", "sticks", "snare"]))
    json.dump(R, open("audio/slices.json", "w"))
    for n, o in R.items():
        print(n, len(o), o[: (110 if n == "guitar" else 14)])
