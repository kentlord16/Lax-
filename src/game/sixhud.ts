// What's on the glass in SIX DOWN. From out front (they're your six): where each one's going and whether he's going to get
// there, what he did about it, and what's left of them all at the end. From in net it's what Barrage has, and a count.
import { type Note, type Shot, ringAt } from '../barrage';
import { type Aim, type CardId, type Mark, SAME, SIX, type SixNet, type Tried, cardOf, lay } from '../six';
import { BarrageHud } from './barragehud';
import { edges } from '../fit';
import { CALM } from './fx';
import type { NetFront } from './netfront';
import { INK, back, cl, word } from './plates';

type G2 = CanvasRenderingContext2D;
export const IN = '#2bff7a';
export const NEAR = '#ffd23f';
export const NO = '#aeb4c0';
export const markCol = (t: Tried | undefined) => (t ? { in: IN, near: NEAR, no: NO }[t.m] : '#ffffff');
/** Seconds what he did stays up. */
const SAY = 1.15;

/** What's being laid out: where they all go, which of them's in hand (and is there a thumb on it), and how the same one went the
 *  last time, with where he'd got to. */
export interface Plan {
  l: readonly (Aim | null)[];
  cur: number;
  held: boolean;
  went: readonly (Tried | undefined)[];
  /** What he did about whatever was there last time, moved or not. */
  his: Tried | undefined;
  /** The one it's too near. */
  near: number;
  /** Against a friend: where all the ones before today went, and what became of them. */
  past?: readonly { y: number; z: number; m: Mark }[];
}

export class SixHud extends BarrageHud {
  private said: { at: number; y: number; z: number; txt: string; sub: string; c: string; big: boolean }[] = [];
  private end = -1;
  private hurt = -9;
  /** What the count at the end's called. */
  word = 'DOWN';
  plan: Plan | null = null;
  /** When each of them was put down: it settles there. */
  private put: number[] = [];

  constructor(
    readonly S: SixNet,
    front: NetFront,
  ) {
    super(S, front);
  }

  note(n: Note, t: number) {
    const out = this.front.view.way < 0;
    if (n.k === 'wave') {
      this.said.length = this.pops.length = 0;
      this.end = -1;
      return;
    }
    if (!out) super.note(n, t);
    if (n.k === 'lie' && out) this.pops.push({ at: t, y: n.q.lie![0], z: n.q.lie![1], k: 'lie', col: '#ffffff' });
    if (n.k !== 'save' && n.k !== 'goal' && n.k !== 'boom') return;
    const { q } = n;
    const r = this.S.tried[q.i!];
    const gone = n.k !== 'save';
    if (out) {
      this.pops.push({ at: t, y: q.y, z: q.z, k: gone ? 'goal' : n.k === 'save' && n.how === 'left' ? 'left' : 'save', col: markCol(r) });
      this.said.push({ at: t, y: q.y, z: q.z, txt: r?.why || (gone ? 'IN' : 'STOPPED'), sub: '', c: gone ? IN : r?.m === 'near' ? NEAR : '#e4e7ee', big: gone });
    } else {
      if (gone) this.hurt = t;
      const tag = n.k === 'save' ? n.tags[0]?.[0] || '' : '';
      this.said.push({ at: t, y: q.y, z: q.z, txt: gone ? (n.k === 'boom' ? 'THAT WAS HOT' : 'IN') : n.k === 'save' && n.how === 'left' ? 'LEFT IT' : tag || 'STOPPED', sub: '', c: gone ? '#ff5a48' : IN, big: !!tag });
    }
    while (this.said.length > 4) this.said.shift();
  }

