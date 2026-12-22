# Hair that shows under the helmet: "flow" out the back (short, long) and a beard behind the cage.
# Game frame: x forward, y up, z right. Rigid on the head bone, but the ends swing (crew.py sets how much).
import math
import numpy as np
import bpy
from shape import *
from sdf import *


def flow(hc, length, tris=620):
    """Locks falling from under the back of the shell, melted into one mass that breaks up toward the ends."""
    h = .021
    lo = (hc[0] - .95, hc[1] - .42 - length * 1.08, -.72)
    g = Grid(lo, (hc[0] + .34, hc[1] - .12, .72), h)
    x, y, z = g.x, g.y, g.z
    d = None
    n = 9
    for i in range(n):
        th = -1.12 + 2.24 * i / (n - 1)          # round the back, ear to ear
        L = length * (.72 + .28 * math.cos(th * .95)) * (.88 + .24 * ((i * 37) % 5) / 4)
        a = math.pi + th
        c, s = math.cos(a), math.sin(a)
        wob = .045 * ((i * 53) % 7 / 3.5 - 1)
        def at(t):
            # hugs the skull, then the neck, then kicks out at the very end
            r = .455 - .10 * math.sin(min(1, t * 1.5) * math.pi * .5) + .17 * max(0, t - .55) ** 1.4 + .05 * length
            return (hc[0] + .02 + c * r * 1.02, hc[1] - .24 - L * t, s * r * .98 + wob * math.sin(t * 4.2))
        p = [at(k / 5) for k in range(6)]
        q = None
        for k in range(5):
            r = (.105, .102, .096, .084, .062, .03)
            e = cap(x, y, z, p[k], p[k + 1], (r[k] + r[k + 1]) / 2)
            q = e if q is None else su(q, e, .03)
        d = q if d is None else su(d, q, .028)
    o = g.mesh('flow', d)
    decimate(o, tris)
    bpy.ops.object.shade_smooth()
    o['zone'] = 0
    return [o]


def beard(hipy, tris=170):
    """A full beard under the cage: cheeks to chin, with a gap for the mouth."""
    cx, cy = .27, hipy + 2.74
    g = Grid((cx - .22, cy - .36, -.32), (cx + .32, cy + .16, .32), .016)
    x, y, z = g.x, g.y, g.z
    out = ell(x - cx, y - cy, z, (0, -.02, 0), (.25, .27, .235))
    d = np.maximum(out, -(out + .05))
    d = np.maximum(d, y - cy - .02 - .22 * np.abs(z))
    d = np.maximum(d, cx - .10 - x)
    mouth = ell(x - cx, y - cy, z, (.22, -.045, 0), (.10, .030, .085))
    d = ss(d, mouth, .02)
    o = g.mesh('beard', d)
    decimate(o, tris)
    bpy.ops.object.shade_smooth()
    o['zone'] = 0
    return [o]
