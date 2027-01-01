# Painted facade textures inspired by Badajoz's Plaza Alta (geometric red, cream and charcoal).
from PIL import Image, ImageDraw, ImageFilter
from PIL import ImageFont
import numpy as np, os
from pathlib import Path

FONTS = Path(os.environ.get("FONTS", "/Library/Fonts"))  # Montserrat, from Google Fonts
os.makedirs("tex", exist_ok=True)
rng = np.random.default_rng(3)
RED, CR, CH, OC = (178, 62, 42), (247, 232, 205), (58, 50, 48), (226, 150, 60)


def jit(p, a=2.2):
    return [(x + rng.normal(0, a), y + rng.normal(0, a)) for x, y in p]


def cubes(d, W, H, s, A, B, C):
    h = s * 0.866
    r = 0
    y = -s
    while y < H + s:
        x = -(h if r % 2 else 0) - h
        while x < W + 2 * h:
            c = (x + h, y + s)
            t = (x + h, y)
            tr = (x + 2 * h, y + s / 2)
            br = (x + 2 * h, y + 1.5 * s)
            b = (x + h, y + 2 * s)
            bl = (x, y + 1.5 * s)
            tl = (x, y + s / 2)
            d.polygon(jit([t, tr, c, tl]), fill=A)
            d.polygon(jit([tl, c, b, bl]), fill=B)
            d.polygon(jit([c, tr, br, b]), fill=C)
            x += 2 * h
        y += 1.5 * s
        r += 1


def diam(d, W, H, s, A, B):
    d.rectangle((0, 0, W, H), fill=A)
    for j in range(-1, int(H / s) + 2):
        for i in range(-1, int(W / s) + 2):
            x = i * s + (s / 2 if j % 2 else 0)
            y = j * s * 0.75
            d.polygon(jit([(x, y - s * 0.36), (x + s * 0.36, y), (x, y + s * 0.36), (x - s * 0.36, y)]), fill=B)


def brick(d, W, H, s, A, B):
    d.rectangle((0, 0, W, H), fill=B)
    for j in range(int(H / s) + 1):
        for i in range(-1, int(W / (2 * s)) + 2):
            x = i * 2 * s + (s if j % 2 else 0)
            k = rng.normal(0, 10)
            d.polygon(
                jit(
                    [
                        (x + 4, j * s + 4),
                        (x + 2 * s - 4, j * s + 4),
                        (x + 2 * s - 4, j * s + s - 4),
                        (x + 4, j * s + s - 4),
                    ],
                    1.5,
                ),
                fill=tuple(int(c + k) for c in A),
            )


def fin(im, n):
    a = np.asarray(im.filter(ImageFilter.GaussianBlur(0.8))).astype(float)
    g = (
        np.asarray(Image.fromarray((rng.random((64, 64)) * 255).astype("uint8")).resize(im.size, Image.BICUBIC)).astype(
            float
        )
        / 255
        - 0.5
    )
    a = a * (1 + 0.13 * g[..., None]) + rng.normal(0, 3, a.shape)
    Image.fromarray(a.clip(0, 255).astype("uint8")).save(f"tex/{n}.png")


W, H = 1000, 2000
for n, f in dict(
    cubes=lambda d: cubes(d, W, H, 95, CR, RED, CH),
    diam=lambda d: diam(d, W, H, 190, CR, RED),
    diam2=lambda d: diam(d, W, H, 160, OC, CR),
    brick=lambda d: brick(d, W, H, 62, (196, 122, 80), (232, 205, 170)),
).items():
    im = Image.new("RGB", (W, H), CR)
    f(ImageDraw.Draw(im))
    fin(im, n)

# The bill
im = Image.new("RGB", (470, 620), "#FFFDF6")
d = ImageDraw.Draw(im)
F = lambda s, b=1: ImageFont.truetype(FONTS / ("Montserrat-%s.ttf" % ("Black" if b else "SemiBold")), s)
I = "#1F2328"
d.text((235, 85), "LA CUENTA", font=F(62), fill=I, anchor="mm")
[d.line((40 + i * 26, 150, 54 + i * 26, 150), fill=I, width=5) for i in range(15)]
d.text((40, 235), "4 cañas", font=F(58, 0), fill=I, anchor="lm")
d.text((430, 235), "6,00", font=F(58, 0), fill=I, anchor="rm")
[d.line((40 + i * 26, 320, 54 + i * 26, 320), fill=I, width=5) for i in range(15)]
d.text((235, 430), "6,00 €", font=F(118), fill="#B45309", anchor="mm")
d.text((235, 550), "¡Gracias!", font=F(48, 0), fill=I, anchor="mm")
im.save("tex/ticket.png")