  /** One of yours on its way: a number, a ring closing on it, and green if he's not going to be there. */
  private mine(g: G2, q: Shot, ui: number, clock: number) {
    const V = this.front.view;
    const [ry, rz] = ringAt(q, clock);
    const [x, y, k] = V.toGlass(ry, rz);
    const [x1, y1] = V.toGlass(q.y, q.z);
    const u = cl((q.at - clock) / Math.max(0.1, q.at - q.tell));
    const inn = cl((clock - q.tell) / 0.1);
    const d = Math.hypot(this.front.y - q.y, this.front.z - q.z);
    const late = q.at - clock < 0.3;
    const had = q.hot ? d > 1.4 : d < 1.5;
    const col = late ? (had ? '#ff5a48' : IN) : '#ffffff';
    const r0 = k * 0.5;
    g.save();
    g.globalAlpha = inn;
    // (it's not where it looks: here's where it's really going)
    if (Math.hypot(x - x1, y - y1) > 4) {
      g.setLineDash([5 * ui, 5 * ui]);
      g.lineWidth = 2.5 * ui;
      g.strokeStyle = 'rgba(255,255,255,0.7)';
      g.beginPath();
      g.arc(x1, y1, r0, 0, 7);
      g.moveTo(x, y);
      g.lineTo(x1, y1);
      g.stroke();
      g.setLineDash([]);
    }
    g.translate(x, y);
    g.beginPath();
    g.arc(0, 0, r0 + u * k * 1.7, 0, 7);
    g.lineWidth = 6 * ui;
    g.strokeStyle = 'rgba(12,13,16,0.5)';
    g.stroke();
    g.lineWidth = 3.4 * ui;
    g.strokeStyle = q.hot ? '#ff3a1e' : col;
    g.stroke();
    g.restore();
    this.disc(g, x, y, r0, q.i!, q.hot ? '#ff3a1e' : cardOf(this.S.l[q.i!].k).c, ui, inn);
  }

  /** A number in a circle. */
  private disc(g: G2, x: number, y: number, r: number, i: number, c: string, ui: number, a = 1, dull = false) {
    g.save();
    g.globalAlpha *= a;
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fillStyle = dull ? 'rgba(12,13,16,0.5)' : 'rgba(12,13,16,0.72)';
    g.fill();
    g.lineWidth = 6 * ui;
    g.strokeStyle = INK;
    g.stroke();
    g.lineWidth = 3.4 * ui;
    g.strokeStyle = c;
    g.stroke();
    g.textAlign = 'center';
    word(g, String(i + 1), x, y + 1 * ui, r * 1.15, dull ? c : '#fff', 0.16);
    g.restore();
  }

  /** What became of the ones that have been: they stay where they went. */
  private been(g: G2, ui: number, t: number) {
    const V = this.front.view;
    this.S.tried.forEach((r, i) => {
      const q = this.S.l[i];
      if (!r || !q) return;
      const [x, y, k] = V.toGlass(q.y, q.z);
      const since = this.said.find((s) => s.y === q.y && s.z === q.z);
      const e = since ? cl((t - since.at) / 0.3) : 1;
      if (e <= 0) return;
      this.disc(g, x, y, k * 0.36, i, markCol(r), ui, 0.9 * e, true);
    });
  }

  /** The way one of them goes, for the ones that don't just go there. */
  private path(g: G2, q: Aim, ui: number, t: number, col: string) {
    const V = this.front.view;
    const s = lay([q], this.S.seed)[0];
    const to = V.toGlass(q.y, q.z);
    const k = to[2];
    const pts: [number, number][] = [];
    if (q.k === 'hop') {
      const [x, y] = V.toGlass(q.y, 0.05);
      for (let i = 0; i <= 8; i++) pts.push([x + (Math.sign(q.y || 1) * k * 1.5 * (8 - i)) / 8, y - Math.sin((i / 8) * Math.PI * 0.5 + Math.PI * 0.5) * k * 1.3]);
      pts.push([to[0], to[1]]);
    } else if (q.k === 'lob') {
      const sd = -Math.sign(q.y || 1);
      for (let i = 0; i <= 14; i++) {
        const e = i / 14;
        const [x, y] = V.toGlass(q.y + sd * 4.6 * (1 - e), q.z);
        pts.push([x, y - 4 * e * (1 - e) * k * 3.2]);
      }
    } else if (q.k === 'spin' && s.bend) {
      const a = V.toGlass(s.bend[0], s.bend[1]);
      for (let i = 0; i <= 12; i++) {
        const e = i / 12;
        pts.push([a[0] + (to[0] - a[0]) * e * e, a[1] + (to[1] - a[1]) * e]);
      }
    } else if (q.k === 'fake' && s.lie) {
      const a = V.toGlass(s.lie[0], s.lie[1]);
      g.setLineDash([4 * ui, 5 * ui]);
      g.beginPath();
      g.arc(a[0], a[1], k * 0.42, 0, 7);
      g.lineWidth = 2.6 * ui;
      g.strokeStyle = col;
      g.stroke();
      g.setLineDash([]);
      pts.push([a[0], a[1]], [to[0], to[1]]);
    } else if (q.k === 'cross' && s.via !== undefined) {
      const sd = Math.sign(q.y || 1);
      pts.push([to[0] - sd * V.way * k * 4.2, to[1] + k * 0.3], [to[0] + sd * V.way * k * 1.7, to[1] + k * 0.3], [to[0], to[1]]);
    } else return;
    const cut = k * 0.52;
    const L = Math.hypot(pts[pts.length - 1][0] - pts[pts.length - 2][0], pts[pts.length - 1][1] - pts[pts.length - 2][1]);
    const [ax, ay] = pts[pts.length - 2];
    const e = Math.max(0, 1 - cut / Math.max(1, L));
    pts[pts.length - 1] = [ax + (to[0] - ax) * e, ay + (to[1] - ay) * e];
    g.lineJoin = 'round';
    for (const [w, c] of [
      [6, 'rgba(12,13,16,0.6)'],
      [2.8, col],
    ] as [number, string][]) {
      g.setLineDash([9 * ui, 6 * ui]);
      g.lineDashOffset = -t * 34 * ui;
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.lineWidth = w * ui;
      g.strokeStyle = c;
      g.stroke();
    }
    g.setLineDash([]);
  }

