# Finishes the app icon: the Cycles render (icon.py) cut out with a dark sticker edge over a street-yellow burst,
# written at every size the stores and the web app want. Needs Pillow and numpy.
#   python3 tools/blender/icon_pack.py /tmp/icon.png public [store dir]
import os, sys
import numpy as np
from PIL import Image, ImageFilter

src, pub = sys.argv[1], sys.argv[2]
store = sys.argv[3] if len(sys.argv) > 3 else None
him = Image.open(src).convert('RGBA')
PAD = 1.25   # as icon.py
N = round(him.size[0] / PAD)


def burst(n):
    """Yellow core to deep orange, with rays swinging out from behind his head."""
    y, x = np.mgrid[0:n, 0:n].astype(np.float32) / n
    dx, dy = x - 0.5, y - 0.46
    r = np.clip(np.hypot(dx, dy) / 0.72, 0, 1)[..., None]
    a, b, c = (np.array(v, np.float32) for v in ((255, 236, 92), (255, 178, 24), (244, 84, 16)))
    base = np.where(r < 0.5, a + (b - a) * (r / 0.5), b + (c - b) * ((r - 0.5) / 0.5))
    ang = np.arctan2(dy, dx) * 9 + 0.5
    ray = np.clip((np.sin(ang) * 0.5 + 0.5 - 0.5) * 26 + 0.5, 0, 1)[..., None]
    base = base + (np.array((255, 246, 170), np.float32) - base) * ray * 0.3 * np.clip(r * 1.6, 0, 1)
    return Image.fromarray(np.clip(base, 0, 255).astype(np.uint8), 'RGB').convert('RGBA')


def edge(im, px):
    """His silhouette grown by px: the sticker edge."""
    a = im.getchannel('A').point(lambda v: 255 if v > 100 else 0)
    k = 0
    while k < px:
        a = a.filter(ImageFilter.MaxFilter(5))
        k += 2
    return a.filter(ImageFilter.GaussianBlur(1.6)).point(lambda v: max(0, min(255, int((v - 100) * 4))))


def build(zoom=1.0):
    """zoom 1 is the icon as framed; less pulls back into the spare the render has round it."""
    w = round(N * PAD * zoom)
    m = (w - N) // 2
    fig = him.resize((w, w), Image.LANCZOS).crop((m, m, m + N, m + N))
    # work on a bigger sheet so the edge and shadow run off the sides instead of stopping at them
    g = N // 12
    big = him.resize((w, w), Image.LANCZOS).crop((m - g, m - g, m + N + g, m + N + g))
    e = edge(big, max(6, N // 72))
    drop = Image.new('L', big.size, 0)
    drop.paste(e, (N // 60, N // 45))
    drop = drop.filter(ImageFilter.GaussianBlur(N / 90))
    box = (g, g, g + N, g + N)
    bg = burst(N)
    bg.paste(Image.new('RGBA', (N, N), (120, 34, 0, 255)), (0, 0), drop.crop(box).point(lambda v: int(v * 0.5)))
    bg.paste(Image.new('RGBA', (N, N), (12, 13, 20, 255)), (0, 0), e.crop(box))
    bg.alpha_composite(fig)
    return bg.convert('RGB')


full = build()
safe = build(0.82)   # Android trims a maskable icon to a circle: keep him inside it
for name, im, n in (('icon-512.png', full, 512), ('icon-192.png', full, 192), ('apple-touch-icon.png', full, 180), ('icon-maskable-512.png', safe, 512)):
    im.resize((n, n), Image.LANCZOS).save(os.path.join(pub, name), optimize=True)
if store:
    os.makedirs(store, exist_ok=True)
    full.resize((1024, 1024), Image.LANCZOS).save(os.path.join(store, 'appstore-1024.png'), optimize=True)
