# Headgear: the runner's helmet and the goalie's mask. Shells come from distance functions, cages from bent wire.
# Rigid on the head bone; positions are in the game's rest pose (head centre at HC).
import math
import numpy as np
import bpy
from shape import *
from sdf import *

HY = 3.45
HC = (0.09, HY + 2.12 + 0.88, 0)


def wire(pts, r=.021, seg=8, sub=3):
    st = [(*p, r, r, r, r, 2) for p in pts]
    d = [abs(pts[-1][k] - pts[0][k]) for k in range(3)]
    ax = (0, 1, 0) if d[2] >= d[1] else (0, 0, 1)
    return loft('wire', st, axis_x=ax, n=seg, sub=sub)


def outside(x, y, z):
    """A runner's helmet from the outside, without what's bolted on (from the middle of his head)."""
    az = np.abs(z)
    # rounder at the back, longer below the brim line down to the jaw
    o = ell(x + .035, np.where(y < 0, y / 1.22, y), z, (0, 0, 0), (.60, .545, .485))
    # the back flares off the neck
    o = su(o, ell(x, y, z, (-.30, -.30, 0), (.30, .20, .36)), .12)
    # crown: a broad raised band front to back, with a step each side
    return o - .020 * step(-az, -.155, -.125) * step(y, -.02, .12) - .010 * step(-az, -.30, -.27) * step(y, .02, .16)


def masked(x, y, z):
    """A goalie's mask, the same way."""
    az = np.abs(z)
    o = ell(x + .03, np.where(y < 0, y / 1.45, y), z, (0, 0, 0), (.62, .57, .52))
    # long jaw that juts forward to a blunt chin
    o = su(o, ell(x, y, z, (.20, -.45, 0), (.36, .34, .31)), .16)
    o = su(o, ell(x, y, z, (-.28, -.32, 0), (.32, .24, .40)), .12)
    # moulded lines: a brow, a ridge from the temple down to the chin, a raised crown
    o = o - .018 * step(-az, -.15, -.11) * step(y, .02, .2)
    return su(o, cap(x, y, az, (.40, .14, .36), (.46, -.62, .16), .05), .06)


def guard(x, y, z):
    """His helmet's ear and jaw guard: follows the cheek forward and down to the chin."""
    return box(x, y + (x - .1) * .42, np.abs(z) + .55 * np.maximum(0, x - .12) ** 1.6, (.12, -.325, .415), (.30, .12, .05), .045)


# Where they're open, on one side: from here to there over the shell, and that much either side of the line. Nobody cuts them: a hole comes
# out of thinning as a tear, and out of the bake with ragged edges, because its rays catch the walls. `vents()` in crew.py draws them.
SLOTS = {
    # two long ones over the crown, three slanted ones behind the ear, one at the back under where a stripe ends, the ear hole
    'sk': (lambda x, y, z: su(outside(x, y, z), guard(x, y, z), .05), (
        ((.30, .47, .205), (-.02, .56, .215), .030), ((-.14, .50, .215), (-.40, .36, .20), .030),
        *(((-.08 - k * .125, .20 - k * .01, .46), (-.16 - k * .125, .01 - k * .01, .46), .023) for k in range(3)),
        ((-.64, .0, .085), (-.63, -.13, .085), .024), ((.02, -.27, .47), (-.10, -.33, .47), .030))),
    # two over the crown, the ear hole, two either side of the chin
    'gk': (masked, (
        ((.28, .50, .22), (-.05, .585, .23), .030), ((-.18, .52, .23), (-.42, .37, .21), .030), ((.0, -.26, .50), (-.12, -.33, .50), .030),
        *(((.36 - k * .02, -.50 - k * .095, .30 - k * .04), (.24, -.50 - k * .095, .36 - k * .03), .022) for k in range(2)))),
}


def slots(kind, x, y, z):
    """How far these places on a shell are from the nearest of its vents. Less than nothing: in one."""
    f, every = SLOTS[kind]
    return np.min([slot(f, x, y, np.abs(z), a, b, r) for a, b, r in every], 0)


