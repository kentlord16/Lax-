// What's on the glass in BARRAGE: a ring for every shot that's coming, the points, what time it's got to and what the
// streak's worth along the top, and what each save paid flying off to join the rest.
import { type Barrage, CATCH_R, BLOCK_R, HOT_R, MEDALS, type Note, STEPS, type Shot, medalsFor, ringAt } from '../barrage';
import { HOURS } from '../run';
import { GOAL_H } from '../sim/types';
import { CALM } from './fx';
import type { NetFront } from './netfront';
import { HEAT, INK, type Named, back, cl, edges, nameplate, num, plate, slab, word } from './plates';
import { FONT } from './render';

type G2 = CanvasRenderingContext2D;
/** Seconds the points hang about where they were earned, and how long they take to get to the rest. */
const FLY = 0.42;
const FLIGHT = 0.2;
const GO = '#2bff7a';
const GOLD = '#ffd23f';

interface Pay {
  at: number;
  v: number;
  tags: [string, number][];
  col: string;
  gold: boolean;
  last: boolean;
  /** Where in the mouth of the net. */
  y: number;
  z: number;
  big: boolean;
}
interface Drop {
  x: number;
  y: number;
  r: number;
  v: number;
  at: number;
  len: number;
  /** What makes it its own shape. */
  sd: number;
}

export class BarrageHud {
  /** What there is to beat: your own, or somebody else's. */
  best = 0;
  who = '';
  /** There's a few of you having a go: this one's his. */
  you: Named | undefined;
  /** Going past a medal, or past what there was to beat. */
  onPast: (name: string) => void = () => {};
  /** Hasn't touched anything yet: a thumb that isn't his shows him how. How far a thumb goes, in dots. */
  ghost = false;
  reach = 80;
  touch = true;
  /** What colour his stick's marked in. */
  rim = '#ffffff';
  private shown = 0;
  private bump = 0;
  protected T = -1;
  private pays: Pay[] = [];
  private bad: { at: number; lost: number; boom: boolean; left: number } | null = null;
  private up = { at: -9, mult: 1 };
  private card: { at: number; n: number; name: string; tip: string; hr: number } | null = null;
  private clean: { at: number; v: number } | null = null;
  protected pops: { at: number; y: number; z: number; k: 'save' | 'lie' | 'goal' | 'left'; col: string }[] = [];
  private drops: Drop[] = [];
  private wet = -1;
  private overAt = -9;
  private stuck = 0;
  private past: { at: number; txt: string; c: string } | null = null;
  private medals = 0;
  private beat = false;

  constructor(
    readonly R: Barrage,
    readonly front: NetFront,
  ) {
    this.shown = R.score;
    this.medals = medalsFor(R.score);
  }

  note(n: Note, t: number) {
    if (n.k === 'wave') this.card = { at: t, n: n.n, name: n.name, tip: n.tip, hr: n.hr };
    else if (n.k === 'save') {
      const { q } = n;
      const big = n.robbed || !!q.last || q.k === 'reb';
      this.pays.push({ at: t, v: n.v, tags: n.tags, col: HEAT[n.mult - 1], gold: !!q.gold, last: !!q.last, y: q.y, z: q.z, big });
      if (this.pays.length > 5) this.pays.shift();
      this.pops.push({ at: t, y: q.y, z: q.z, k: n.how === 'left' ? 'left' : 'save', col: q.gold ? GOLD : n.how === 'catch' ? GO : '#ffffff' });
      this.bad = null;
    } else if (n.k === 'lie') this.pops.push({ at: t, y: n.q.lie![0], z: n.q.lie![1], k: 'lie', col: '#ffffff' });
    else if (n.k === 'goal' || n.k === 'boom') {
      this.bad = { at: t, lost: n.lost, boom: n.k === 'boom', left: n.left };
      this.pops.push({ at: t, y: n.q.y, z: n.q.z, k: 'goal', col: '#ff4a3a' });
      if (n.which >= 0) this.wet = t + 0.5;
    } else if (n.k === 'up') this.up = { at: t, mult: n.mult };
    else if (n.k === 'clean') this.clean = { at: t, v: n.v };
    else if (n.k === 'over') this.overAt = t;
    while (this.pops.length > 12) this.pops.shift();
  }

