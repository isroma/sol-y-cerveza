# pick.py <script.txt> <take>...   (each take needs its .wav and, from listen, its .txt)
# For each line of each take: what was heard, when, silences inside it, and where the pitch ends (semitones from the line's own middle; clearly negative = it sounds finished).
import re, sys, json, unicodedata, numpy as np, soundfile as sf
from multiprocessing import Pool
from pauses import segs

L = [l for l in open(sys.argv[1]).read().splitlines() if l]
nz = lambda s: re.sub(
    r"[^a-z0-9 ]", "", unicodedata.normalize("NFD", s.lower()).encode("ascii", "ignore").decode()
).split()


def f0(a, sr):
    n = int(0.04 * sr)
    h = int(0.01 * sr)
    o = []
    for i in range(0, len(a) - n, h):
        x = a[i : i + n] * np.hanning(n)
        c = np.fft.irfft(abs(np.fft.rfft(x, 2 * n)) ** 2)[:n]
        lo, hi = int(sr / 300), int(sr / 65)
        k = lo + c[lo:hi].argmax()
        if np.sqrt((x**2).mean()) > 0.006 and c[k] > 0.5 * c[0]:
            o.append((i / sr, sr / k))
    return o


def one(t):
    import difflib

    a, sr = sf.read(t + ".wav")
    W = [
        (nz(m[0]), float(m[1]), float(m[2]))
        for m in re.findall(r"([^\[\]]+)\[([\d.]+)-([\d.]+) c[\d.]+\]", open(t + ".txt").read().split("\n", 1)[1])
    ]
    W = [(w[0], s, e) for w, s, e in W if w]
    T = [(w, i) for i, l in enumerate(L) for w in nz(l)]
    sm = difflib.SequenceMatcher(None, [w for w, _ in T], [w for w, _, _ in W], autojunk=False)
    mt = {}
    for b in sm.get_matching_blocks():
        for k in range(b.size):
            mt[b.a + k] = b.b + k
    S = segs(t + ".wav", 0.1, 0.012)
    out = []
    for i, l in enumerate(L):
        ix = [mt[k] for k, (w, j) in enumerate(T) if j == i and k in mt]
        if not ix:
            out.append(None)
            continue
        s, e = W[min(ix)][1], W[max(ix)][2]
        G = [g for g in S if g[1] > s + 0.12 and g[0] < e - 0.06]
        if not G:
            out.append(None)
            continue
        s, e = G[0][0], G[-1][1]
        F = f0(a[int(s * sr) : int(e * sr)], sr) or [(0, 100)]
        m = np.median([q for _, q in F])
        st = [(x, 12 * np.log2(q / m)) for x, q in F]
        z = st[-1][0]
        end = np.median([q for x, q in st if x > z - 0.12])
        pre = np.median([q for x, q in st if z - 0.45 < x < z - 0.2] or [0])
        out.append(
            (
                round(s, 2),
                round(e, 2),
                len(ix),
                len(nz(l)),
                [round(h[0] - g[1], 2) for g, h in zip(G, G[1:])],
                round(end, 1),
                round(end - pre, 1),
                " ".join(w for w, _, _ in W[min(ix) : max(ix) + 1]),
            )
        )
    return t, out


if __name__ == "__main__":
    with Pool(6) as p:
        R = p.map(one, sys.argv[2:])
    for i, l in enumerate(L):
        print("\n##", i, l)
        for t, o in R:
            x = o[i]
            print(
                "  ",
                t,
                x and "%.2f-%.2f (%.2fs) %d/%d gaps %s end %+.1f fall %+.1f | %s" % (x[0], x[1], x[1] - x[0], *x[2:]),
            )