def helmet(h=.0125):
    """Shell with a raised crown, ear guards that sweep into a chin bar and a short peak."""
    g = Grid((-.72, -.78, -.62), (.86, .68, .62), h)
    x, y, z = g.x, g.y, g.z
    az = np.abs(z)
    yy = np.where(y < 0, y / 1.22, y)
    out, jaw = outside(x, y, z), guard(x, y, z)
    inn = out + .055
    chin = np.abs(np.sqrt((x - .02) ** 2 / .55 ** 2 + z ** 2 / .42 ** 2) - 1) * .46 - .034
    # (it runs up into the ear guard at the back)
    chin = np.maximum(chin, np.abs(y + .505 - .06 * az - .57 * np.maximum(0, .40 - x) ** 1.3) - .078)
    chin = si(chin, .12 - x, .05)
    # face opening: from the brow to the chin bar, narrower toward the mouth
    wid = .335 - .10 * step(-y, .15, .5)
    face = np.maximum(np.maximum(az - wid, y - .055 - .05 * step(az, .1, .33)), .02 - x)
    shell = np.maximum(out, -inn)
    shell = np.maximum(shell, -(y + .50 - .10 * step(x, -.3, .1)))        # neck line
    shell = ss(shell, face, .035)
    shell = su(shell, jaw, .05)
    shell = ss(shell, np.maximum(face, y + .0), .02)
    shell = su(shell, chin, .06)
    # peak: a short curved bill over the eyes
    px, py = rot(x, y, .20, .4, .12)
    bill = np.abs(py - .115 + .30 * z * z) - .021
    pl = (px - .22) ** 2 / .50 ** 2 + z ** 2 / .415 ** 2
    bill = np.maximum(bill, (np.sqrt(pl) - 1) * .42)
    bill = np.maximum(bill, .30 - px)
    shell = su(shell, bill, .03)
    ob = g.mesh('shell', shell)
    P = verts(ob) + np.array(HC)
    set_verts(ob, P)
    # a dark liner inside so the vents and the neck read as depth
    lin = ell(x + .035, yy, z, (0, 0, 0), (.535, .48, .425))
    lin = np.maximum(lin, -(lin + .05))
    lin = np.maximum(lin, -(y + .40))
    lin = ss(lin, np.maximum(np.maximum(az - .315, y - .035), .0 - x), .02)
    li = g.mesh('liner', lin)
    set_verts(li, verts(li) + np.array(HC))

    def zone(p):
        """Colour zone for a point of the shell: 8 helmet, 2 trim, 11 dark."""
        a, b, c = p[0] - HC[0], p[1] - HC[1], abs(p[2] - HC[2])
        if b < -.43 + .10 * c and a > .3: return 2                       # chin bar
        if c < .14 and b > .05 and not (a > .34 and b < .25): return 2    # crown band
        return 8
    return ob, li, zone


def cage(lo=0):
    """Bent wire: four bars across, three down. lo 1 is lighter, 2 the lightest."""
    W = []
    r = (.0195, .024, .03)[lo]
    sg = (8, 5, 3)[lo]
    def bow(y, a, half, rx, rz, n):
        return [(HC[0] + .02 + math.cos(t) * rx, HC[1] + y - .045 * (1 - math.cos(t)) , math.sin(t) * rz) for t in [half * (2 * i / (n - 1) - 1) for i in range(n)]]
    bars = [(-.045, 1.12, .635, .415), (-.17, 1.12, .655, .415), (-.295, 1.08, .64, .405), (-.415, 1.0, .60, .385)]
    if lo: bars = [bars[0], bars[2]] if lo == 2 else [bars[0], bars[1], bars[3]]
    for (y, half, rx, rz) in bars:
        W.append(wire(bow(y, 0, half, rx, rz, 9 if not lo else 6 if lo == 1 else 5), r, sg, 3 if not lo else 1))
    for z in ((-.14, 0, .14) if not lo else (0,)):
        k = math.sqrt(max(0, 1 - (z / .41) ** 2))
        W.append(wire([(HC[0] + .02 + (.60) * k, HC[1] + .075, z), (HC[0] + .02 + .655 * k, HC[1] - .05, z), (HC[0] + .02 + .675 * k, HC[1] - .18, z), (HC[0] + .02 + .655 * k, HC[1] - .32, z * .97), (HC[0] + .02 + .60 * k, HC[1] - .45, z * .92), (HC[0] + .02 + .55 * k, HC[1] - .52, z * .9)], r, sg, 3 if not lo else 1))
    return join(W, 'cage')