  /** His stick: the head of it's out in front of him, so it's marked on the glass as well. */
  protected hoop(g: G2, ui: number, t: number) {
    const { front } = this;
    const [x, y, k] = front.view.toGlass(front.y, front.z);
    const r = k * 0.5;
    const hit = this.pops.length ? cl(1 - (t - this.pops[this.pops.length - 1].at) / 0.2) : 0;
    g.save();
    g.translate(x, y);
    const s = 1 + hit * hit * 0.35;
    g.scale(s, s);
    // the mesh
    g.beginPath();
    g.arc(0, 0, r, 0, 7);
    g.fillStyle = `rgba(255,255,255,${front.held ? 0.5 : 0.16})`;
    g.fill();
    g.save();
    g.clip();
    g.lineWidth = 1.6 * ui;
    g.strokeStyle = 'rgba(255,255,255,0.6)';
    g.beginPath();
    for (let i = -2; i <= 2; i++) {
      const o = i * r * 0.5;
      g.moveTo(o - r, -r);
      g.lineTo(o + r, r);
      g.moveTo(o + r, -r);
      g.lineTo(o - r, r);
    }
    g.stroke();
    g.restore();
    g.lineWidth = 7 * ui;
    g.strokeStyle = INK;
    g.beginPath();
    g.arc(0, 0, r, 0, 7);
    g.stroke();
    g.lineWidth = 4 * ui;
    g.strokeStyle = this.rim;
    g.stroke();
    g.restore();
  }

