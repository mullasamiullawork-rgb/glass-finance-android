"""Generates the app icon (adaptive + legacy), notification icon and splash screens.

Master artwork: Samiulla's supplied logo in resources/logo-source.jpg (deep navy
rounded-square tile, clear liquid-glass pyramid, gold rupee, gold rising arrow
on a black background). The navy tile is cropped tight so the black background
and the small sparkle outside the tile never appear in the icon; the black
corner triangles inside the crop are filled row-wise from the nearest tile
pixel so the legacy icon is full-bleed navy. Run: python3 scripts/make-icons.py
"""
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops
import os

R = "android/app/src/main/res"
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
SOURCE = "resources/logo-source.jpg"


def save(img, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path)


def load_master():
    """Crop the navy tile out of the supplied logo and clean it to a square."""
    src = Image.open(SOURCE).convert("RGB")
    r, g, b = src.split()
    # Navy tile mask: blue-dominant and not near-black. The grey sparkle (equal
    # channels) and the gold artwork (red-dominant) are excluded by these tests.
    m_blue = ImageChops.subtract(b, r).point(lambda v: 255 if v > 12 else 0)
    m_bright = b.point(lambda v: 255 if v > 28 else 0)
    m_not_green = ImageChops.subtract(g, b).point(lambda v: 0 if v > 5 else 255)
    mask = ImageChops.darker(ImageChops.darker(m_blue, m_bright), m_not_green)
    x0, y0, x1, y1 = mask.getbbox()
    side = max(x1 - x0, y1 - y0)
    cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
    half = side // 2
    crop = src.crop((cx - half, cy - half, cx - half + side, cy - half + side))
    print(f"logo-source: tile crop box=({x0},{y0},{x1},{y1}) side={side}")
    # Fill near-black pixels (only the rounded-corner triangles) row-wise with
    # the nearest tile pixel on the same row.
    px = crop.load()
    W, H = crop.size
    for y in range(H):
        x = 0
        while x < W and max(px[x, y]) < 18:
            x += 1
        if 0 < x < W:
            c = px[min(x + 48, W - 1), y]
            for i in range(x):
                px[i, y] = c
        x = W - 1
        while x >= 0 and max(px[x, y]) < 18:
            x -= 1
        if 0 <= x < W - 1:
            c = px[max(x - 48, 0), y]
            for i in range(x + 1, W):
                px[i, y] = c
    return crop


def rounded_tile(img, radius_frac=0.16):
    """RGBA copy of a square tile image with transparent rounded corners."""
    n = img.size[0]
    mask = Image.new("L", (n, n), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, n - 1, n - 1], radius=int(n * radius_frac), fill=255)
    out = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    out.paste(img.convert("RGBA"), (0, 0), mask)
    return out


dens = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}
master = load_master().resize((1024, 1024), Image.LANCZOS)
master_rgba = master.convert("RGBA")

