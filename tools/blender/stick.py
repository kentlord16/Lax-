# Lacrosse sticks, whole: butt, taped shaft, throat, moulded head and a strung pocket.
# Stick frame: x across the head, y along the stick (0 at the throat, + toward the scoop), z out of the open face.
import math
import bpy
from shape import *


def stick(gk=False, lv=1):
    """lv 1 for close cameras, 0 for everyone else. Pieces are tagged with a zone name."""
    objs = []
    HW, HL = (.70, 1.34) if gk else (.405, 1.02)      # head half width and length
    L = 3.85 if gk else 3.5
    n = 8 if lv else 5
    def tag(o, z):
        o['zone'] = z; objs.append(o); return o
    def tube(pts, r, zone, seg=n, sub=1, ax=(0, 0, 1), cap=True, rz=None):
        rows = [(*p, a, a, b, b, 2) for p, a, b in zip(pts, r, rz or r)]
        return tag(loft('t', rows, axis_x=ax, n=seg, sub=sub, cap=cap), zone)
    # shaft: eight flats, a knob on the butt, tape where the hands go
    tube([(0, -L + .1, 0), (0, -.02, 0)], [.066, .066], 'shaft', 8 if lv else 5)
    tube([(0, -L, 0), (0, -L + .03, 0), (0, -L + .10, 0), (0, -L + .13, 0), (0, -L + .52, 0), (0, -L + .54, 0)], [.07, .105, .105, .082, .080, .066], 'tape', 8 if lv else 5)
    if lv: tube([(0, -L + 1.55, 0), (0, -L + 1.57, 0), (0, -L + 2.15, 0), (0, -L + 2.17, 0)], [.066, .078, .078, .066], 'tape', 8, cap=False)
    # throat: a collar that swells into the head
    tube([(0, -.24, 0), (0, -.20, 0), (0, -.02, 0), (0, .08, -.01), (0, .15, -.02)], [.07, .092, .10, .10, .06], 'head', 8 if lv else 5, rz=[.07, .092, .10, .125, .11])
    # outline of the head: narrow at the throat, waisted, flaring to the scoop
    def w(t):
        k = max(0.0, min(1.0, (t - .02) / .70)); k = k * k * (3 - 2 * k)
        return HW * (.20 + .78 * k + .02 * math.sin(t * 3.1))
    def rail(z0, sag, r, rz, m):
        pts = []
        N = m
        for i in range(N + 1):
            t = .06 + .74 * i / N
            pts.append((w(t), t * HL, z0 - sag * math.sin(math.pi * min(1, t / .95)) ** 1.2))
        A = 5 if lv else 3
        for i in range(1, A + 1):
            a = math.pi / 2 * i / A
            pts.append((w(.80) * math.cos(a), HL * (.80 + .20 * math.sin(a)), z0 + .05 * math.sin(a) ** 2 - sag * .15 * math.cos(a)))
        return pts
    m = 9 if lv else 5
    for s in (-1, 1):
        for z0, sag, r, rz in (((.055, .03, .026, .040), (-.075, .11, .024, .034)) if lv else ((-.01, .06, .03, .095),)):
            p = [(x * s, y, z) for x, y, z in rail(z0, sag, r, rz, m)]
            tube(p, [r] * len(p), 'head', 6 if lv else 4, ax=(0, 0, 1), rz=None)
        if lv:      # struts between the rails leave windows in the sidewall
            for t in (.16, .36, .56, .76):
                x, y = w(t) * s, t * HL
                a = .055 - .03 * math.sin(math.pi * t / .95) ** 1.2; b = -.075 - .11 * math.sin(math.pi * t / .95) ** 1.2
                tube([(x, y - .03, a), (x, y + .03, b)], [.022, .022], 'head', 5, ax=(1, 0, 0))
    # scoop: a broad lip across the top
    sc = [(w(.80) * math.cos(a) * .98, HL * (.80 + .19 * math.sin(a)), .02 + .05 * math.sin(a) ** 2) for a in [math.pi * (.10 + .80 * i / (8 if lv else 4)) for i in range((8 if lv else 4) + 1)]]
    tube(sc, [.032] * len(sc), 'head', 6 if lv else 4, ax=(0, 0, 1), rz=[.07] * len(sc))
    # pocket: a bag of mesh hung off the rails; the shader cuts the diamonds out of it
    nx, ny = (8, 9) if lv else (4, 4)
    V, F = [], []
    bag = (.42 if gk else .30)
    for j in range(ny + 1):
        t = .05 + .92 * j / ny
        hw = w(t) if t < .80 else w(.80) * math.sqrt(max(0.0, 1 - ((t - .80) / .20) ** 2))
        for i in range(nx + 1):
            u = 2 * i / nx - 1
            d = bag * (1 - abs(u) ** 2.2) * math.sin(math.pi * min(1, (t * .98) ** .8)) ** 1.1
            V.append(B((hw * u * .97, t * HL, -.05 - .07 * math.sin(math.pi * t) - d)))
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i
            F.append((a, a + 1, a + nx + 2, a + nx + 1))
    tag(mesh_ob('net', V, F), 'string')
    if lv:      # shooting strings: two shallow Vs near the top
        for t, dip in ((.70, .05), (.82, .04)):
            p = []
            for i in range(9):
                u = 2 * i / 8 - 1
                tt = t - dip * (1 - abs(u))
                hw = w(tt) if tt < .8 else w(.80) * math.sqrt(max(0.0, 1 - ((tt - .80) / .20) ** 2))
                d = bag * (1 - abs(u) ** 2.2) * math.sin(math.pi * min(1, (tt * .98) ** .8)) ** 1.1
                p.append((hw * u * .96, tt * HL, -.05 - .07 * math.sin(math.pi * tt) - d + .02))
            tube(p, [.013] * 9, 'tape', 4)
    return objs


def build():
    """Kept for the app icon: the head alone, tagged with the old zone numbers."""
    out = []
    for o in stick(False, 1):
        P = verts(o)
        if P[:, 1].max() < -.3: bpy.data.objects.remove(o); continue
        o['zone'] = 15 if o['zone'] in ('string', 'tape') else 14
        out.append(o)
    return out