  /** One of the rings: closing on where it's going, green once you've got that covered. */
  protected ring(g: G2, q: Shot, ui: number, first: boolean, clock: number) {
    const { front } = this;
    const V = front.view;
    const [y, z] = ringAt(q, clock);
    const [x, py, k] = V.toGlass(y, z);
    const u = cl((q.at - clock) / Math.max(0.1, q.at - q.tell));
    const inn = cl((clock - q.tell) / 0.09);
    const d = Math.hypot(front.y - y, front.z - z);
    const near = q.at - clock < 0.34;
    const r0 = k * 0.62;
    const r1 = r0 + u * k * 2.1;
    g.save();
    g.translate(x, py);
    g.globalAlpha = inn * (first ? 1 : 0.62);
    if (q.hot) {
      // leave it
      const off = d < HOT_R + 0.35;
      const pu = 0.5 + 0.5 * Math.sin(clock * 22);
      g.fillStyle = `rgba(255,40,16,${0.2 + (off ? 0.35 * pu : 0.08)})`;
      g.beginPath();
      g.arc(0, 0, r0 * 1.15, 0, 7);
      g.fill();
      g.strokeStyle = '#1a0604';
      g.lineWidth = 8 * ui;
      g.stroke();
      g.strokeStyle = off && pu > 0.5 ? '#ffffff' : '#ff3a1e';
      g.lineWidth = 4.5 * ui;
      g.setLineDash([r0 * 0.55, r0 * 0.3]);
      g.lineDashOffset = -clock * 60;
      g.stroke();
      g.setLineDash([]);
      const c = r0 * 0.46;
      for (const [w, col] of [[9, '#1a0604'], [5, '#ff3a1e']] as [number, string][]) {
        g.lineWidth = w * ui;
        g.strokeStyle = col;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(-c, -c);
        g.lineTo(c, c);
        g.moveTo(c, -c);
        g.lineTo(-c, c);
        g.stroke();
      }
      g.lineCap = 'butt';
      g.restore();
      return;
    }
    const cover = d < CATCH_R ? 2 : d < BLOCK_R ? 1 : 0;
    const base = q.gold || this.R.waiting ? GOLD : near && !cover ? '#ff5a48' : '#ffffff';
    const col = cover === 2 ? GO : cover === 1 ? '#ffe14a' : base;
    // where it's going
    g.fillStyle = cover === 2 ? 'rgba(43,255,122,0.26)' : q.gold ? 'rgba(255,210,63,0.26)' : 'rgba(12,13,16,0.3)';
    g.beginPath();
    g.arc(0, 0, r0, 0, 7);
    g.fill();
    g.lineWidth = 6.5 * ui;
    g.strokeStyle = 'rgba(12,13,16,0.75)';
    g.stroke();
    g.lineWidth = 3.4 * ui;
    g.strokeStyle = col;
    g.stroke();
    if (q.gold) {
      g.beginPath();
      g.arc(0, 0, r0 * 0.68, 0, 7);
      g.lineWidth = 2.4 * ui;
      g.strokeStyle = GOLD;
      g.stroke();
    }
    // and how long there is
    g.beginPath();
    g.arc(0, 0, r1, 0, 7);
    g.lineWidth = (q.last ? 8 : 6.5) * ui;
    g.strokeStyle = 'rgba(12,13,16,0.55)';
    g.stroke();
    g.lineWidth = (q.last ? 5.5 : 3.8) * ui;
    g.strokeStyle = col;
    g.stroke();
    // four ticks on it, so you can see it come in
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4 + u * 0.8;
      g.beginPath();
      g.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
      g.lineTo(Math.cos(a) * (r1 + 7 * ui), Math.sin(a) * (r1 + 7 * ui));
      g.stroke();
    }
    g.textAlign = 'center';
    if (q.two) word(g, String(q.two), 0, 1.5 * ui, r0 * 1.05, '#fff', 0.2);
    else if (q.last) word(g, '×2', 0, 1.5 * ui, r0 * 0.9, '#ffe14a', 0.2);
    else if (q.k === 'reb') word(g, 'AGAIN', 0, 1.5 * ui, r0 * 0.56, '#ff9a2a', 0.24);
    if (q.bend && clock > q.rel) {
      // it's on the move: which way
      const [y2, z2] = ringAt(q, clock + 0.12);
      const [x2, p2] = V.toGlass(y2, z2);
      const m = Math.hypot(x2 - x, p2 - py);
      if (m > 3) {
        const a = Math.atan2(p2 - py, x2 - x);
        g.rotate(a);
        g.fillStyle = col;
        for (let i = 0; i < 2; i++) {
          const o = r0 + (7 + i * 10) * ui;
          g.beginPath();
          g.moveTo(o + 8 * ui, 0);
          g.lineTo(o, -7 * ui);
          g.lineTo(o, 7 * ui);
          g.closePath();
          g.fill();
        }
      }
    }
    g.restore();
  }

  draw(g: G2, W: number, H: number, ui: number, t: number, u: number, inset: { l: number; r: number }) {
    const { R, front } = this;
    const V = front.view;
    const dt = this.T < 0 ? 0 : Math.max(0, Math.min(0.1, t - this.T));
    this.T = t;
    const clock = R.t - (R.waiting ? 0 : (1 - u) / 60);
    const mult = R.mult;
    const col = HEAT[mult - 1];
    const cx = W / 2;
    g.save();
    g.textBaseline = 'middle';
    g.lineJoin = 'round';

    if (mult > 1 && !R.over) edges(g, W, H, ui, t, mult, col);
    if (this.bad && t - this.bad.at < 0.5) {
      // that one hurt
      const a = (1 - (t - this.bad.at) / 0.5) ** 1.5 * CALM.flash;
      const q = g.createRadialGradient(cx, H * 0.55, H * 0.35, cx, H * 0.55, W * 0.62);
      q.addColorStop(0, 'rgba(255,40,20,0)');
      q.addColorStop(1, this.bad.boom ? `rgba(255,130,20,${0.8 * a})` : `rgba(230,24,16,${0.7 * a})`);
      g.fillStyle = q;
      g.fillRect(0, 0, W, H);
    }

    // ---- what's coming
    if (!R.over) {
      const l = R.rings.filter((q) => q.tell <= clock);
      const live = l.filter((q) => !q.hot);
      for (let i = l.length - 1; i >= 0; i--) this.ring(g, l[i], ui, l[i].hot || l[i] === live[0], clock);
      this.hoop(g, ui, t);
      if (this.ghost) this.showMe(g, W, H, ui, t, live[0], clock);
    }
    this.bursts(g, ui, t);
    this.water(g, W, H, ui, t, dt);

    // ---- the points roll up once they've landed
    let air = 0;
    for (const p of this.pays) if (t < p.at + FLY + FLIGHT) air += p.v;
    const want = R.score - air;
    if (want > this.shown) {
      this.shown = Math.min(want, this.shown + Math.max(4, (want - this.shown) * Math.min(1, dt * 14)));
      if (want - this.shown < 5) this.shown = want;
    }
    this.bump = Math.max(0, this.bump - dt * 4.5);
    const m = medalsFor(this.shown);
    if (m > this.medals) {
      const q = MEDALS[m - 1];
      this.past = { at: t, txt: q.name, c: q.c };
      this.onPast(q.name);
    }
    this.medals = m;
    if (!this.beat && this.best > 0 && this.shown > this.best) {
      this.beat = true;
      this.past = { at: t, txt: this.who ? `PAST ${this.who}` : 'NEW BEST', c: '#ffe14a' };
      this.onPast('');
    }

    const y0 = 6 * ui;
    const h = 30 * ui;
    const mid = 118 * ui;
    // ---- how many, and how far it is to the next medal
    {
      const w = 132 * ui;
      const x = cx - mid / 2 - 6 * ui - w;
      if (this.you) nameplate(g, this.you, x - 7 * ui, y0, h, ui);
      plate(g, x - 2 * ui, y0 - 2 * ui, w + 4 * ui, h + 4 * ui, INK);
      plate(g, x, y0, w, h, '#23252c');
      const s = 1 + this.bump * 0.28;
      g.save();
      g.translate(x + w - 14 * ui, y0 + h / 2 + 1);
      g.scale(s, s);
      g.textAlign = 'right';
      word(g, num(this.shown), 0, 0, 25 * ui, this.bump > 0.05 ? col : '#fff', 0.14);
      g.restore();
      const nx = MEDALS[m];
      const yb = y0 + h + 4 * ui;
      const hb = 13 * ui;
      plate(g, x + 3 * ui, yb, w - 12 * ui, hb, 'rgba(12,13,16,0.84)');
      if (nx) {
        const lo = m ? MEDALS[m - 1].at : 0;
        plate(g, x + 3 * ui, yb + hb - 3 * ui, (w - 12 * ui) * cl((this.shown - lo) / (nx.at - lo)), 3 * ui, nx.c);
      }
      g.font = `${Math.round(9.5 * ui)}px ${FONT}`;
      g.textAlign = 'left';
      g.fillStyle = nx ? nx.c : MEDALS[3].c;
      g.fillText(nx ? nx.name : 'CONCRETE', x + 9 * ui, yb + hb / 2);
      g.textAlign = 'right';
      g.fillStyle = 'rgba(255,255,255,0.85)';
      g.fillText(nx ? num(nx.at) : 'ALL FOUR', x + w - 14 * ui, yb + hb / 2);
    }
    // ---- what time it's got to, and how many there are still to come
    {
      const hr = HOURS[Math.min(HOURS.length - 1, Math.max(0, R.n - 1))];
      const fresh = this.card ? cl(1 - (t - this.card.at) / 0.5) : 0;
      plate(g, cx - mid / 2 - 2 * ui, y0 - 2 * ui, mid + 4 * ui, h + 21 * ui, INK);
      plate(g, cx - mid / 2, y0, mid, h, fresh > 0.6 ? '#fff' : hr.c);
      g.textAlign = 'center';
      g.font = `italic ${Math.round(22 * ui)}px ${FONT}`;
      g.fillStyle = INK;
      g.fillText(hr.at, cx, y0 + h / 2 + 1.5 * ui, mid - 16 * ui);
      const n = R.total;
      const pw = Math.min(11 * ui, (mid - 22 * ui) / Math.max(1, n) - 2 * ui);
      const x0 = cx - (n * (pw + 2 * ui) - 2 * ui) / 2;
      for (let i = 0; i < n; i++) plate(g, x0 + i * (pw + 2 * ui) - 2 * ui, y0 + h + 6.5 * ui, pw, 8 * ui, i < R.done ? 'rgba(255,255,255,0.24)' : i === n - 1 ? '#ffe14a' : '#fff');
    }
    // ---- what it's all worth
    {
      const w = 112 * ui;
      const x = cx + mid / 2 + 6 * ui;
      const slam = cl(1 - (t - this.up.at) / 0.34);
      const lost = this.bad && this.bad.lost > 1 ? cl(1 - (t - this.bad.at) / 0.45) : 0;
      g.save();
      g.translate(x + w / 2 + Math.sin(t * 90) * lost * 5 * ui, y0 + h / 2);
      const s = 1 + slam * slam * 0.7;
      g.scale(s, s);
      g.translate(-w / 2, -h / 2);
      plate(g, -2 * ui, -2 * ui, w + 4 * ui, h + 4 * ui, slam > 0.5 ? '#fff' : INK);
      plate(g, 0, 0, w, h, mult > 1 ? col : '#23252c');
      if (mult > 1) plate(g, 3 * ui, 0, w, h * 0.45, 'rgba(255,255,255,0.18)');
      g.textAlign = 'left';
      g.font = `italic ${Math.round(25 * ui)}px ${FONT}`;
      g.fillStyle = mult > 1 ? INK : 'rgba(255,255,255,0.55)';
      g.fillText(`×${mult}`, 10 * ui, h / 2 + 1.5 * ui);
      if (mult < STEPS.length) {
        // saves to the next one up
        const bw = 52 * ui;
        plate(g, w - bw - 10 * ui, h / 2 - 5 * ui, bw, 10 * ui, mult > 1 ? 'rgba(12,13,16,0.28)' : 'rgba(255,255,255,0.18)');
        if (R.near > 0) plate(g, w - bw - 10 * ui, h / 2 - 5 * ui, bw * R.near, 10 * ui, mult > 1 ? INK : '#fff');
      } else {
        g.font = `italic ${Math.round(17 * ui)}px ${FONT}`;
        g.textAlign = 'right';
        g.fillText('MAX', w - 12 * ui, h / 2 + 1);
      }
      g.restore();
      const yb = y0 + h + 4 * ui;
      const hb = 13 * ui;
      if (this.best > 0) {
        plate(g, x + 9 * ui, yb, w - 12 * ui, hb, 'rgba(12,13,16,0.84)');
        g.font = `${Math.round(9.5 * ui)}px ${FONT}`;
        g.textAlign = 'left';
        g.fillStyle = this.beat ? '#5dff9a' : 'rgba(255,255,255,0.6)';
        g.fillText(this.who || 'BEST', x + 14 * ui, yb + hb / 2);
        g.textAlign = 'right';
        g.fillStyle = this.beat ? '#5dff9a' : '#fff';
        g.fillText(num(this.best), x + w - 9 * ui, yb + hb / 2);
      }
    }

    if (this.past && !slab(g, this.past.txt, this.past.c, t - this.past.at, ui, 66 * ui, inset.l)) this.past = null;

    // ---- each one's worth, off to join the rest
    const x1 = cx - mid / 2 - 40 * ui;
    for (const p of this.pays) {
      const a = t - p.at;
      if (a >= FLY + FLIGHT) continue;
      if (a + dt >= FLY + FLIGHT) this.bump = 1;
      const [px, py, k] = V.toGlass(p.y, p.z);
      const inn = cl(a / 0.11);
      const f = cl((a - FLY) / FLIGHT) ** 2;
      const top = Math.max(94 * ui, py - k * 0.95 - 14 * ui);
      const x = px + (x1 - px) * f;
      const y = top - inn * 6 * ui + (y0 + h / 2 - top) * f;
      g.save();
      g.translate(x, y);
      const s = (1.8 - 0.8 * back(inn)) * (1 - f * 0.5) * (p.big ? 1.3 : 1);
      g.scale(s, s);
      g.textAlign = 'center';
      g.globalAlpha = Math.min(1, inn * 2.5);
      word(g, `+${num(p.v)}`, 0, 0, 30 * ui, p.gold ? GOLD : p.col, 0.17);
      g.restore();
      if (f > 0) continue;
      // the reasons, one under the other
      const rows: [string, string][] = p.tags.map(([n]) => [n, '']);
      if (p.gold) rows.push(['GOLD', '×2']);
      if (p.last) rows.push(['LAST ONE', '×2']);
      rows.forEach(([n, v], i) => {
        const e = cl((a - 0.05 - i * 0.05) / 0.08);
        if (e <= 0) return;
        g.globalAlpha = e;
        g.textAlign = 'center';
        word(g, v ? `${n} ${v}` : n, px, top + (23 + i * 17) * ui * (p.big ? 1.12 : 1), 14.5 * ui, v ? GOLD : '#5dff9a', 0.28);
        g.globalAlpha = 1;
      });
    }

    this.cards(g, W, H, ui, t);

    // ---- and that's the lot
    if (R.over) {
      const a = t - this.overAt;
      const k = cl((a - 0.35) / 0.2);
      if (k > 0) {
        g.fillStyle = `rgba(6,7,10,${0.55 * k})`;
        g.fillRect(0, 0, W, H);
        g.save();
        g.translate(cx, H * 0.46);
        const s = 2.4 - 1.4 * back(k);
        g.scale(s, s);
        g.globalAlpha = Math.min(1, k * 2);
        g.textAlign = 'center';
        word(g, 'LIGHTS OUT', 0, 0, Math.min(92 * ui, W * 0.115), '#ff5a48', 0.12);
        g.restore();
      }
    }
    g.restore();
  }

  /** What's next, what's just been, and what it cost. */
  private cards(g: G2, W: number, H: number, ui: number, t: number) {
    const cx = W / 2;
    const { R } = this;
    const C = this.card;
    this.stuck = R.waiting ? this.stuck || t : 0;
    if (this.stuck) {
      // it's not going anywhere till he's on it
      const a = t - this.stuck;
      const k = back(cl(a / 0.18));
      const y = this.front.view.toGlass(0, GOAL_H + 1.5)[1];
      g.save();
      g.translate(cx, y);
      g.scale(k * (1 + Math.sin(t * 5) * 0.025), k * (1 + Math.sin(t * 5) * 0.025));
      g.textAlign = 'center';
      word(g, 'GET YOUR STICK ON IT', 0, 0, Math.min(38 * ui, W * 0.056), '#ffe14a', 0.17);
      g.restore();
      return;
    }
    if (C && !R.over && t - C.at < 1.75) {
      const a = t - C.at;
      const hr = HOURS[Math.min(HOURS.length - 1, C.hr)];
      const inn = cl(a / 0.16);
      const out = cl((a - 1.5) / 0.22);
      const y = H * 0.36 - out * 26 * ui;
      g.save();
      g.translate(cx, y);
      g.globalAlpha = Math.min(1, inn * 2) * (1 - out);
      const s = 1.9 - 0.9 * back(inn);
      g.scale(s, s);
      g.textAlign = 'center';
      const px = Math.min(52 * ui, W * 0.075);
      g.font = `italic ${Math.round(px)}px ${FONT}`;
      const tw = g.measureText(C.name).width;
      plate(g, -tw / 2 - 28 * ui, px * 0.16, (tw + 56 * ui) * cl((a - 0.06) / 0.18), 16 * ui, hr.c);
      word(g, C.name, 0, 0, px, '#fff', 0.15);
      word(g, `WAVE ${C.n}`, 0, -px * 0.86, 17 * ui, hr.c, 0.26);
      g.restore();
      if (C.tip) {
        g.globalAlpha = cl((a - 0.14) / 0.16) * (1 - out);
        g.font = `${Math.round(15 * ui)}px ${FONT}`;
        const w = g.measureText(C.tip).width + 28 * ui;
        const ty = y + px * 0.5 + 30 * ui;
        plate(g, cx - w / 2, ty - 13 * ui, w, 26 * ui, 'rgba(12,13,16,0.9)');
        g.textAlign = 'center';
        g.fillStyle = '#fff';
        g.fillText(C.tip, cx, ty + 0.5 * ui);
        g.globalAlpha = 1;
      }
    }
    const q = this.clean;
    if (q && !R.over && t - q.at < 1.35 && !(C && C.at > q.at)) {
      const a = t - q.at;
      const inn = cl(a / 0.16);
      const out = cl((a - 1.12) / 0.2);
      g.save();
      g.translate(cx, H * 0.36 - out * 20 * ui);
      g.globalAlpha = Math.min(1, inn * 2) * (1 - out);
      const s = 1.9 - 0.9 * back(inn);
      g.scale(s, s);
      g.textAlign = 'center';
      word(g, 'NOTHING GETS BY', 0, 0, Math.min(44 * ui, W * 0.066), GO, 0.15);
      word(g, q.v ? `+${num(q.v)}` : 'BOTTLE BACK UP', 0, 36 * ui, 24 * ui, '#fff', 0.2);
      g.restore();
    }
    const b = this.bad;
    if (b && !R.over && t - b.at < 0.95) {
      const a = t - b.at;
      const k = cl(a / 0.1);
      g.save();
      g.globalAlpha = cl((0.95 - a) / 0.15);
      g.translate(cx + Math.sin(a * 70) * (1 - cl(a / 0.3)) * 10 * ui, H * 0.32);
      const s = 1.5 - 0.5 * k;
      g.scale(s, s);
      g.textAlign = 'center';
      word(g, b.boom ? 'THAT ONE WAS HOT' : b.left === 1 ? 'ONE BOTTLE LEFT' : 'BOTTLE DOWN', 0, 0, 36 * ui, '#fff', 0.18);
      if (b.lost > 1) word(g, `×${b.lost} LOST`, 0, 32 * ui, 21 * ui, '#ff5a48', 0.24);
      g.restore();
    }
    const v = (t - this.up.at) / 0.8;
    if (v >= 0 && v < 1 && !R.over) {
      // (clear of the cage: there's another one on its way already)
      const V = this.front.view;
      const [xa, ya] = V.toGlass(5.4, 3.6);
      const [xb] = V.toGlass(-5.4, 3.6);
      for (const x of [xa, xb]) {
        g.save();
        g.translate(x, ya - v * 14 * ui);
        const s = 1 + (1 - cl(v / 0.2)) ** 2 * 1.2;
        g.scale(s, s);
        g.globalAlpha = cl((1 - v) * 3) * 0.95;
        g.textAlign = 'center';
        word(g, `×${this.up.mult}`, 0, 0, 46 * ui, HEAT[this.up.mult - 1], 0.16);
        g.restore();
      }
    }
  }

  /** What becomes of a ring. */
  protected bursts(g: G2, ui: number, t: number) {
    const V = this.front.view;
    for (const p of this.pops) {
      const len = p.k === 'goal' ? 0.5 : 0.38;
      const e = (t - p.at) / len;
      if (e < 0 || e >= 1) continue;
      const [x, y, k] = V.toGlass(p.y, p.z);
      const o = 1 - (1 - e) ** 3;
      g.save();
      g.translate(x, y);
      g.globalAlpha = (1 - e) ** 1.3;
      g.strokeStyle = p.col;
      if (p.k === 'lie') {
        // in bits
        g.lineWidth = 4 * ui;
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + 0.4;
          const r = k * 0.62;
          g.save();
          g.translate(Math.cos(a) * o * k * 0.9, Math.sin(a) * o * k * 0.9 + o * o * 26 * ui);
          g.rotate(o * (i % 2 ? 1.6 : -1.6));
          g.beginPath();
          g.arc(0, 0, r, a - 0.36, a + 0.36);
          g.stroke();
          g.restore();
        }
      } else if (p.k === 'left') {
        g.lineWidth = 3 * ui;
        g.setLineDash([6 * ui, 6 * ui]);
        g.beginPath();
        g.arc(0, 0, k * (0.62 + o * 0.6), 0, 7);
        g.stroke();
        g.setLineDash([]);
      } else {
        g.lineWidth = (1 - e) * 9 * ui + 1;
        g.beginPath();
        g.arc(0, 0, k * (0.6 + o * (p.k === 'goal' ? 1.8 : 1.1)), 0, 7);
        g.stroke();
        g.lineWidth = 4 * ui;
        g.lineCap = 'round';
        const n = p.k === 'goal' ? 12 : 9;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + p.y;
          const r0 = k * (0.7 + o * 1.0);
          const r1 = r0 + k * 0.55 * (1 - e);
          g.beginPath();
          g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
          g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
          g.stroke();
        }
      }
      g.restore();
    }
  }

  /** It had water in it. */
  protected water(g: G2, W: number, H: number, ui: number, t: number, dt: number) {
    if (this.wet > 0 && t >= this.wet) {
      this.wet = -1;
      // (down the two sides of it: the next one's on its way already, and that's to be read through the middle)
      for (let i = 0; i < 14; i++) {
        const r = (4 + Math.random() ** 2 * 15) * ui;
        const x = 0.02 + Math.random() * 0.24;
        this.drops.push({ x: W * (i % 2 ? 1 - x : x), y: H * (0.16 + Math.random() * 0.66), r, v: r * (3 + Math.random() * 7), at: t + Math.random() * 0.08, len: 0.55 + Math.random() * 0.5, sd: Math.random() * 9 });
      }
    }
    for (const d of this.drops) {
      const e = (t - d.at) / d.len;
      if (e < 0 || e >= 1) continue;
      d.y += d.v * dt;
      const k = Math.min(1, e / 0.05);
      const r = d.r * k * (1 - e * 0.25);
      g.save();
      g.globalAlpha = Math.min(1, (1 - e) * 1.8);
      g.translate(d.x, d.y);
      // never round, or it's one more ball: a blot of it with a tail where it's run, what's behind it upside down in it
      // (dark along the top, bright along the bottom)
      const run = d.v * e * d.len + r;
      const q = g.createLinearGradient(0, -run, 0, r);
      q.addColorStop(0, 'rgba(210,230,250,0)');
      q.addColorStop(0.55, 'rgba(24,34,48,0.2)');
      q.addColorStop(0.8, 'rgba(206,226,246,0.12)');
      q.addColorStop(1, 'rgba(255,255,255,0.55)');
      g.fillStyle = q;
      g.beginPath();
      g.moveTo(r * 0.12 * Math.sin(d.sd * 3), -run);
      for (let i = 0; i <= 16; i++) {
        const a = -0.9 + (i / 16) * 4.94;
        const w = r * (0.72 + 0.2 * Math.sin(a * 2 + d.sd) + 0.13 * Math.sin(a * 3 - d.sd * 2));
        g.lineTo(Math.cos(a) * w, Math.sin(a) * w * 1.1);
      }
      g.closePath();
      g.lineJoin = 'round';
      g.fill();
      g.restore();
    }
    if (this.drops.length && t - this.drops[0].at > 1.3) this.drops.length = 0;
  }

  /** Somebody else's thumb, going the way his should: it's on the glass wherever a hand would be, and the stick goes with it. */
  protected showMe(g: G2, W: number, H: number, ui: number, t: number, q: Shot | undefined, clock: number) {
    if (!this.touch) return;
    let [dx, dy] = [0, 0];
    if (q) {
      const [y, z] = ringAt(q, clock);
      dx = cl(y / 3.7, -1, 1);
      dy = -cl(z > 2.3 ? (z - 2.3) / 2.6 : (z - 2.3) / 2, -1, 1);
    }
    const e = q ? cl((clock - q.tell) / 0.35) : 0;
    const k = 1 - (1 - e) ** 3;
    const R = this.reach;
    for (const x of [W * 0.15, W * 0.85]) {
      const y = H * 0.7;
      g.save();
      g.translate(x, y);
      g.globalAlpha = 0.85;
      g.strokeStyle = 'rgba(255,255,255,0.35)';
      g.lineWidth = 3 * ui;
      g.beginPath();
      g.arc(0, 0, R * 0.62, 0, 7);
      g.stroke();
      const [tx, ty] = [dx * R * k, dy * R * k];
      if (k > 0.05) {
        g.strokeStyle = '#ffe14a';
        g.lineWidth = 5 * ui;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(tx, ty);
        g.stroke();
      }
      g.fillStyle = '#ffe14a';
      g.beginPath();
      g.arc(tx, ty, (19 + Math.sin(t * 6) * 1.2) * ui, 0, 7);
      g.fill();
      g.lineWidth = 3 * ui;
      g.strokeStyle = INK;
      g.stroke();
      g.restore();
    }
  }
}
