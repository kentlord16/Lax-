# The box goalie: a wall of padding. Upper body armour under an oversized jersey, pants, boards on both legs, a mask.
import math
import numpy as np
import bpy, bmesh
from shape import *
from sdf import *
import skater, lids

G_ = 1.18


def armour(J):
    P = [loft('torso', [(0, 3.0, 0, .46, .50, .72, .72, 2.6), (0, 3.45, 0, .56, .58, .86, .86, 2.6), (.02, 3.9, 0, .64, .54, .90, .90, 2.7), (.05, 4.4, 0, .76, .56, .98, .98, 2.8),
                        (.06, 4.9, 0, .82, .62, 1.08, 1.08, 2.8), (.05, 5.25, 0, .74, .62, 1.10, 1.10, 2.7), (.02, 5.46, 0, .54, .56, .93, .93, 2.3), (.0, 5.60, 0, .36, .43, .62, .62, 2.1), (.02, 5.78, 0, .24, .27, .30, .30, 2)], n=40)]
    for s in (-1, 1):
        sh, el, hd = (skater.mir(J[k], s) for k in ('sh', 'el', 'hand'))
        P.append(rbox('cap', (0, 5.36, s * 1.02), (.52, .25, .50), .85, rot=(s * .26, 0, 0)))
        P.append(loft('arm', [(*lerp(sh, el, .0), .42, .42, .40, .40, 2.5), (*lerp(sh, el, .3), .48, .45, .47, .42, 2.6), (*lerp(sh, el, .75), .44, .42, .43, .38, 2.6), (*lerp(sh, el, 1.0), .40, .40, .41, .36, 2.5),
                              # (and as big round as the cuffs of his gloves, for the sleeves to lie over)
                              (*lerp(el, hd, .25), .385, .385, .385, .36, 2.2), (*lerp(el, hd, .58), .385, .385, .385, .37, 2), (*lerp(el, hd, .66), .25, .25, .25, .25, 2), (*lerp(el, hd, .8), .2, .2, .2, .2, 2)], side=s, n=28))
        P.append(skater.leg(s, .03, 28, 3))
    return P


def pants(J):
    P = [loft('p', [(0, 2.50, 0, .20, .26, .10, .10, 2), (0, 2.66, 0, .42, .50, .38, .38, 2.2), (0, 2.88, 0, .55, .62, .76, .76, 2.5), (0, 3.3, 0, .66, .70, .96, .96, 2.6), (0, 3.7, 0, .66, .62, .94, .94, 2.5), (0, 4.1, 0, .60, .56, .86, .86, 2.4)], n=40)]
    for s in (-1, 1):
        P.append(loft('l', [(0, 3.3, s * .44, .62, .64, .54, .36, 2.5), (.02, 2.7, s * .51, .64, .64, .55, .41, 2.4), (.04, 2.2, s * .54, .62, .62, .55, .42, 2.3), (.05, 1.7, s * .55, .61, .61, .56, .42, 2.3)], side=s, n=30))
    o = remesh(join(P, 'shorts'), .042, 4)
    vol = copy(o, 'vol')
    cut_off(o, (0, 3.95, 0), (0, 1, 0)); cut_off(o, (0, 2.12, 0), (0, -1, 0))
    skater.keep_pre(o)
    col = skater.legroom(.05)
    cloth(o, col, skater.waist(3.6), frames=34, bend=14, tens=18, comp=10, shrink=-.05)
    bpy.data.objects.remove(col)
    skater.crotch(o)
    return o, vol