  /** In net: how many there've been, how many of them you stopped, and how many are still to come. */
  private count(g: G2, W: number, ui: number, t: number) {
    const { S } = this;
    const [r, gap, y] = [8.5 * ui, 25 * ui, 20 * ui];
    g.fillStyle = 'rgba(12,13,16,0.72)';
    g.beginPath();
    g.roundRect(W / 2 - gap * 3 - 7 * ui, y - 15 * ui, gap * 6 + 14 * ui, 30 * ui, 15 * ui);
    g.fill();
    for (let i = 0; i < SIX; i++) {
      const q = S.tried[i];
      const x = W / 2 + (i - 2.5) * gap;
      const since = q ? this.said.find((s) => s.y === S.l[i].y && s.z === S.l[i].z) : undefined;
      const k = since ? 1 + 0.8 * (1 - cl((t - since.at) / 0.3)) : 1;
      g.beginPath();
      g.arc(x, y, r * k, 0, 7);
      g.fillStyle = !q ? 'rgba(255,255,255,0.12)' : q.m === 'in' ? '#ff4a3a' : IN;
      g.fill();
      if (!q) {
        g.lineWidth = 1.6 * ui;
        g.strokeStyle = 'rgba(255,255,255,0.5)';
        g.stroke();
        continue;
      }
      g.lineWidth = 2.6 * ui;
      g.lineCap = 'round';
      g.strokeStyle = INK;
      g.beginPath();
      const e = 3.6 * ui;
      if (q.m === 'in') g.moveTo(x - e, y - e), g.lineTo(x + e, y + e), g.moveTo(x + e, y - e), g.lineTo(x - e, y + e);
      else g.moveTo(x - e * 1.1, y + e * 0.1), g.lineTo(x - e * 0.2, y + e * 0.9), g.lineTo(x + e * 1.2, y - e * 0.8);
      g.stroke();
    }
  }

