"""يولّد أيقونات التطبيق (مكعب مخزون) وشاشة البداية. يتطلب Pillow. التشغيل: python3 scripts/make_icons.py"""
from PIL import Image, ImageDraw
import os

NAVY, GREEN, WHITE, LIGHT = (15, 39, 71, 255), (30, 158, 90, 255), (255, 255, 255, 255), (207, 224, 245, 255)
OUT = os.path.join(os.path.dirname(__file__), "..", "resources", "android")
SS = 4

def cube(draw, S, r):
    cx = cy = S / 2
    k = 0.8660254
    top, ur, lr, bot, ll, ul, c = (cx, cy - r), (cx + k * r, cy - r / 2), (cx + k * r, cy + r / 2), (cx, cy + r), (cx - k * r, cy + r / 2), (cx - k * r, cy - r / 2), (cx, cy)
    draw.polygon([top, ur, c, ul], fill=WHITE)
    draw.polygon([ul, c, bot, ll], fill=LIGHT)
    draw.polygon([c, ur, lr, bot], fill=GREEN)

def render(size, kind):
    S = size * SS
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if kind == "foreground":
        cube(d, S, S * 0.27)
    elif kind == "square":
        d.rounded_rectangle([0, 0, S - 1, S - 1], radius=S * 0.22, fill=NAVY); cube(d, S, S * 0.30)
    elif kind == "round":
        d.ellipse([0, 0, S - 1, S - 1], fill=NAVY); cube(d, S, S * 0.28)
    return im.resize((size, size), Image.LANCZOS)

dens = {"mdpi": (48, 108), "hdpi": (72, 162), "xhdpi": (96, 216), "xxhdpi": (144, 324), "xxxhdpi": (192, 432)}
for name, (legacy, fg) in dens.items():
    d = os.path.join(OUT, "mipmap-" + name); os.makedirs(d, exist_ok=True)
    render(legacy, "square").save(os.path.join(d, "ic_launcher.png"))
    render(legacy, "round").save(os.path.join(d, "ic_launcher_round.png"))
    render(fg, "foreground").save(os.path.join(d, "ic_launcher_foreground.png"))
Image.new("RGBA", (64, 64), NAVY).save(os.path.join(OUT, "splash.png"))
render(512, "square").save(os.path.join(OUT, "..", "icon-preview.png"))
print("icons generated")
