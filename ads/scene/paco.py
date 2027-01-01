"""The Paco ad, shot by shot, at 12 frames a second.

    Blender -b --factory-startup -P paco.py -- <folder> <scale %> <samples> <frame | from:to[:step]>...

Run it from ads/out. Frames already in "frames" are kept: delete one to render it again."""

import sys, os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import json, math, random, bpy
from mathutils import Vector
from scene import *

cl = lambda v, a=0, b=1: max(a, min(b, v))
es = lambda k: (lambda k: k * k * (3 - 2 * k))(cl(k))
mx = lambda a, b, k: a + (b - a) * k


def seg(f, a, b):
    return cl((f - a) / (b - a)) if b != a else float(f >= a)


def keys(f, ks):
    """Pose keys [(frame, {params})]: numbers ease between keys, the rest hold."""
    cur = dict(ks[0][1])
    for (fa, _), (fb, kb) in zip(ks, ks[1:]):
        if f >= fb:
            cur.update(kb)
            continue
        k = es((f - fa) / (fb - fa))
        for n, v in kb.items():
            u = cur.get(n, Cana.D[n])
            if isinstance(v, tuple):
                cur[n] = tuple(mx(p, q, k) for p, q in zip(u, v))
            elif isinstance(v, (int, float)):
                cur[n] = mx(u, v, k)
        break
    return cur


def hop(f, a, b, p0, p1, h, q):
    """One hop: crouch 2 frames before a, fly a..b, squash on landing."""
    if f < a - 2 or f > b + 3:
        return
    k = seg(f, a, b)
    if f < a:
        q["sq"] = 0.8 if f == a - 1 else 0.9
    elif f <= b:
        q.update(x=mx(p0[0], p1[0], k), y=mx(p0[1], p1[1], k), z=mx(p0[2], p1[2], k) + 4 * h * k * (1 - k))
        q["sq"] = 1.14 if 0 < k < 1 else 1
        q["foot"] = 1 if 0 < k < 1 else 0
        q["lean"] = (0.16 if p1[0] > p0[0] else -0.16) * (1 - 2 * k)
        up = 0.75 if 0 < k < 1 else 0.3
        q["al"] = (-0.5, -0.06, up)
        q["ar"] = (0.5, -0.06, up)
    else:
        q["sq"] = {1: 0.78, 2: 1.07, 3: 0.97}[f - b]


def blink(f, q, *at):
    for a in at:
        if f in (a, a + 1):
            q["lid"] = 1.0


CLOSED = dict(lid=1.0)


def mixhex(a, b, k):
    return "#" + "".join("%02X" % round(mx(int(a[i : i + 2], 16), int(b[i : i + 2], 16), k)) for i in (1, 3, 5))


def phonecam(f, k, h0=9.75, h1=9.4):
    cam(0, 0, mx(3.78, 3.72, k), mx(h0, h1, k), yaw=0, pitch=3, fstop=0.2, focus=-0.4)


THX = lambda m: 0.18 + (((16 + 9 + (318 - 18) * ((m - 480) / 840)) / 350) - 0.5) * PW
GEO = {g["f"]: g["m"] for g in json.load(open(R + "app/slider.json"))}

ALL = (B2, B3, B4, A)  # left to right on the table; Paco is the one in sunglasses
SC = {A: 0.80, B2: 0.84, B3: 0.74, B4: 0.79}
H = 1.55
P = {B2: (-1.08, -0.12, H), B3: (-0.40, -0.02, H), B4: (0.27, -0.06, H), A: (1.0, -0.16, H)}


def grab(c, f, q, **to):
    """Put a hand (al / ar) on a point of the scene, whatever the body is doing."""
    q.setdefault("scale", SC[c])
    c.pose(f, **q)
    bpy.context.view_layer.update()
    m = c.b.matrix_world.inverted()
    for k, p in to.items():
        q[k] = tuple(m @ Vector(p))


def put(c, f, q):
    q.setdefault("scale", SC[c])
    c.pose(f, **q)


def base(c, p=None, **k):
    x, y, z = p or P[c]
    q = dict(x=x, y=y, z=z, al=(-0.38, -0.12, 0.2), ar=(0.38, -0.12, 0.2))
    q.update(k)
    return q