def mask(h=.0135):
    """The goalie's mask: one painted shell from crown to chin, a cat-eye window, a plate under the jaw."""
    g = Grid((-.72, -.95, -.64), (.86, .70, .64), h)
    x, y, z = g.x, g.y, g.z
    az = np.abs(z)
    yy = np.where(y < 0, y / 1.45, y)
    out = masked(x, y, z)
    inn = out + .06
    win = np.maximum(np.maximum(az - (.33 - .15 * step(-y, .15, .46)), y - .10 - .06 * step(az, .12, .32)), -(y + .46))
    win = np.maximum(win, .05 - x)
    shell = np.maximum(out, -inn)
    shell = np.maximum(shell, -(y + .74 - .30 * step(-x, -.25, .2)))
    shell = ss(shell, win, .035)
    ob = g.mesh('shell', shell)
    set_verts(ob, verts(ob) + np.array(HC))
    lin = ell(x + .03, yy, z, (0, 0, 0), (.55, .50, .45))
    lin = np.maximum(lin, -(lin + .05)); lin = np.maximum(lin, -(y + .55))
    lin = ss(lin, np.maximum(np.maximum(az - .315, y - .09), .0 - x), .02)
    li = g.mesh('liner', lin)
    set_verts(li, verts(li) + np.array(HC))

    def zone(p):
        a, b, c = p[0] - HC[0], p[1] - HC[1], abs(p[2] - HC[2])
        if c < .13 and b > .14: return 2
        if b < -.50 and a > .1: return 2
        # a flash of trim sweeping back from the temple
        if a < .42 and abs(b + .02 - (.30 - a) * .30) < .055 + (.3 - a) * .05 and c > .2 and a < .3: return 2
        return 8
    return ob, li, zone


def mask_cage(lo=0):
    W = []
    r = (.02, .024, .03)[lo]
    sg = (8, 5, 3)[lo]
    n = (9, 6, 5)[lo]
    def bow(y, half, rx, rz):
        return [(HC[0] + .02 + math.cos(t) * rx, HC[1] + y, math.sin(t) * rz) for t in [half * (2 * i / (n - 1) - 1) for i in range(n)]]
    rows = [(.075, .92, .66, .44), (-.07, .95, .69, .43), (-.33, .72, .67, .36), (-.44, .55, .64, .33)]
    if lo: rows = rows[:3] if lo == 1 else [rows[1], rows[2]]
    for y, half, rx, rz in rows: W.append(wire(bow(y, half, rx, rz), r, sg, 3 if not lo else 1))
    for z in ((-.24, -.12, 0, .12, .24) if not lo else (-.15, .15) if lo == 1 else (0,)):
        k = math.sqrt(max(0, 1 - (z / .44) ** 2))
        W.append(wire([(HC[0] + .02 + .64 * k, HC[1] + .14, z), (HC[0] + .02 + .69 * k, HC[1] + .0, z), (HC[0] + .02 + .71 * k, HC[1] - .16, z * .97), (HC[0] + .02 + .69 * k, HC[1] - .33, z * .85), (HC[0] + .02 + .63 * k, HC[1] - .47, z * .7)], r, sg, 3 if not lo else 1))
    return join(W, 'cage')


def dangler():
    """The clear-to-grey plate that hangs off a goalie's chin."""
    o = rbox('dang', (0, 0, 0), (.016, .15, .19), .9, seg=2)
    P = verts(o)
    P[:, 0] -= (P[:, 2] ** 2) * 1.2
    set_verts(o, P + np.array((HC[0] + .43, HC[1] - .88, 0)))
    return o


if __name__ == '__main__':
    import sys
    a = sys.argv[sys.argv.index('--') + 1:]
    fresh()
    import face as facemod
    if a[1] == 'helmet':
        ob, li, z = helmet(); c = cage()
    else:
        ob, li, z = mask(); c = mask_cage(); dangler()
    F = facemod.face(HY)
    # preview colours
    me = ob.data
    cols = {8: (.70, .05, .04), 2: (.9, .88, .82), 11: (.02, .02, .02)}
    for k, cc in cols.items():
        m = bpy.data.materials.new('z%d' % k); m.use_nodes = True
        b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*cc, 1); b.inputs['Roughness'].default_value = .3
        me.materials.append(m)
    ks = list(cols)
    for p in me.polygons: p.material_index = ks.index(z(G(p.center)))
    print('shell', len(me.vertices), 'liner', len(li.data.vertices), 'cage', len(c.data.vertices))
    bpy.ops.wm.save_as_mainfile(filepath=a[0])
