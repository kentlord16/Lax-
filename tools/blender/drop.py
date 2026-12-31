# THE DROP: a supply crate knocked together out of planks, with steel on its corners and two straps holding the lid down.
# Two meshes: the box (prop_drop), and its lid (prop_droplid), stood on its own middle so the game can throw it about.
#   bl/bin/python tools/blender/append.py -- public/models/bag.bin drop
# Game local frame: x toward you, y up, z along it. Zones as in props.py: 1 the straps, 2 inside and the stencil, 3 rope,
# 4 the battens, 5 the planks, 6 the light in it (and what gets out round the lid).
import bpy, math, random
from mathutils import Matrix, Vector
from bag import letters
from props import B, DARK, LIGHT, METAL, TEAM, TRIM, WHITE, WOOD, box, cyl, pipe

HZ, HX, H, T = 1.55, 0.98, 1.42, 0.065
STRAP = 1.0


def nudge(o, r, k=1.0):
    """Nobody measured it: each plank's a hair out, one way or another."""
    c = sum((v.co for v in o.data.vertices), Vector()) / len(o.data.vertices)
    m = Matrix.Translation(c + Vector([(r.random() - 0.5) * 0.02 * k for _ in range(3)]))
    for ax in 'XYZ': m = m @ Matrix.Rotation((r.random() - 0.5) * 0.016 * k, 4, ax)
    o.data.transform(m @ Matrix.Translation(-c))
    return o


def nail(x, y, z, n):
    """The head of one, proud of the wood; `n` is the way it faces."""
    a = (x, y, z)
    return cyl(a, tuple(p + q * 0.016 for p, q in zip(a, n)), 0.026, METAL, 6)


def angle(sx, sy, sz, y, l=0.27):
    """A steel corner, wrapped round three sides, bolted."""
    t = 0.026
    x, z = sx * (HX + T + t), sz * (HZ + T + t)
    o = [box((x, y - sy * l / 2, z - sz * l / 2), (t, l / 2, l / 2), METAL, 0.012, 1), box((x - sx * l / 2, y - sy * l / 2, z), (l / 2, l / 2, t), METAL, 0.012, 1)]
    o.append(cyl((x, y - sy * 0.17, z - sz * 0.15), (x + sx * 0.05, y - sy * 0.17, z - sz * 0.15), 0.042, METAL, 6))
    o.append(cyl((x - sx * 0.15, y - sy * 0.17, z), (x - sx * 0.15, y - sy * 0.17, z + sz * 0.05), 0.042, METAL, 6))
    return o


