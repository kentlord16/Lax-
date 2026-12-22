# Solid shapes from distance functions: hard-surface pieces (helmets, pads) with soft joins and clean grooves.
# Everything is evaluated on a numpy grid in the game frame (x forward, y up, z right) and skinned with marching cubes.
import numpy as np
from skimage.measure import marching_cubes
from shape import mesh_ob, B, fix_normals


class Grid:
    def __init__(self, lo, hi, h):
        self.lo, self.h = np.array(lo, float), h
        n = [int(np.ceil((b - a) / h)) + 1 for a, b in zip(lo, hi)]
        ax = [lo[k] + np.arange(n[k]) * h for k in range(3)]
        self.x, self.y, self.z = np.meshgrid(*ax, indexing='ij')

    def mesh(self, name, d):
        v, f, _, _ = marching_cubes(d, 0.0, spacing=(self.h,) * 3)
        v = v + self.lo
        o = mesh_ob(name, [B(p) for p in v], [tuple(int(i) for i in t) for t in f])
        fix_normals(o)
        return o


def ell(x, y, z, c, r):
    """Ellipsoid (a good-enough distance near its surface)."""
    a, b, g = (x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]
    k0 = np.sqrt(a * a + b * b + g * g) + 1e-9
    k1 = np.sqrt((a / r[0]) ** 2 + (b / r[1]) ** 2 + (g / r[2]) ** 2) + 1e-9
    return k0 * (k0 - 1) / k1


def box(x, y, z, c, h, r=0.0):
    q = [np.abs(x - c[0]) - h[0] + r, np.abs(y - c[1]) - h[1] + r, np.abs(z - c[2]) - h[2] + r]
    return np.sqrt(sum(np.maximum(a, 0) ** 2 for a in q)) + np.minimum(np.maximum(q[0], np.maximum(q[1], q[2])), 0) - r


def cap(x, y, z, a, b, r):
    a, b = np.array(a, float), np.array(b, float)
    ab = b - a
    t = np.clip(((x - a[0]) * ab[0] + (y - a[1]) * ab[1] + (z - a[2]) * ab[2]) / (ab @ ab), 0, 1)
    return np.sqrt((x - a[0] - ab[0] * t) ** 2 + (y - a[1] - ab[1] * t) ** 2 + (z - a[2] - ab[2] * t) ** 2) - r


def rot(x, y, a, cx=0.0, cy=0.0):
    c, s = np.cos(a), np.sin(a)
    return cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c


def su(a, b, k):
    """Soft union."""
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def ss(a, b, k):
    """Soft cut: a with b taken away."""
    return -su(-a, b, k)


def si(a, b, k):
    """Soft overlap."""
    return -su(-a, -b, k)


def step(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