def jersey(J, body, vol, hem=3.12):
    v2 = copy(vol, 'v2'); set_verts(v2, verts(v2) * np.array([1.04, 1, 1.04]))
    col = remesh(join([copy(body, 'jc'), v2], 'jcol'), .055, 2)
    P = [loft('j', [(0, 2.85, 0, .82, .84, 1.12, 1.12, 2.6), (0, 3.4, 0, .82, .82, 1.12, 1.12, 2.6), (.03, 4.0, 0, .84, .72, 1.10, 1.10, 2.7), (.06, 4.5, 0, .90, .70, 1.12, 1.12, 2.7),
                    (.06, 4.95, 0, .92, .72, 1.18, 1.18, 2.7), (.05, 5.28, 0, .80, .70, 1.16, 1.16, 2.6), (.02, 5.52, 0, .59, .61, .98, .98, 2.3), (.01, 5.66, 0, .43, .49, .68, .68, 2.1), (.01, 5.80, 0, .33, .38, .45, .45, 2), (.01, 5.93, 0, .24, .28, .30, .30, 2)], n=48)]
    for s in (-1, 1):
        sh, el, hd = (skater.mir(J[k], s) for k in ('sh', 'el', 'hand'))
        P.append(rbox('cap', (0, 5.37, s * 1.02), (.56, .285, .54), .85, rot=(s * .26, 0, 0)))
        P.append(loft('s', [(*lerp(sh, el, .04), .44, .44, .40, .40, 2.4), (*lerp(sh, el, .3), .53, .50, .52, .46, 2.5), (*lerp(sh, el, .75), .50, .48, .49, .44, 2.5), (*lerp(sh, el, 1.0), .48, .47, .48, .43, 2.4),
                            (*lerp(el, hd, .25), .465, .46, .465, .43, 2.3), (*lerp(el, hd, .47), .45, .45, .45, .43, 2.1), (*lerp(el, hd, .56), .45, .45, .45, .43, 2.1)], side=s, n=30))
    o = remesh(join(P, 'jersey'), .05, 3)
    cut_off(o, (0, hem, 0), (0, -1, 0))
    skater.neckline(o, .05)
    for s in (-1, 1):
        el, hd = skater.mir(J['el'], s), skater.mir(J['hand'], s)
        d = tuple(hd[k] - el[k] for k in range(3)); ce = lerp(el, hd, .44)
        cut_off(o, ce, d, near=lambda p, ce=ce: math.dist(p, ce) < .55)
    skater.keep_pre(o)
    cloth(o, col, lambda p: max(0.0, min(1.0, (p[1] - 5.2) / .22)), frames=42, bend=10, tens=16, comp=8, shrink=-.05)
    bpy.data.objects.remove(col)
    skater.settle(o, 2)
    return o


def board(h=.022, breaks=True, straps=True):
    """A leg guard: a flat padded face with a break at the knee, an outer roll, straps round the back. Right leg."""
    g = Grid((-.55, -.60, -.70), (.75, 2.95, .70), h)
    x, y, z = g.x, g.y, g.z
    # follows the shin: straight, tipped back a little at the thigh
    cx = .05 - .02 * y
    face = box(x - cx, y, z, (.26, 1.10, .0), (.135, 1.52, .44), .10)
    # rounds across, so it isn't a plank
    face = face + .16 * z * z
    wing_o = box(x - cx, y, z, (.05, 1.02, .40), (.30, 1.36, .085), .08)
    wing_i = box(x - cx, y, z, (.08, .90, -.36), (.25, 1.18, .065), .06)
    roll = cap(x - cx, y, z, (.40, -.28, .36), (.40, 2.45, .36), .105)
    d = su(su(face, wing_o, .08), wing_i, .06)
    d = su(d, roll, .05)
    # stitched breaks: above and below the knee and across the shin
    # (the one over the knee is where it hinges, so it's wider: it opens when he crouches, and he's always crouching)
    for yy, w in ((1.36, .05), (1.94, .13), (.62, .032), (2.42, .032), (.02, .032)) if breaks else ():
        d = ss(d, np.maximum(np.abs(y - yy) - w * .5, .30 - (x - cx)), .05)
    # room for the shoe (his leg just sits in the back of it: hollowed out for that, the breaks were thin enough for the
    # inside to come through when he bends his knees)
    foot = ell(x, y, z, (.20, -.42, 0), (.55, .32, .30))
    d = ss(d, foot, .05)
    d = np.maximum(d, -(x + .16))
    o = g.mesh('board', d)
    set_verts(o, verts(o) + np.array([0, 0, .38]))
    parts = [o]
    for yy in (.25, .95, 1.65, 2.3) if straps else ():
        parts.append(skater.ring_tube('strap', [(-.02 + math.cos(a) * .30, yy, .38 + math.sin(a) * .34) for a in [2 * math.pi * k / 24 for k in range(24)]], .036, 8))
    return join(parts, 'board')