def body():
    r = random.Random(7)
    o = []
    # stood on two runners
    for z in (-1.08, 1.08): o.append(box((0, 0.085, z), (HX, 0.085, 0.15), TRIM, 0.02, 1))
    n = 3
    h = (H - 0.17) / n
    for i in range(n):
        y = 0.17 + h * (i + 0.5)
        for s in (-1, 1):
            o.append(nudge(box((s * HX, y, 0), (T, h / 2 - 0.014, HZ + T), WOOD, 0.018, 1), r))
            o.append(nudge(box((0, y, s * HZ), (HX - T, h / 2 - 0.014, T), WOOD, 0.018, 1), r))
            for z in (-1.33, 1.33): o.append(nail(s * (HX + T * 2 + 0.05), y, z, (s, 0, 0)))
    for s in (-1, 1):
        # battens up the ends of the long sides, and a brace across the short ones
        for z in (-1.33, 1.33): o.append(nudge(box((s * (HX + T + 0.032), (H + 0.17) / 2, z), (0.034, (H - 0.17) / 2 - 0.02, 0.12), TRIM, 0.014, 1), r))
        b = box((0, 0, 0), (0.036, 0.94, 0.1), TRIM, 0.014, 1)
        # (laid along x from corner to corner)
        a = math.atan2(1.5, 1.0) * s
        b.data.transform(Matrix.Translation(B((0, 0.8, s * (HZ + T + 0.03)))) @ Matrix.Rotation(math.pi / 2, 4, 'Z') @ Matrix.Rotation(a, 4, 'X'))
        o.append(b)
        # something to carry it by
        z = s * (HZ + T + 0.05)
        o.append(pipe([(-0.42, 1.2, z), (-0.36, 1.06, z + s * 0.12), (-0.18, 0.95, z + s * 0.19), (0, 0.92, z + s * 0.21), (0.18, 0.95, z + s * 0.19), (0.36, 1.06, z + s * 0.12), (0.42, 1.2, z)], 0.05, WHITE, 8))
        for x in (-0.42, 0.42): o.append(cyl((x, 1.2, z - s * 0.03), (x, 1.2, z + s * 0.04), 0.085, METAL, 8))
    for sx in (-1, 1):
        for sz in (-1, 1):
            o += angle(sx, -1, sz, 0.15)
            o += angle(sx, 1, sz, H - 0.01)
    # the straps, round under it and up both sides, and the ratchet on each at the front
    for z in (-STRAP, STRAP):
        for s in (-1, 1): o.append(box((s * (HX + T + 0.022), H / 2 + 0.02, z), (0.018, H / 2 - 0.03, 0.115), TEAM, 0.008, 1))
        x = HX + T + 0.07
        o.append(box((x, 1.0, z), (0.05, 0.17, 0.15), METAL, 0.02, 1))
        o.append(box((x + 0.06, 1.05, z), (0.03, 0.07, 0.18), DARK, 0.015, 1))
        o.append(cyl((x + 0.04, 0.87, z - 0.17), (x + 0.04, 0.87, z + 0.17), 0.045, METAL, 8))
    # inside: dark down to where the light comes from
    d = 0.5
    for s in (-1, 1):
        o.append(box((s * (HX - T - 0.012), H - d / 2, 0), (0.01, d / 2, HZ - T), DARK))
        o.append(box((0, H - d / 2, s * (HZ - T - 0.012)), (HX - T, d / 2, 0.01), DARK))
    o.append(box((0, H - d, 0), (HX - T, 0.012, HZ - T), LIGHT))
    # what gets out round the lid
    for s in (-1, 1):
        o.append(box((s * (HX - 0.01), H + 0.012, 0), (0.045, 0.022, HZ), LIGHT))
        o.append(box((0, H + 0.012, s * (HZ - 0.01)), (HX, 0.022, 0.045), LIGHT))
    # LAX, sprayed on through a stencil: the long strokes have a bridge left in them
    V, F = letters('LAX')
    k = 1.36
    for s in (-1, 1):
        me = bpy.data.meshes.new('lax')
        x = s * (HX + T + 0.012)
        me.from_pydata([B((x, 0.76 + b * k, -s * a * k)) for a, b in V], [], F)
        me.update()
        q = bpy.data.objects.new('lax', me)
        bpy.context.collection.objects.link(q)
        q['zone'] = DARK
        o.append(q)
    return o


def lid():
    """Stood on its own middle: y 0 is where it meets the box."""
    r = random.Random(11)
    o = []
    n = 4
    w = (HX + T) * 2 / n
    for i in range(n): o.append(nudge(box((-(HX + T) + w * (i + 0.5), 0.1, 0), (w / 2 - 0.012, 0.06, HZ + T + 0.03), WOOD, 0.018, 1), r))
    # a rim that keeps it on, and two battens across the top
    for s in (-1, 1):
        o.append(box((s * (HX + T + 0.012), 0.08, 0), (0.03, 0.075, HZ + T + 0.03), TRIM, 0.012, 1))
        o.append(box((0, 0.08, s * (HZ + T + 0.03)), (HX + T, 0.075, 0.03), TRIM, 0.012, 1))
    for z in (-1.2, 0, 1.2):
        o.append(nudge(box((0, 0.195, z), (HX - 0.02, 0.04, 0.12), TRIM, 0.014, 1), r))
        for x in (-0.78, -0.26, 0.26, 0.78): o.append(nail(x, 0.234, z, (0, 1, 0)))
    for z in (-STRAP, STRAP):
        o.append(box((0, 0.178, z), (HX + T + 0.05, 0.014, 0.115), TEAM, 0.006, 1))
        for s in (-1, 1): o.append(box((s * (HX + T + 0.056), 0.085, z), (0.014, 0.1, 0.115), TEAM, 0.006, 1))
    for sx in (-1, 1):
        for sz in (-1, 1): o.append(box((sx * (HX - 0.05), 0.166, sz * (HZ - 0.05)), (0.16, 0.014, 0.17), METAL, 0.01, 1))
    # and what it looks like from underneath
    o.append(box((0, 0.03, 0), (HX - 0.02, 0.012, HZ - 0.02), DARK))
    return o