def talk(f):
    return ("grin", "o", "grin", "flat")[(f // 2) % 4]


def s1(f):  # 0-34: they arrive, Paco in front
    vis("floor", "town", "clouds", "T0")
    setlight(-38, 42, edge=None)
    k = es(f / 34)
    cam(
        mx(-0.35, -0.1, k), -1.3, mx(1.62, 1.55, k), mx(6.6, 6.1, k), yaw=mx(-5, -2, k), pitch=8, fstop=0.24, focus=-1.2
    )
    for i, c in enumerate((A, B4, B2, B3)):
        q = base(c, (0, -2.6, 0), rz=0.75, lx=0.5, mouth="grin" if c is A else "smile", lid=0.08)
        d = i * 2
        end = (0.95, 0.18, -0.55, -1.25)[i]
        x0 = end - 3.6
        n = 4
        if c is A:
            q.update(glasses=1, lean=0.04)
        for h in range(n):
            a, b = d + h * 6 - 2, d + h * 6 + 2
            p0, p1 = (x0 + 3.6 * h / n, -2.6 - 0.12 * (i % 2), 0), (x0 + 3.6 * (h + 1) / n, -2.6 - 0.12 * (i % 2), 0)
            if f >= a - 2:
                if f < a:
                    q.update(x=p0[0], y=p0[1])
                elif f > b:
                    q.update(x=p1[0], y=p1[1])
                hop(f, a, b, p0, p1, 0.42, q)
        if f < d - 4:
            q.update(x=x0)
        if f > d + 22:
            q.update(rz=mx(0.75, 0.15 if c is A else 0.5, es(seg(f, d + 22, d + 27))), lx=0 if c is A else 0.8)
        q["scale"] = SC[c] * 1.05
        c.pose(f, **q)


def s2(f):  # 34-56: this is Paco
    vis("floor", "town", "clouds", "T0")
    setlight(-38, 42, edge=None)
    k = es((f - 34) / 22)
    cam(mx(0.72, 0.8, k), -2.6, mx(0.86, 0.80, k), mx(3.0, 2.55, k), yaw=mx(3, 0, k), pitch=5, fstop=0.2, focus=-0.3)
    q = base(A, (0.95, -2.6, 0), glasses=1, mouth="smirk", rz=0.1, brow=0)
    if f >= 40:
        q.update(mouth="smile", ar=(0.42, -0.2, 0.55), al=(-0.42, -0.12, 0.25))
    if f >= 46:
        q.update(mouth="grin", lean=-0.08, ar=(0.5, -0.08, 0.92 + 0.02 * (f % 4 < 2)), al=(-0.36, -0.18, 0.18), bz=0.4)
    hop(f, 46, 49, (0.95, -2.6, 0), (0.95, -2.6, 0), 0.16, q)
    q["scale"] = 0.84
    A.pose(f, **q)
    for c, x, y, s in ((B4, 0.02, -1.75, 0.8), (B2, -0.62, -1.55, 0.86)):
        c.pose(
            f,
            **base(
                c, (x, y, 0), rz=0.45, lx=0.9, mouth="smile" if f < 48 else "flat", lid=0.1 if f < 48 else 0.35, scale=s
            ),
        )
    B3.pose(f, vis=0)


def tablecam(f, k, h0, h1, x0=0, x1=0, yaw=0, z=2.3):
    cam(mx(x0, x1, k), 0, mx(z, z - 0.06, k), mx(h0, h1, k), yaw=yaw, pitch=8, fstop=0.26, focus=-0.35)


def hang(f, x, z=4.75, k=0.78):  # the paper sun on its wire, with its stop-motion sway
    SUNO[0].location = (x, 4.6, z + 0.05 * math.sin(f * 0.7))
    SUNO[0].scale = (k,) * 3
    SUNO[1].rotation_euler = (0, (f // 2) * 0.09, 0)
    SUNO[0].rotation_euler = (0, 0.05 * math.sin(f * 0.55), 0)


def s3(f):  # 56-98: full sun, and a promise
    vis("floor", "town", "clouds", "T0", "sunp")
    hang(f, -1.15)
    setlight(-38, 44, edge=None)
    tablecam(f, es((f - 56) / 42), 5.75, 5.5)
    for i, c in enumerate(ALL):
        p = P[c]
        a = 56 - 4 + i
        q = base(c, mouth="grin" if f < 66 else "smile", lid=0.1, lean=0.03 * math.sin(f / 5 + i * 1.4))
        hop(f, a, a + 5, (p[0] * 1.6, p[1] - 0.4, p[2] + 2.2), p, 0.3, q)
        if c is A:
            q.update(glasses=1)
            if 64 <= f < 92:
                q.update(
                    mouth=talk(f) if not 69 <= f < 76 else "smile",
                    pitch=-0.10,
                    lean=0.07,
                    al=(-0.52, -0.02, 0.70),
                    ar=(0.40 + 0.03 * (f % 6 < 3), -0.26, 0.45 + 0.05 * (f % 6 < 3)),
                )
            if f >= 92:
                q.update(mouth="smile", pitch=-0.13, lean=0.08, al=(-0.36, 0.05, 0.80), ar=(0.36, 0.05, 0.80))
        else:
            q.update(rz=0.35, lx=0.7 if 64 <= f < 92 else 0.1, lid=0.12 if f < 92 else 0.8)
        put(c, f, q)


def s4(f):  # 98-150: nobody says a word
    vis("floor", "town", "clouds", "T0", "sunp")
    g = es(seg(f, 102, 122))
    w = seg(f // 2 * 2, 101, 127)
    hang(f, mx(-1.15, 5.2, w**1.25), 4.75 + 0.35 * math.sin(math.pi * w))
    SUNO[0].rotation_euler = (0, 0.05 * math.sin(f * 0.55) - 0.16 * math.sin(math.pi * w), 0)
    setlight(
        -38,
        44,
        edge=mx(-3.2, 2.6, g) if f < 121 else mx(2.6, 14, es(seg(f, 120, 134))),
        ez=H,
        sky=mx(0.55, 1.05, g),
        skyc=mixhex("#BFD9F2", "#B4CFF3", g),
    )
    o = es(seg(f, 98, 105)) * (1 - es(seg(f, 121, 136)))
    k = es((f - 98) / 52)
    cam(mx(0, 0.12, k), 0, mx(2.24, 2.2, k) + 0.42 * o, mx(5.5, 4.9, k) + 1.15 * o, pitch=8, fstop=0.26, focus=-0.35)
    hit = {B2: 109, B3: 113, B4: 116, A: 120}
    turn = {B2: 124, B3: 129, B4: 134}
    for c in ALL:
        h = hit[c]
        q = base(c, mouth="smile", lid=0.7, rz=0.2)
        if c is A:
            q.update(glasses=1, rz=0, pitch=-0.13, lean=0.08, al=(-0.36, 0.05, 0.80), ar=(0.36, 0.05, 0.80))
            if f >= h + 2:
                q.update(mouth="flat", gt=0)
            if f >= 138:
                q.update(pitch=-0.02, lean=0.03, mouth="flat", al=(-0.38, -0.1, 0.3), ar=(0.38, -0.1, 0.3))
            if f >= 143:
                q.update(rz=mx(0, -0.35, es(seg(f, 143, 145))), mouth="wavy")
        else:
            if f >= h:
                q.update(lid=0, mouth="o", bz=0.6, lz=0.8, lx=-0.3)
            if f >= h + 6:
                q.update(mouth="flat", bz=0.1, lz=0.2, lx=0, lid=0.15)
            t = turn[c]
            if f >= t:
                q.update(rz=mx(0.2, 1.05, es(seg(f, t, t + 3))), lx=1, lz=0, lid=0.42, mouth="flat", brow=0.6, bz=-0.1)
        put(c, f, q)


def s5(f):  # 150-196: a blanket, please
    vis("floor", "town", "clouds", "T0")
    setlight(-38, 44, edge=14, ez=H, sky=1.1, skyc="#B4CFF3")
    k = es((f - 150) / 46)
    cam(mx(0.78, 0.84, k), 0, mx(2.28, 2.24, k), mx(2.75, 2.3, k), yaw=mx(4, 1, k), pitch=5, fstop=0.2, focus=-0.3)
    q = base(A, glasses=1, rz=0, shake=0.013, mouth="wavy", al=(-0.13, -0.45, 0.30), ar=(0.13, -0.45, 0.24), lean=0.02)
    if 174 <= f < 186:
        q.update(rz=-0.4, mouth="flat")
    if f >= 186:
        q.update(mouth="grin" if f < 193 else "wavy", rz=0)
    put(A, f, q)
    show([NAPK], True)
    put(B4, f, base(B4, rz=1.0, lx=1, lid=0.45, brow=0.6, mouth="flat"))
    put(B3, f, base(B3, rz=1.0, lx=1, lid=0.45, brow=0.6, mouth="flat"))
    put(B2, f, base(B2, rz=1.0, lx=1, lid=0.45, mouth="flat"))


SPL = 222


def s6(f):  # 196-238: the phone
    vis("floor", "town", "clouds", "phone")
    g = es(seg(f, 203, 220))
    setlight(-38, 46, edge=mx(6, -7, g), ez=0, sky=mx(1.05, 0.5, g))
    phonecam(f, es((f - 196) / 42))
    PHONE.location = (0.1, 0, 0)
    if f < 200:
        PHONE.location.z = {196: 2.6, 197: 1.0, 198: 0, 199: 0.16}[f]
    screen("off" if f < 202 else "splash" if f < SPL else "m%d" % min(20, (f - SPL)))
    GLOW.location = (0.2, -0.6, 3.4)
    GLOW.rotation_euler = (math.pi / 2, 0, 0)
    GLOW.data.energy = 0 if f < 202 else 60
    GLOW.data.color = (1, 0.93, 0.8)
    p = (-1.5, -1.7, 0)
    q = base(B2, p, scale=0.8, rz=2.6, mouth="o", lid=0, al=(-0.45, -0.05, 0.5), ar=(0.45, -0.05, 0.5))
    if f in (198, 199):
        q["z"] = 0.2
        q["foot"] = 1
    if f >= 214:
        q.update(rz=mx(2.6, 0.25, es(seg(f, 214, 219))), mouth="grin", bz=0.5)
    if f >= 219:
        q.update(rz=0.25, lx=0.9, lz=0.9, ar=(0.55, -0.12, 0.82 + 0.04 * (f % 4 < 2)), al=(-0.42, -0.05, 0.2))
    hop(f, 226, 229, p, p, 0.2, q)
    B2.pose(f, **q)
    p = (1.72, -1.6, 0)
    q = base(A, p, scale=0.76, glasses=1, rz=-2.7, mouth="flat")
    if f in (198, 199):
        q["z"] = 0.2
        q["foot"] = 1
    if f >= 228:
        q.update(rz=mx(-2.7, -0.45, es(seg(f, 228, 233))), mouth="flat", brow=0)
    A.pose(f, **q)
    show([NAPK], f < 228 or True)
    B3.pose(f, vis=0)
    B4.pose(f, vis=0)


def s7(f):  # 238-283: from half past two to five
    vis("floor", "town", "clouds", "phone")
    m = GEO[f]
    k = (m - 600) / 470
    setlight(
        mx(-68, 66, k),
        mx(34, 17, k**1.5),
        col="#FFE6BC" if k < 0.6 else "#FFDCA6" if k < 0.75 else "#FFD095",
        e=mx(4, 4.6, k),
        sky=mx(0.5, 0.40, k),
    )
    z = es(seg(f, 266, 280))
    cam(
        mx(0, -0.05, z),
        0,
        mx(3.72, 3.75, z),
        mx(mx(9.4, 9.2, es((f - 238) / 28)), 7.7, z),
        yaw=0,
        pitch=3,
        fstop=0.2,
        focus=-0.4,
    )
    PHONE.location = (0.1, 0, 0)
    screen("%04d" % f)
    x = THX(m) - 0.08
    mv = 244 <= f < 268
    u = es(seg(f, 270, 274))
    q = dict(
        scale=0.76,
        x=x + mx(0.60, 0.54, u),
        y=-0.66,
        rz=mx(-0.85, -0.15, u),
        lx=-0.7,
        lid=0.12,
        mouth="wavy" if mv else "smile",
        brow=0.5,
    )
    if mv:
        q.update(pitch=-0.20, z=0.03 * (f % 4 < 2), foot=float(f % 4 < 2), lid=0.25)
    if f >= 270:
        q.update(lx=-0.8, lz=1, mouth="grin", lid=0.02, brow=0, bz=0.5, ar=(0.45, 0.05, 0.95 + 0.03 * (f % 4 < 2)))
    hd = (x + 0.03, -0.27, 0.47)
    grab(B2, f, q, al=hd, **({} if f >= 270 else dict(ar=(x + 0.07, -0.31, 0.43))))
    B2.pose(f, **q)
    [c.pose(f, vis=0) for c in (A, B3, B4)]


def s8(f):  # 283-340: sun at last; Paco would like to choose again
    vis("floor", "town", "clouds", "T0", "mini", "sunp")
    hang(f, -1.15)
    setlight(-44, 27, col="#FFD49A", e=4.7, sky=0.46)
    tablecam(f, es((f - 283) / 67), 5.6, 5.15, 0, 0.10)
    gv = es(seg(f, 332, 337))
    tk = es(seg(f, 339, 342))
    out = es(seg(f, 316, 321)) * (1 - gv)
    MINI.scale = (0.86,) * 3
    px, py, pz = (
        mx(0.52, -0.07, out),
        mx(-0.60, -0.68, out) - 0.05 * math.sin(math.pi * out),
        H + mx(0.36, 0.37, out) - 0.05 * math.sin(math.pi * out),
    )
    MINI.rotation_euler = (-0.18, mx(0.05, -0.16, out) + 0.015 * (f // 2 % 2), mx(0.1, -0.15, out))
    if f >= 332:
        px, py, pz = mx(-0.07, mx(0.60, 0.74, tk), gv), mx(-0.68, -0.66, gv), H + mx(0.37, mx(0.44, 0.30, tk), gv)
        MINI.rotation_euler = (
            -0.18,
            mx(-0.16, mx(0.1, -0.12, tk), gv) + 0.02 * (f // 2 % 2),
            mx(-0.15, mx(0.2, -0.15, tk), gv),
        )
    MINI.location = (px, py, pz)
    for i, c in enumerate(ALL):
        q = base(c, mouth="smile", lid=0.12, lean=0.035 * math.sin(f / 5 + i * 1.4))
        if c is A:
            q.update(glasses=1)
            if 288 <= f < 300:
                q.update(mouth="grin", ar=(0.5, -0.1, 0.75 + 0.06 * (f % 4 < 2)))
            if 304 <= f < 317:
                q.update(
                    mouth="smirk" if f < 311 else "grin",
                    rz=-0.35,
                    lean=-0.14 * es(seg(f, 305, 312)),
                    al=(mx(-0.38, -0.52, es(seg(f, 305, 314))), -0.42, mx(0.2, 0.5, es(seg(f, 305, 314)))),
                )
            if 317 <= f < 324:
                q.update(mouth="o", rz=-0.35, lean=-0.16, al=(-0.55, -0.40, 0.5), gz=0.03)
            if 319 <= f < 331:
                u = es(seg(f, 319, 322))
                q.update(
                    lean=-0.20 * u - 0.03 * (f % 4 < 2),
                    rz=-0.45,
                    mouth="o",
                    lid=0,
                    lx=-1,
                    bz=0.5,
                    foot=float(f % 4 < 2) * 0.6,
                )
                grab(
                    A, f, q, al=(mx(0.62, 0.50, u) - 0.03 * (f % 4 < 2), -0.62, H + 0.44 + 0.03 * (f % 4 < 2))
                )  # stretches for it
            if 331 <= f < 339:
                q.update(
                    mouth="flat" if f < 335 else "o",
                    rz=-0.3,
                    lean=0,
                    al=(-0.38, -0.12, 0.2) if f < 336 else (-0.45, -0.55, 0.42),
                )
            if f >= 339:
                q.update(
                    mouth="grin" if f < 346 else "smirk",
                    rz=-0.12,
                    lean=-0.04,
                    al=(-0.30, -0.62, 0.34),
                    ar=(0.16, -0.62, 0.38 + 0.07 * (f % 4 < 2)) if f >= 343 else (0.38, -0.12, 0.2),
                )
        elif c is B4:
            q.update(
                ar=(0.30, -0.55, 0.30),
                al=(-0.38, -0.12, 0.2),
                lz=mx(-0.5, 0.1, out),
                lx=mx(0.6, 1, out),
                rz=mx(0.05, -0.30, out),
                lean=-0.10 * out,
            )
            if 314 <= f < 326:
                q.update(lx=1, lz=0, lid=0.05, mouth="o" if f < 317 else "flat", brow=0.5)
            if f >= 326:
                q.update(lx=0.9, lz=0, mouth="smirk", lid=0.3)
            if f >= 332:
                q.update(ar=(0.38, -0.12, 0.2), rz=mx(-0.30, 0.5, gv), lean=0, mouth="flat", lid=0.35)
            if f >= 345:
                q.update(lz=1, lx=-0.2, lid=0.3, rz=0.1)
            if 316 <= f < 340:
                grab(
                    c,
                    f,
                    q,
                    **{
                        **(dict(al=(px - 0.13, py - 0.03, pz - 0.10)) if px < 0.30 else {}),
                        **(dict(ar=(px + 0.13, py - 0.03, pz - 0.10)) if px > 0.12 else {}),
                    },
                )
        else:
            if 288 <= f < 302:
                q.update(mouth="grin", lid=0.05)
                q["ar"] = (0.42, -0.1, 0.6 + 0.04 * ((f + i) % 4 < 2))
            if f >= 313:
                q.update(rz=0.6, lx=1, mouth="smirk" if f < 320 else "grin", lid=0.1, blush=1 if f >= 320 else 0)
            if 320 <= f < 334:
                q.update(sq=1.03 if f % 4 < 2 else 0.97)
            if f >= 334:
                q.update(mouth="flat", blush=0, lid=0.3)
        put(c, f, q)


def s10(f):  # 352-397: Paco suggests
    vis("floor", "town", "clouds", "phone", "crate")
    setlight(-38, 34, col="#FFE0B0", e=3.8, sky=0.5)
    PHONE.location = (0, 0, 0)
    k = es((f - 352) / 45)
    cam(0.30, 0, mx(3.62, 3.5, k), mx(7.3, 6.8, k), pitch=2, fstop=0.3, focus=-0.3)
    for o in SETS["crate"]:
        o.location = (1.62, -1.2, 1.17)
        o.scale = (0.9, 0.9, 1.91)
    screen("s5" if f >= 385 else "s%d" % (0 if f < 364 else 1 if f < 368 else 3 if f < 370 else 4))
    p = (1.60, -1.25, 2.35)
    q = dict(
        x=p[0],
        y=p[1],
        z=p[2],
        scale=0.84,
        glasses=1,
        rz=-0.35,
        mouth="smirk",
        al=(-0.42, -0.1, 0.5),
        ar=(0.42, -0.06, 0.2),
    )
    for a in (362, 366):
        hop(f, a, a + 4, p, p, 0.55, q)  # bounces at the price
    if 362 <= f < 371:
        q.update(al=(-0.70, -0.1, 1.08), lean=-0.12, mouth="o")
    if 371 <= f < 382:
        q.update(
            mouth="grin",
            rz=mx(-0.35, 0.05, es(seg(f, 371, 374))),
            al=(-0.42, -0.1, 0.3),
            ar=(0.5, -0.05, 0.75 + 0.05 * (f % 4 < 2)),
        )
    if 382 <= f < 389:
        q.update(
            rz=-0.35, al=(-0.70, -0.08, 1.42 if f < 385 else 1.24), lean=-0.16, mouth="flat" if f < 385 else "grin"
        )  # the terrace switch, off
    if f >= 389:
        q.update(
            mouth="grin",
            rz=mx(-0.35, 0, es(seg(f, 389, 392))),
            al=(-0.38, 0.05, 0.80),
            ar=(0.38, 0.05, 0.80),
            pitch=-0.1,
        )  # very pleased
    A.pose(f, **q)
    [c.pose(f, vis=0) for c in (B2, B3, B4)]


BT = [
    x for x in range(398, 450) if x not in (406, 407, 410, 411, 422, 423, 431, 432)
]  # which moment of the scene each frame shows
assert len(BT) == 44


def s9(f):  # 397-480: the bill goes round the table and comes back
    n = f
    f = BT[n - 397]
    g = f - 85
    vis("floor", "town", "clouds", "T0", "bill")
    setlight(-44, 27, col="#FFD095", e=4.7, sky=0.46)
    k = es(seg(g, 371, 385))
    cam(
        mx(0.1, 0.92, k),
        0,
        mx(2.3, 2.18, k),
        mx(mx(5.3, 5.1, es((n - 397) / 45)), 2.9, k),
        yaw=mx(0, -2, k),
        pitch=8,
        fstop=mx(0.26, 0.42, k),
        focus=-0.5,
    )
    b = seg(f, 399, 405)
    push = es(seg(f, 416, 421))
    back = es(seg(f, 433, 438))
    bx = mx(mx(3.2, 0.60, 1 - (1 - b) ** 2), -0.55, push)
    bx = mx(bx, 0.60, back)
    BILL.location = (bx, -1.0, H)
    BILL.scale = (0.72,) * 3
    BILL.rotation_euler = (0, 0, mx(1.6, 0.1, b) - 0.35 * math.sin(math.pi * push) + 0.35 * math.sin(math.pi * back))
    show(tree_objs(BILL), f >= 399)
    off = {B4: 999, B3: 999, B2: 999}
    go = {B2: -3.4, B3: -3.2, B4: -3.0}
    for c in ALL:
        p = P[c]
        q = base(c, mouth="smile", lid=0.12)
        if c is A:
            q["glasses"] = 1
            if f >= 401:
                q.update(mouth="o", pitch=0.06)
            if f >= 408:
                q.update(mouth="flat", pitch=0, rz=-0.25)
            if f >= 412:
                q.update(mouth="smirk", al=(mx(-0.38, -0.30, es(seg(f, 412, 415))), -0.62, 0.16), lean=0.03)
            if 416 <= f < 424:
                q.update(al=(mx(-0.30, -0.72, push), -0.55, 0.16), lean=mx(0.03, -0.20, push), mouth="grin", rz=-0.3)
            if 424 <= f < 435:
                q.update(mouth="grin", lean=0, rz=-0.2, pitch=-0.08, al=(-0.36, 0.05, 0.80), ar=(0.36, 0.05, 0.80))
            if 435 <= f < 444:
                q.update(mouth="o", rz=-0.1, pitch=0.05)
            if f >= 444:
                q.update(mouth="flat", pitch=0, rz=0)
            if g >= 371:
                q.update(
                    rz=mx(0, -0.55, es(seg(g, 371, 373))) if g < 377 else mx(-0.55, 0, es(seg(g, 377, 379))),
                    mouth="o" if g < 377 else "flat",
                )
            if g >= 382:
                u = es(seg(g, 382, 385))
                q.update(
                    gz=-0.14 * u,
                    lid=0.40,
                    lx=0,
                    lz=0,
                    brow=-0.2,
                    mouth="flat",
                    ar=(mx(0.38, 0.33, u), mx(-0.12, -0.36, u), mx(0.2, 0.42, u)) if g < 388 else (0.38, -0.12, 0.2),
                )
            if g in (390, 391):
                q["lid"] = 1
        else:
            if f >= 401:
                q.update(mouth="o", lz=-0.6, lx=1, lid=0, bz=0.5, rz=0.3)
            if f >= 409:
                q.update(mouth="smirk", lid=0.2, bz=0.1, lz=0)
            if f >= 418:
                q.update(mouth="o", lid=0, bz=0.7, lz=-1, lx={B2: 0.7, B3: 0, B4: -0.8}[c], rz=0)
            t = {B2: 425, B3: 427, B4: 429}[c]
            if f >= t:
                q.update(rz=mx(0, 0.9, es(seg(f, t, t + 3))), lx=1, lz=0, lid=0.42, mouth="flat", brow=0.6, bz=-0.1)
            if c is B3 and 431 <= f < 440:
                q.update(ar=(mx(0.1, 0.62, back), -0.62, 0.16), lean=mx(-0.04, 0.16, back))
            if g >= 357:
                q.update(
                    rz=mx(0.9, -0.7, es(seg(g, 357, 360))), lx=-0.6, mouth="smirk", lz=0.4, lid=0.2, brow=0, bz=0.3
                )
            o = off[c]
            q["vis"] = g < o + 7
            hop(g, o, o + 7, p, (go[c], p[1] + 0.3, H - 0.4), 0.6, q)
        put(c, f, q)


def pop(k):
    return {0: 0.35, 1: 1.16, 2: 0.93, 3: 1.03}.get(k, 1) if k >= 0 else 0


def endcard_shot(
    f,
):  # the end card keeps its own frame numbers, 473-575: the shade leaves the wall and the caña becomes the logo
    vis("endcard")
    k = es((f - 473) / 70)
    setlight(
        -30,
        44,
        col="#FFF1DC",
        e=3.7,
        edge=mx(3.4, -7, es(seg(f, 474, 488))) if f < 488 else None,
        ez=0,
        sky=0.62,
        skyc="#E4ECF5",
    )
    cam(0, 0, mx(0.45, 0.4, k), mx(8.4, 7.9, k), pitch=1.5, fstop=1.2)
    sw = 492
    mug = f >= sw
    show(tree_objs(MUG), mug)
    g = pop(f - sw) if f > sw else 0.9
    MUG.scale = (2 - g if g < 1 else 1 / g, 1, g) if f < sw + 4 and mug else (1, 1, 1)
    r = random.Random(f // 3)
    j = lambda a: r.uniform(-a, a)
    MUG.rotation_euler = (0, j(0.008), 0)
    up = es(seg(f, 485, 493))
    show(tree_objs(LSUN), f >= 485)
    LSUN.location = (LX(19), 0.5, mx(LZ(34), LZ(16), up))
    for i, e in enumerate(LRAY):
        a = pop(f - 495 - i)
        show(tree_objs(e), a > 0)
        e.scale = (max(a, 0.01),) * 3
    for i, e in enumerate(WORD):
        a = f - (500 + i)
        show(tree_objs(e), a >= 0)
        e.location.z = -1.0 + {0: 0.5, 1: 0.12, 2: -0.03}.get(a, 0)
        e.rotation_euler = (0, j(0.01), j(0.01))
        e.scale = (1.05, 1, 0.88) if a == 2 else (1, 1, 1)
    q = dict(x=LX(27), y=-0.25, z=LZ(44) - 0.02, scale=2.05, glasses=1, gz=0.2, mouth="o", lz=-0.4, bz=0.6, vis=f < sw)
    if f >= 481:
        q.update(
            gz=mx(0.2, 0, seg(f, 481, 484)), mouth="smile", bz=0, lz=0, al=(-0.4, -0.12, 0.2), ar=(0.42, -0.12, 0.2)
        )
    if f >= 484:
        q.update(mouth="grin", ar=(0.5, -0.12, 0.72 + 0.07 * (1 if f % 4 < 2 else -1)))
    if f >= 489:
        q["sq"] = {489: 0.92, 490: 0.78, 491: 0.66}.get(f, 1)
    hop(f, 473, 478, (LX(27), -0.25, LZ(44) + 5), (LX(27), -0.25, LZ(44) - 0.02), 0, q)
    A.pose(f, **q)


END = 441  # the film frame where the end card starts; the film is 544 frames long
SH = [(0, s1), (34, s2), (56, s3), (98, s4), (150, s5), (196, s6), (238, s7), (283, s8), (352, s10), (397, s9)]


def pose(f):
    if f >= END:
        f += 473 - END
        GLOW.data.energy = 0
        show([NAPK], False)
        [c.pose(f, vis=0) for c in (B2, B3, B4)]
        endcard_shot(f)
        boil(f)
        return
    GLOW.data.energy = 0
    show([NAPK], False)
    fn = [s for a, s in SH if f >= a][-1]
    fn(f)
    show([NAPK], 150 <= f < 238 and not A.root.hide_render and f < 238)
    boil(f)


a = sys.argv[sys.argv.index("--") + 1 :]
out, scale, smp = a[0], int(a[1]), int(a[2])
fr = []
for t in a[3:]:
    if ":" in t:
        p = [int(x) for x in t.split(":")]
        fr += range(p[0], p[1], p[2] if len(p) > 2 else 1)
    else:
        fr.append(int(t))
import time

rend(smp, scale)
os.makedirs(R + out, exist_ok=True)
for f in fr:
    FP = R + f"{out}/{f:04d}.png"
    if os.path.exists(FP) and out == "frames":
        continue
    t = time.time()
    pose(f)
    S.render.filepath = FP
    bpy.ops.render.render(write_still=True)
    print("FR", f, round(time.time() - t, 1), flush=True)