def far_board():
    """
    The guard for further away, with a spot of its own on the map. Thinned out from the near one it fell apart: that one's map is in so
    many pieces that hardly an edge can go, so the flat of it went instead, and from across the floor he'd none on at all.
    The breaks in it are only shade. It bends where the near one does.
    """
    o = board(.04, False, False); decimate(o, 110)
    bm = bmesh.new(); bm.from_mesh(o.data)
    for y in (1.87, 2.01): bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, y), plane_no=(0, 0, 1))
    bm.to_mesh(o.data); bm.free()
    return o


def belts(ob):
    """Only the straps of a guard: everything that isn't its biggest piece."""
    o = copy(ob, 'belts'); bm = bmesh.new(); bm.from_mesh(o.data)
    parts, seen = [], set()
    for v in bm.verts:
        if v in seen: continue
        seen.add(v); part = [v]
        for q in part:
            for e in q.link_edges:
                w = e.other_vert(q)
                if w not in seen: seen.add(w); part.append(w)
        parts.append(part)
    bmesh.ops.delete(bm, geom=max(parts, key=len), context='VERTS')
    bm.to_mesh(o.data); bm.free()
    return o


def build():
    import crew
    J = skater.joints(True)
    bd = remesh(join(armour(J), 'bodycol'), .055, 2)
    pa, vol = pants(J)
    je = jersey(J, bd, vol)
    co = skater.collar(je)
    bpy.data.objects.remove(vol); bpy.data.objects.remove(bd)
    hi = {'jersey': je, 'shorts': pa, 'collar': co, 'leg': skater.leg(1), 'board': board(), 'glove': skater.glove(J)}
    P = verts(hi['glove']); c = np.array(J['hand']); set_verts(hi['glove'], (P - c) * crew.GLOVES + c)
    for k, o in skater.shoe(J).items(): hi['shoe_' + k] = o
    hi['neck'] = loft('neck', skater.NECKROWS, n=28)
    ob, li, _ = lids.mask()
    hi['shell'], hi['liner'], hi['dang'] = ob, li, lids.dangler()
    return hi


def low(hi):
    import crew
    J = skater.joints(True)
    low, pairs = {}, {}
    o = copy(hi['jersey'], 'jersey'); decimate(o, 2600); crew.plug(o); crew.unwrap_split(o, .02); crew.seams(o, J)
    crew.paint(o, crew.code(crew.JER, crew.FRONT))
    c = []
    for p in o.data.polygons:
        g = G(p.center)
        c.append(crew.code(crew.JER, crew.SLEEVE if crew.is_sleeve(g, J) else crew.FRONT if g[0] > .02 else crew.BACK))
    o.data.attributes['code'].data.foreach_set('value', c)
    low['jersey'] = o; pairs['jersey'] = ['jersey', 'collar']
    o = copy(hi['shorts'], 'shorts'); decimate(o, 900); crew.unwrap_split(o, -.02); crew.paint(o, crew.code(crew.SHORTS, crew.LEGS)); low['shorts'] = o; pairs['shorts'] = ['shorts']
    crew.low_neck(low, pairs, hi, J)
    L = [list(s) for s in skater.LEG]
    R = [crom(L, y) for y in (1.6, 2.6, 3.6, 4.4, 5.0, 5.7, 6.9, 8.2, 9.5, 11.0, 12.5)]
    # (only the back of it ever shows, between the straps: the front stays well inside the board when he bends his knees)
    R = [(x, y, z, f * (1 - .5 * float(smooth01(np.array(y), 2.9, 2.5))), *r) for x, y, z, f, *r in R]
    o, m = crew.rows_loft(crew.tuck(R), 10); crew.paint(o, crew.code(crew.SOCK)); low['leg'] = o
    o = copy(hi['board'], 'board'); decimate(o, 900); crew.unwrap_smart(o, 60); crew.paint(o, crew.code(crew.PAD, crew.LID)); low['board'] = o; pairs['board'] = ['board']
    o = far_board(); crew.unwrap_smart(o, 60); crew.paint(o, crew.code(crew.PAD, crew.LID)); low['far'] = o; pairs['far'] = ['board']
    low['glove'], pairs['glove'] = crew.low_glove(hi['glove'], 1500), ['glove']
    crew.low_shoe(low, pairs, hi)
    crew.low_lid(low, pairs, hi, lids.masked, 1150)
    o = copy(hi['dang'], 'dang'); decimate(o, 80); crew.paint(o, crew.code(crew.CAGE)); low['dang'] = o
    return low, pairs, J
