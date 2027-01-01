# Adds the status bar and writes the phone's screen textures, one per film frame.
import os
from PIL import Image, ImageDraw, ImageFont
from pathlib import Path

D = Path("app")
(D / "tex").mkdir(exist_ok=True)
W, H = 1050, 2112
F = ImageFont.truetype(str(Path(os.environ.get("FONTS", "/Library/Fonts")) / "Montserrat-Bold.ttf"), 50)


def bar(im, t="14:30"):
    d = ImageDraw.Draw(im)
    d.text((120, 38), t, font=F, fill="#1f2328")
    d.rounded_rectangle((365, 26, 685, 112), 43, fill="#0b0c0f")
    d.rounded_rectangle((850, 46, 930, 86), 12, outline="#1f2328", width=5)
    d.rounded_rectangle((858, 54, 910, 78), 6, fill="#1f2328")
    d.rounded_rectangle((934, 58, 940, 74), 3, fill="#1f2328")


for p in sorted((D / "seq").glob("*.png")):
    im = Image.new("RGB", (W, H), "white")
    s = Image.open(p).convert("RGB")
    s = s.resize((W, H - 120), Image.LANCZOS)
    im.paste(s, (0, 120))
    bar(im, "17:00" if p.name[0] == "s" else "14:30")
    im.save(D / "tex" / p.with_suffix(".jpg").name, quality=94)
Image.new("RGB", (W, H), "#0b0c0f").save(D / "tex" / "off.jpg")