# Adaptive background: the tile's own navy gradient, blurred so no artwork shows.
master_bg = master.filter(ImageFilter.GaussianBlur(48))
# Adaptive foreground: the tile at 88% inside the 108dp canvas (keeps the
# pyramid apex inside the safe zone), rounded corners transparent so the
# matching navy background shows through seamlessly.
FG_SCALE = 0.88
fg_size = int(1024 * FG_SCALE)
master_fg = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
master_fg.alpha_composite(
    rounded_tile(master_rgba.resize((fg_size, fg_size), Image.LANCZOS)),
    ((1024 - fg_size) // 2, (1024 - fg_size) // 2),
)
# Monochrome (Android 13+ themed icons): silhouette of the bright artwork
# (glass pyramid + gold arrow) over the dark navy tile. Threshold 75 plus a
# morphology close (dilate then erode) fills the darker transparent-glass
# facets so the silhouette stays solid; the rupee merges into the pyramid.
lum = (master.convert("L").point(lambda v: 255 if v >= 75 else 0)
       .filter(ImageFilter.MaxFilter(25)).filter(ImageFilter.MinFilter(25)))
mono_tile = Image.new("RGBA", (1024, 1024), (255, 255, 255, 0))
mono_tile.putalpha(lum)
master_mono = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
master_mono.alpha_composite(
    mono_tile.resize((fg_size, fg_size), Image.LANCZOS),
    ((1024 - fg_size) // 2, (1024 - fg_size) // 2),
)

save(master, "resources/icon-1024.png")
for k, f in dens.items():
    n = int(48 * f)
    a = int(108 * f)
    sq = master.resize((n, n), Image.LANCZOS)
    mask = Image.new("L", (n, n), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, n - 1, n - 1], radius=int(n * 0.22), fill=255)
    leg = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    leg.paste(sq, (0, 0), mask)
    save(leg, f"{R}/mipmap-{k}/ic_launcher.png")
    rm = Image.new("L", (n, n), 0)
    ImageDraw.Draw(rm).ellipse([0, 0, n - 1, n - 1], fill=255)
    rd = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    rd.paste(sq, (0, 0), rm)
    save(rd, f"{R}/mipmap-{k}/ic_launcher_round.png")
    save(master_fg.resize((a, a), Image.LANCZOS), f"{R}/mipmap-{k}/ic_launcher_foreground.png")
    save(master_bg.resize((a, a), Image.LANCZOS), f"{R}/mipmap-{k}/ic_launcher_background.png")
    save(master_mono.resize((a, a), Image.LANCZOS), f"{R}/mipmap-{k}/ic_launcher_foreground_mono.png")
    # status-bar notification icon: white silhouette (unchanged)
    ni = int(24 * f)
    nimg = Image.new("RGBA", (ni, ni), (0, 0, 0, 0))
    ImageDraw.Draw(nimg).text((ni / 2, ni / 2), "₹", font=ImageFont.truetype(FONT, int(ni * 0.85)), fill=(255, 255, 255, 255), anchor="mm")
    save(nimg, f"{R}/drawable-{k}/ic_stat_glass.png")

adaptive_xml = (
    '<?xml version="1.0" encoding="utf-8"?>\n'
    '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
    '    <background android:drawable="@mipmap/ic_launcher_background"/>\n'
    '    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n'
    '    <monochrome android:drawable="@mipmap/ic_launcher_foreground_mono"/>\n'
    '</adaptive-icon>\n'
)
for name in ("ic_launcher.xml", "ic_launcher_round.xml"):
    with open(f"{R}/mipmap-anydpi-v26/{name}", "w") as fh:
        fh.write(adaptive_xml)
for p in ["drawable/ic_launcher_background.xml", "drawable-v24/ic_launcher_foreground.xml"]:
    if os.path.exists(f"{R}/{p}"):
        os.remove(f"{R}/{p}")


def splash(W, H):
    # Deep navy vertical gradient sampled from the tile edges.
    strip = Image.new("RGB", (1, 256))
    top, bottom = (21, 45, 73), (13, 24, 42)
    for y in range(256):
        t = y / 255
        strip.putpixel((0, y), tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3)))
    img = strip.resize((W, H), Image.BICUBIC).convert("RGBA")
    s = int(min(W, H) * 0.52)
    tile = rounded_tile(master_rgba.resize((s, s), Image.LANCZOS))
    tx, ty = (W - s) // 2, H // 2 - s // 2 - int(min(W, H) * 0.03)
    img.alpha_composite(tile, (tx, ty))
    d = ImageDraw.Draw(img)
    f = ImageFont.truetype(FONT, int(min(W, H) * 0.058))
    d.text((W / 2, ty + s + int(min(W, H) * 0.075)), "Finance Tracker", font=f, fill=(255, 255, 255, 235), anchor="mm")
    return img.convert("RGB")


sizes = {"mdpi": (320, 480), "hdpi": (480, 800), "xhdpi": (720, 1280), "xxhdpi": (960, 1600), "xxxhdpi": (1280, 1920)}
for k, (w, h) in sizes.items():
    save(splash(w, h), f"{R}/drawable-port-{k}/splash.png")
    save(splash(h, w), f"{R}/drawable-land-{k}/splash.png")
save(splash(480, 800), f"{R}/drawable/splash.png")
save(splash(1080, 1920), "resources/splash.png")
print("icons and splash generated from resources/logo-source.jpg")