  /** All of them, where they've been put. */
  private laid(g: G2, P: Plan, ui: number, t: number) {
    const V = this.front.view;
    const c = P.l[P.cur];
    // what's been tried on them before: green went in
    for (const q of P.past || []) {
      const [x, y, k] = V.toGlass(q.y, q.z);
      g.beginPath();
      g.arc(x, y, k * 0.17, 0, 7);
      g.fillStyle = q.m === 'in' ? 'rgba(43,255,122,0.62)' : 'rgba(255,90,72,0.5)';
      g.fill();
      g.lineWidth = 1.5 * ui;
      g.strokeStyle = 'rgba(12,13,16,0.75)';
      g.stroke();
    }
    // where he'd got to with this one
    if (P.his) {
      const [x, y, k] = V.toGlass(P.his.y, P.his.z);
      g.save();
      g.setLineDash([5 * ui, 6 * ui]);
      g.lineDashOffset = t * 12 * ui;
      g.beginPath();
      g.arc(x, y, k * 1.5, 0, 7);
      g.fillStyle = 'rgba(255,90,72,0.13)';
      g.fill();
      g.lineWidth = 2.4 * ui;
      g.strokeStyle = 'rgba(255,120,104,0.95)';
      g.stroke();
      g.setLineDash([]);
      g.textAlign = 'center';
      // (over it or under it: whichever hasn't one of the six lying there)
      const tx = Math.max(60 * ui, Math.min(V.W - 60 * ui, x));
      const ty = (low: boolean) => (low ? y + k * 1.5 + 9 * ui : y - k * 1.5 - 9 * ui);
      const taken = (low: boolean) =>
        P.l.some((q) => {
          if (!q) return false;
          const [a, b] = V.toGlass(q.y, q.z);
          return Math.abs(a - tx) < 62 * ui && Math.abs(b - ty(low)) < 22 * ui;
        });
      // (and not down behind the cards)
      const off = ty(true) > V.H * 0.834 - 16 * ui - edges().b;
      const low = P.his.z < 2.6 && !off;
      word(g, 'HE GOT TO HERE', tx, ty(taken(low) && !off && !taken(!low) ? !low : low), 12.5 * ui, '#ff9a8c', 0.24);
      g.restore();
    }
    if (c) this.path(g, c, ui, t, cardOf(c.k).c);
    if (c && P.near >= 0) {
      const a = P.l[P.near]!;
      const [x, y] = V.toGlass(c.y, c.z);
      const [x1, y1, k] = V.toGlass(a.y, a.z);
      g.save();
      g.beginPath();
      g.arc(x1, y1, k * SAME, 0, 7);
      g.fillStyle = 'rgba(255,74,58,0.16)';
      g.fill();
      g.lineWidth = 3 * ui;
      g.strokeStyle = '#ff4a3a';
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x1, y1);
      g.stroke();
      g.restore();
    }
    const order = P.l.map((_, i) => i).filter((i) => i !== P.cur);
    if (c) order.push(P.cur);
    for (const i of order) {
      const q = P.l[i];
      if (!q) {
        delete this.put[i];
        continue;
      }
      const e = cl((t - (this.put[i] ??= t)) / 0.2);
      const [x, y, k] = V.toGlass(q.y, q.z);
      const on = i === P.cur;
      const w = P.went[i];
      const r = k * (on ? 0.5 + (P.held ? 0.08 : Math.sin(t * 5) * 0.02) : 0.4) * (1.7 - 0.7 * back(e));
      const col = cardOf(q.k as CardId).c;
      g.save();
      g.globalAlpha = Math.min(1, 0.2 + e);
      if (on) {
        g.beginPath();
        g.arc(x, y, r + (6 + (P.held ? 5 : 0)) * ui, 0, 7);
        g.lineWidth = 2 * ui;
        g.strokeStyle = 'rgba(255,255,255,0.85)';
        g.stroke();
      }
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fillStyle = !w ? 'rgba(12,13,16,0.78)' : w.m === 'in' ? 'rgba(9,92,44,0.94)' : w.m === 'near' ? 'rgba(122,92,6,0.94)' : 'rgba(58,60,68,0.94)';
      g.fill();
      g.lineWidth = 6 * ui;
      g.strokeStyle = INK;
      g.stroke();
      g.lineWidth = 3.4 * ui;
      g.strokeStyle = col;
      g.stroke();
      g.textAlign = 'center';
      word(g, String(i + 1), x, y + 1 * ui, r * 1.15, '#fff', 0.16);
      g.restore();
    }
    if (c && P.near >= 0) {
      const [x, y, k] = V.toGlass(c.y, c.z);
      g.textAlign = 'center';
      const txt = `HE’LL REMEMBER NUMBER ${P.near + 1}`;
      g.font = `italic ${Math.round(14 * ui)}px "Anton", "Lax Marks", Impact, "Arial Black", sans-serif`;
      const half = g.measureText(txt).width / 2 + 8 * ui;
      word(g, txt, Math.max(half, Math.min(V.W - half, x)), c.z > 3 ? y + k * 0.95 : y - k * 0.95, 14 * ui, '#ff8a7c', 0.24);
    }
  }

  draw(g: G2, W: number, H: number, ui: number, t: number, u: number, _inset: { l: number; r: number }) {
    const { S, front } = this;
    const V = front.view;
    const dt = this.T < 0 ? 0 : Math.max(0, Math.min(0.1, t - this.T));
    this.T = t;
    const clock = S.t - (1 - u) / 60;
    const out = V.way < 0;
    g.save();
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    const h = (t - this.hurt) / 0.5;
    if (h >= 0 && h < 1) {
      const q = g.createRadialGradient(W / 2, H * 0.55, H * 0.35, W / 2, H * 0.55, W * 0.62);
      q.addColorStop(0, 'rgba(255,40,20,0)');
      q.addColorStop(1, `rgba(230,24,16,${0.7 * (1 - h) ** 1.5 * CALM.flash})`);
      g.fillStyle = q;
      g.fillRect(0, 0, W, H);
    }
    const l = S.rings.filter((q) => q.tell <= clock);
    if (out) {
      if (S.idle && this.plan) this.laid(g, this.plan, ui, t);
      else if (!S.idle || S.tried.length) this.been(g, ui, t);
      if (!S.idle) {
        // as far as he can get to from where he is
        const [x, y, k] = V.toGlass(front.y, front.z);
        g.beginPath();
        g.arc(x, y, k * 1.5, 0, 7);
        g.fillStyle = 'rgba(255,255,255,0.07)';
        g.fill();
        g.lineWidth = 1.6 * ui;
        g.setLineDash([4 * ui, 6 * ui]);
        g.strokeStyle = 'rgba(255,255,255,0.42)';
        g.stroke();
        g.setLineDash([]);
        for (let i = l.length - 1; i >= 0; i--) this.mine(g, l[i], ui, clock);
        this.hoop(g, ui, t);
      }
    } else {
      // (it's yours to wave about before they start, too)
      const live = l.filter((q) => !q.hot);
      for (let i = l.length - 1; i >= 0; i--) this.ring(g, l[i], ui, l[i].hot || l[i] === live[0], clock);
      this.hoop(g, ui, t);
      if (this.ghost) this.showMe(g, W, H, ui, t, live[0], clock);
      this.count(g, W, ui, t);
    }
    this.bursts(g, ui, t);
    if (!out) this.water(g, W, H, ui, t, dt);

    // (out of the way for the count, when that comes up)
    const gone = this.end < 0 ? 0 : cl((t - this.end - 0.3) / 0.14);
    for (const p of this.said) {
      const a = t - p.at;
      if (a < 0 || a >= SAY || gone >= 1) continue;
      const [px, py, k] = V.toGlass(p.y, p.z);
      const inn = cl(a / 0.12);
      const off = cl((a - SAY + 0.22) / 0.22);
      const size = (p.big ? 27 : 21) * ui;
      g.save();
      g.font = `italic ${Math.round(size)}px "Anton", "Lax Marks", Impact, "Arial Black", sans-serif`;
      const half = g.measureText(p.txt).width / 2 + 12 * ui;
      g.translate(Math.max(half, Math.min(W - half, px)), Math.max(66 * ui, py - k * 1.05 - 12 * ui) - off * 12 * ui);
      const s = 1.8 - 0.8 * back(inn);
      g.scale(s, s);
      g.globalAlpha = Math.min(1, inn * 2.5) * (1 - off) * (1 - gone);
      g.textAlign = 'center';
      word(g, p.txt, 0, 0, size, p.c, 0.2);
      g.restore();
    }

    // that's all of them
    if (!S.idle && S.done === SIX && S.total) {
      if (this.end < 0) this.end = t;
      const a = t - this.end - 0.42;
      if (a > 0) {
        const n = out ? S.goals : SIX - S.goals;
        const k = cl(a / 0.18);
        g.save();
        g.translate(W / 2 + (V.room?.x || 0), H * 0.44);
        const s = 2.2 - 1.2 * back(k);
        g.scale(s, s);
        g.globalAlpha = Math.min(1, k * 2);
        g.textAlign = 'center';
        word(g, `${n === SIX ? 'ALL SIX' : n || 'NONE'} ${out ? this.word : 'STOPPED'}`, 0, 0, Math.min(84 * ui, W * 0.1), n === SIX ? NEAR : n > 3 ? IN : '#fff', 0.13);
        g.restore();
      }
    }
    g.restore();
  }
}
