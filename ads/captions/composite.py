# Lays the paper captions, a touch of flicker, vignette and grain on each rendered frame.
import json, sys, os, numpy as np
from PIL import Image
from multiprocessing import Pool

C = json.load(open("caps/caps.json"))
src = sys.argv[1]
dst = sys.argv[2]
os.makedirs(dst, exist_ok=True)
Y, X = np.mgrid[0:1920, 0:1080]
V = (1 - 0.17 * np.clip(np.hypot((X - 540) / 760, (Y - 960) / 1250) - 0.45, 0, 1) ** 1.5)[..., None].astype("f4")


def one(f):
    im = Image.open(f"{src}/{f:04d}.png").convert("RGB")
    im = im.resize((1080, 1920), Image.LANCZOS) if im.size[0] != 1080 else im
    r = np.random.default_rng(f)
    a = np.asarray(im).astype("f4") * V * (1 + r.normal(0, 0.006))
    im = Image.fromarray(a.clip(0, 255).astype("uint8"))
    t = f / 12
    for c in C:
        if not c["a"] <= t + 1e-6 < c["z"]:
            continue
        k = round((t - c["a"]) * 12)
        e = round((c["z"] - t) * 12)
        p = Image.open(f"caps/{c['n']}_{(f // 3) % 2}.png")
        dx = c["dir"] * {0: 620, 1: 150, 2: -28}.get(k, 0) + (
            c["dir"] * {1: 500, 2: 90}.get(e, 0) if c["z"] < 90 else 0
        )
        im.paste(p, (0, int(c["y"]) + {0: 26, 1: 8, 2: -3}.get(k, 0)), p) if c.get("end") else None
        if c.get("end"):
            continue
        im.paste(p, (int(dx + r.integers(-1, 2)), int(c["y"] + r.integers(-1, 2))), p)
    a = np.asarray(im).astype("f4") + r.normal(0, 2.0, (1920, 1080, 1))
    Image.fromarray(a.clip(0, 255).astype("uint8")).save(f"{dst}/{f:04d}.jpg", quality=96, subsampling=0)


if __name__ == "__main__":
    F = [int(x[:4]) for x in sorted(os.listdir(src)) if x.endswith(".png")]
    with Pool(5) as p:
        p.map(one, F, chunksize=8)
