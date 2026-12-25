// What's on the glass in RAPID FIRE: the points, the clock and what the streak's worth along the top, the name of each
// chance as it comes up, and what the last one paid flying off to join the rest.
import { MEDALS, type Note, type Rapid, STEPS, medalsFor } from '../rapid';
import { FONT } from './render';

/** ×1 to ×5. */
export const HEAT = ['#ffffff', '#ffe14a', '#ff9a2a', '#ff4a3a', '#ff4fd8'];
const INK = '#0c0d10';
/** When the points leave the middle of the screen, and how long they take to get there. */
const FLY = 0.62;
const FLIGHT = 0.2;
const back = (k: number) => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2;
const cl = (v: number) => Math.max(0, Math.min(1, v));
const num = (v: number) => Math.round(v).toLocaleString('en-US');

export class RapidHud {
  /** What there is to beat: your own, or somebody else's. */
  best = 0;
  who = '';
  /** Going past a medal, or past what there was to beat. */
  onPast: (name: string) => void = () => {};
  private shown = 0;
  private bump = 0;
  private T = -1;
  private look: { at: number; hold: number; name: string; tip: string; gold: boolean } | null = null;
  private pay: { at: number; v: number; tags: [string, number][]; col: string; gold: boolean; last: boolean } | null = null;
  private bad: { at: number; why: string; lost: number } | null = null;
  private up = { at: -9, mult: 1 };
  private lastAt = -9;
  private hornAt = -9;
  private past: { at: number; txt: string; c: string } | null = null;
  private medals = 0;
  private beat = false;

  constructor(readonly R: Rapid) {
    // (carrying on from where he'd got to)
    this.shown = R.score;
    this.medals = medalsFor(R.score);
  }

  note(n: Note, t: number) {
    if (n.k === 'look') {
      this.look = { at: t, hold: n.hold, name: n.name, tip: n.tip, gold: n.gold };
      this.bad = null;
    } else if (n.k === 'goal') this.pay = { at: t, v: n.v, tags: n.tags, col: HEAT[n.mult - 1], gold: n.gold, last: n.last };
    else if (n.k === 'miss') this.bad = { at: t, why: n.why, lost: n.lost };
    else if (n.k === 'up') this.up = { at: t, mult: n.mult };
    else if (n.k === 'last') this.lastAt = t;
    else if (n.k === 'horn') this.hornAt = t;
  }

  private word(g: CanvasRenderingContext2D, txt: string, x: number, y: number, px: number, fill: string, edge = 0.17) {
    g.font = `italic ${Math.round(px)}px ${FONT}`;
    g.lineWidth = px * edge;
    g.strokeStyle = INK;
    g.strokeText(txt, x, y);
    g.fillStyle = fill;
    g.fillText(txt, x, y);
  }
  /** A slanted plate, its corners off square like everything else on this glass. */
  private plate(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string) {
    const k = h * 0.2;
    g.beginPath();
    g.moveTo(x + k, y);
    g.lineTo(x + w + k, y);
    g.lineTo(x + w - k, y + h);
    g.lineTo(x - k, y + h);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  }

  draw(g: CanvasRenderingContext2D, W: number, H: number, ui: number, t: number, busy: boolean) {
    const R = this.R;
    const dt = this.T < 0 ? 0 : Math.max(0, Math.min(0.1, t - this.T));
    this.T = t;
    const mult = R.mult;
    const col = HEAT[mult - 1];
    const cx = W / 2;
    g.save();
    g.textBaseline = 'middle';
    g.lineJoin = 'round';

    // the hotter you are, the more the edges of the screen know about it
    if (mult > 1 && !R.over) this.edges(g, W, H, ui, t, mult, col);

    // the points roll up once they've landed (with no clock on it, what counts is how many on the trot)
    const p = this.pay;
    const air = p && t < p.at + FLY + FLIGHT ? (R.open ? 1 : p.v) : 0;
    const want = R.open ? R.row - (R.row ? air : 0) : R.score - air;
    if (R.open && want < this.shown) this.shown = want;
    if (want > this.shown) {
      if (this.shown + 0.5 < want && !air && p && t - p.at < FLY + FLIGHT + dt * 1.5) this.bump = 1;
      this.shown = Math.min(want, this.shown + Math.max(4, (want - this.shown) * Math.min(1, dt * 14)));
      if (want - this.shown < 5) this.shown = want;
    }
    this.bump = Math.max(0, this.bump - dt * 4.5);
    const m = R.open ? 0 : medalsFor(this.shown);
    if (m > this.medals) {
      const q = MEDALS[m - 1];
      this.past = { at: t, txt: q.name, c: q.c };
      this.onPast(q.name);
    }
    this.medals = m;
    if (!this.beat && this.best > (R.open ? 2 : 0) && this.shown > this.best) {
      this.beat = true;
      this.past = { at: t, txt: this.who ? `PAST ${this.who}` : 'NEW BEST', c: '#ffe14a' };
      this.onPast('');
    }

    const y0 = 6 * ui;
    const h = 30 * ui;
    const mid = 80 * ui;
    if (R.open) this.tally(g, cx, y0, h, ui, t, mult, col);
    else {
      // ---- the points, and how far it is to the next medal
      {
        const w = 138 * ui;
        const x = cx - mid / 2 - 6 * ui - w;
        this.plate(g, x - 2 * ui, y0 - 2 * ui, w + 4 * ui, h + 4 * ui, INK);
        this.plate(g, x, y0, w, h, '#23252c');
        const s = 1 + this.bump * 0.28;
        g.save();
        g.translate(x + w - 14 * ui, y0 + h / 2 + 1);
        g.scale(s, s);
        g.textAlign = 'right';
        this.word(g, num(this.shown), 0, 0, 25 * ui, this.bump > 0.05 && p ? p.col : '#fff', 0.14);
        g.restore();
        const nx = MEDALS[m];
        const yb = y0 + h + 4 * ui;
        const hb = 13 * ui;
        this.plate(g, x + 3 * ui, yb, w - 12 * ui, hb, 'rgba(12,13,16,0.84)');
        if (nx) {
          const lo = m ? MEDALS[m - 1].at : 0;
          this.plate(g, x + 3 * ui, yb + hb - 3 * ui, (w - 12 * ui) * cl((this.shown - lo) / (nx.at - lo)), 3 * ui, nx.c);
        }
        g.font = `${Math.round(9.5 * ui)}px ${FONT}`;
        g.textAlign = 'left';
        g.fillStyle = nx ? nx.c : MEDALS[3].c;
        g.fillText(nx ? nx.name : 'CONCRETE', x + 9 * ui, yb + hb / 2);
        g.textAlign = 'right';
        g.fillStyle = 'rgba(255,255,255,0.85)';
        g.fillText(nx ? num(nx.at) : 'THE LOT', x + w - 14 * ui, yb + hb / 2);
      }
      // ---- the clock
      {
        const T = R.t;
        const hot = T <= 10;
        const tick = hot ? 1 - (T % 1 === 0 ? 1 : T % 1) : 1;
        const s = 1 + (hot && !R.over ? (1 - tick) ** 3 * 0.24 : 0);
        const red = hot && (R.last ? Math.sin(t * 22) > 0 : true);
        g.save();
        g.translate(cx, y0 + 19 * ui);
        g.scale(s, s);
        this.plate(g, -mid / 2 - 2 * ui, -20 * ui, mid + 4 * ui, 40 * ui, INK);
        this.plate(g, -mid / 2, -18 * ui, mid, 36 * ui, red ? '#d8241c' : '#f4f5f7');
        g.textAlign = 'center';
        g.font = `italic ${Math.round(28 * ui)}px ${FONT}`;
        g.fillStyle = red ? '#fff' : INK;
        g.fillText(hot ? T.toFixed(1) : String(Math.ceil(T - 0.001)), 0, 1.5 * ui);
        g.restore();
        // a level's worth of time back
        const k = (t - this.up.at) / 1.1;
        if (k >= 0 && k < 1 && !R.last) {
          g.globalAlpha = Math.min(1, (1 - k) * 3);
          g.textAlign = 'center';
          this.word(g, '+3 SEC', cx, y0 + (50 + k * 10) * ui, 15 * ui, '#5dff9a', 0.24);
          g.globalAlpha = 1;
        }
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
        this.plate(g, -2 * ui, -2 * ui, w + 4 * ui, h + 4 * ui, slam > 0.5 ? '#fff' : INK);
        this.plate(g, 0, 0, w, h, mult > 1 ? col : '#23252c');
        if (mult > 1) this.plate(g, 3 * ui, 0, w, h * 0.45, 'rgba(255,255,255,0.18)');
        g.textAlign = 'left';
        g.font = `italic ${Math.round(25 * ui)}px ${FONT}`;
        g.fillStyle = mult > 1 ? INK : 'rgba(255,255,255,0.55)';
        g.fillText(`×${mult}`, 10 * ui, h / 2 + 1.5 * ui);
        // goals to the next one up
        if (mult < STEPS.length) {
          const need = STEPS[mult] - STEPS[mult - 1];
          const have = R.row - STEPS[mult - 1];
          const pw = 11 * ui;
          for (let i = 0; i < need; i++) {
            const fresh = i === have - 1 && p ? cl(1 - (t - p.at) / 0.4) : 0;
            const px = w - 10 * ui - (need - i) * (pw + 2.5 * ui);
            this.plate(g, px, h / 2 - (6 + fresh * 4) * ui, pw, (12 + fresh * 8) * ui, i < have ? (mult > 1 ? INK : '#fff') : mult > 1 ? 'rgba(12,13,16,0.25)' : 'rgba(255,255,255,0.2)');
          }
        } else {
          g.font = `italic ${Math.round(17 * ui)}px ${FONT}`;
          g.textAlign = 'right';
          g.fillText('MAX', w - 12 * ui, h / 2 + 1);
        }
        g.restore();
        if (this.best > 0) {
          const yb = y0 + h + 4 * ui;
          const hb = 13 * ui;
          this.plate(g, x + 9 * ui, yb, w - 12 * ui, hb, 'rgba(12,13,16,0.84)');
          g.font = `${Math.round(9.5 * ui)}px ${FONT}`;
          g.textAlign = 'left';
          g.fillStyle = this.beat ? '#5dff9a' : 'rgba(255,255,255,0.6)';
          g.fillText(this.who || 'BEST', x + 14 * ui, yb + hb / 2);
          g.textAlign = 'right';
          g.fillStyle = this.beat ? '#5dff9a' : '#fff';
          g.fillText(num(this.best), x + w - 9 * ui, yb + hb / 2);
        }
      }
    }

    // ---- past something worth going past
    if (this.past) {
      const a = t - this.past.at;
      if (a > 1.7) this.past = null;
      else {
        const e = Math.min(1 - (1 - cl(a / 0.18)) ** 3, cl((1.7 - a) / 0.16));
        const w = 150 * ui;
        const hh = 30 * ui;
        const x = 14 * ui - (1 - e) * (w + 60 * ui);
        const y = 62 * ui;
        this.plate(g, x - 2 * ui, y - 2 * ui, w + 4 * ui, hh + 4 * ui, INK);
        this.plate(g, x, y, w, hh, this.past.c);
        const sw = (a - 0.2) / 0.5;
        if (sw > 0 && sw < 1) this.plate(g, x + sw * (w - 22 * ui), y, 20 * ui, hh, 'rgba(255,255,255,0.6)');
        g.textAlign = 'center';
        g.font = `italic ${Math.round(19 * ui)}px ${FONT}`;
        g.fillStyle = INK;
        g.fillText(this.past.txt + '!', x + w / 2, y + hh / 2 + 1);
      }
    }

    // ---- what you've got this time
    const L = this.look;
    if (L && !R.over) {
      const a = t - L.at;
      const out = cl((a - L.hold) / 0.24);
      if (out < 1) {
        const inn = cl(a / 0.17);
        // (down out of the road: what you want to be looking at's above it)
        const y = H - (L.tip ? 66 : 48) * ui + out * 30 * ui;
        g.save();
        g.translate(cx, y);
        g.globalAlpha = Math.min(1, inn * 2) * (1 - out);
        const s = (2.1 - 1.1 * back(inn)) * (1 - out * 0.4);
        g.scale(s, s);
        g.textAlign = 'center';
        // a swipe of colour behind it
        g.font = `italic ${Math.round(42 * ui)}px ${FONT}`;
        const tw = g.measureText(L.name).width;
        this.plate(g, -tw / 2 - 26 * ui, 6 * ui, (tw + 52 * ui) * cl((a - 0.06) / 0.16), 14 * ui, L.gold ? '#ffb800' : mult > 1 ? col : '#e63312');
        this.word(g, L.name, 0, 0, 42 * ui, L.gold ? '#ffe14a' : '#fff');
        if (L.gold) this.word(g, 'GOLD BALL: COUNTS DOUBLE', 0, -34 * ui, 17 * ui, '#ffd23f', 0.28);
        g.restore();
        if (L.tip) {
          const k = cl((a - 0.12) / 0.16) * (1 - out);
          g.globalAlpha = k;
          g.font = `${Math.round(14.5 * ui)}px ${FONT}`;
          const w = g.measureText(L.tip).width + 26 * ui;
          const ty = H - 21 * ui;
          this.plate(g, cx - w / 2, ty - 12 * ui, w, 24 * ui, 'rgba(12,13,16,0.86)');
          g.textAlign = 'center';
          g.fillStyle = '#fff';
          g.fillText(L.tip, cx, ty + 0.5 * ui);
          g.globalAlpha = 1;
        }
      }
    }

    // ---- time's nearly up on it
    const left = R.len - R.lt;
    if (R.live && !busy && !R.last && left < 1.7 && left > 0) {
      const y = y0 + 64 * ui;
      const w = 92 * ui;
      this.plate(g, cx - w / 2, y - 12 * ui, w, 24 * ui, Math.sin(t * 24) > 0 ? '#d8241c' : INK);
      this.plate(g, cx - w / 2, y + 12 * ui, w * cl(left / 1.7), 4 * ui, '#fff');
      g.textAlign = 'center';
      g.font = `italic ${Math.round(17 * ui)}px ${FONT}`;
      g.fillStyle = '#fff';
      g.fillText('SHOOT!', cx, y + 1);
    }
    if (R.last && !R.over && t - this.lastAt < 9 && !(p && p.at > this.lastAt)) {
      const a = t - this.lastAt;
      const y = y0 + 66 * ui;
      const s = 1 + (1 - cl(a / 0.2)) ** 2 * 0.8 + Math.sin(t * 12) * 0.02;
      g.save();
      g.translate(cx, y);
      g.scale(s, s);
      g.textAlign = 'center';
      this.word(g, 'LAST ONE: COUNTS DOUBLE', 0, 0, 24 * ui, '#ffe14a', 0.2);
      g.restore();
    }

    // ---- it's in: what it was worth, and off it goes
    if (p) {
      const a = t - p.at;
      if (a > FLY + FLIGHT) this.pay = air ? p : a > 3 ? null : p;
      if (a < FLY + FLIGHT) {
        const inn = cl(a / 0.13);
        const f = cl((a - FLY) / FLIGHT) ** 2;
        const x1 = R.open ? cx - 24 * ui : cx - mid / 2 - 40 * ui;
        const y = H * 0.26 + (y0 + h / 2 - H * 0.26) * f;
        g.save();
        g.translate(cx + (x1 - cx) * f, y);
        const s = (1.9 - 0.9 * back(inn)) * (1 - f * 0.66);
        g.scale(s, s);
        g.textAlign = 'center';
        g.globalAlpha = Math.min(1, inn * 2.5);
        this.word(g, R.open ? (R.row > 1 ? `${R.row} ON THE TROT` : 'BURIED') : `+${num(p.v)}`, 0, 0, (R.open ? 44 : 58) * ui, p.gold ? '#ffd23f' : p.col, 0.15);
        g.restore();
        // the reasons, one under the other
        if (f <= 0) {
          g.textAlign = 'center';
          const rows: [string, string][] = p.tags.map(([n, v]) => [n, R.open ? '' : `+${v}`]);
          if (p.gold) rows.push(['GOLD BALL', '×2']);
          if (p.last) rows.push(['LAST ONE', '×2']);
          let x = cx;
          const px = 14 * ui;
          g.font = `italic ${Math.round(px)}px ${FONT}`;
          const ws = rows.map(([n, v]) => g.measureText(v ? `${n} ${v}` : n).width + 18 * ui);
          x -= ws.reduce((s, w) => s + w, 0) / 2;
          rows.forEach(([n, v], i) => {
            const k = cl((a - 0.09 - i * 0.07) / 0.1);
            if (k <= 0) return void (x += ws[i]);
            const ty = H * 0.26 + (42 + (1 - k) * 12) * ui;
            g.globalAlpha = k;
            this.plate(g, x + 3 * ui, ty - 10 * ui, ws[i] - 6 * ui, 20 * ui, 'rgba(12,13,16,0.86)');
            g.font = `italic ${Math.round(px)}px ${FONT}`;
            g.textAlign = 'left';
            g.fillStyle = '#fff';
            g.fillText(n, x + 9 * ui, ty + 0.5 * ui);
            const nw = g.measureText(n + ' ').width;
            g.fillStyle = /×/.test(v) ? '#ffd23f' : '#5dff9a';
            g.fillText(v, x + 9 * ui + nw, ty + 0.5 * ui);
            x += ws[i];
          });
          g.globalAlpha = 1;
        }
      }
    }
    // ---- or it isn't
    const b = this.bad;
    if (b && t - b.at < 0.75) {
      const a = t - b.at;
      const k = cl(a / 0.1);
      g.save();
      g.globalAlpha = cl((0.75 - a) / 0.15);
      g.translate(cx + Math.sin(a * 70) * (1 - cl(a / 0.3)) * 10 * ui, H * 0.27);
      const s = 1.5 - 0.5 * k;
      g.scale(s, s);
      g.textAlign = 'center';
      this.word(g, b.why, 0, 0, 34 * ui, '#fff', 0.19);
      if (b.lost > 1) this.word(g, `×${b.lost} LOST`, 0, 32 * ui, 20 * ui, '#ff5a48', 0.24);
      g.restore();
    }
    // ---- and that's the lot
    if (R.over) {
      const a = t - this.hornAt;
      const k = cl(a / 0.2);
      g.fillStyle = `rgba(6,7,10,${0.5 * k})`;
      g.fillRect(0, 0, W, H);
      g.save();
      g.translate(cx, H * 0.46);
      const s = 2.4 - 1.4 * back(k);
      g.scale(s, s);
      g.globalAlpha = Math.min(1, k * 2);
      g.textAlign = 'center';
      this.word(g, 'TIME!', 0, 0, 104 * ui, '#ffe14a', 0.12);
      g.restore();
    }
    g.restore();
  }

  /** No clock: how many on the trot, and the most there have been. */
  private tally(g: CanvasRenderingContext2D, cx: number, y0: number, h: number, ui: number, t: number, mult: number, col: string) {
    const R = this.R;
    const w = 206 * ui;
    const x = cx - w / 2;
    const H = h + 6 * ui;
    const slam = cl(1 - (t - this.up.at) / 0.34);
    this.plate(g, x - 2 * ui, y0 - 2 * ui, w + 4 * ui, H + 4 * ui, slam > 0.5 ? '#fff' : INK);
    this.plate(g, x, y0, w, H, '#23252c');
    this.plate(g, x, y0, 74 * ui, H, mult > 1 ? col : '#3a3e49');
    const s = 1 + this.bump * 0.32;
    g.save();
    g.translate(x + 37 * ui, y0 + H / 2 + 1);
    g.scale(s, s);
    g.textAlign = 'center';
    g.font = `italic ${Math.round(30 * ui)}px ${FONT}`;
    g.fillStyle = mult > 1 ? INK : '#fff';
    g.fillText(String(Math.round(this.shown)), 0, 0);
    g.restore();
    g.textAlign = 'left';
    g.font = `italic ${Math.round(15 * ui)}px ${FONT}`;
    g.fillStyle = '#fff';
    g.fillText('ON THE TROT', x + 84 * ui, y0 + H * 0.34);
    const best = Math.max(this.best, R.best);
    g.font = `${Math.round(10.5 * ui)}px ${FONT}`;
    g.fillStyle = this.beat ? '#5dff9a' : 'rgba(255,255,255,0.62)';
    g.fillText([best ? `${this.beat ? 'NEW BEST' : 'BEST'} ${best}` : '', R.n > 1 ? `${R.goals} OF ${R.n - (R.live ? 1 : 0)}` : best ? 'NO CLOCK' : 'NO CLOCK. TAKE YOUR TIME'].filter(Boolean).join('  ·  '), x + 84 * ui, y0 + H * 0.74);
  }

  /** Heat coming in at the sides; past ×3 it's got tongues. */
  private edges(g: CanvasRenderingContext2D, W: number, H: number, ui: number, t: number, mult: number, col: string) {
    const beat = 0.5 + 0.5 * Math.sin(t * (4 + mult * 1.6));
    const w = (34 + mult * 13) * ui;
    const a = Math.round((0.16 + mult * 0.045 + beat * 0.08) * 255)
      .toString(16)
      .padStart(2, '0');
    for (const sd of [0, 1]) {
      const x0 = sd ? W : 0;
      const dir = sd ? -1 : 1;
      const q = g.createLinearGradient(x0, 0, x0 + dir * w, 0);
      q.addColorStop(0, col + a);
      q.addColorStop(1, col + '00');
      g.fillStyle = q;
      g.fillRect(sd ? W - w : 0, 0, w, H);
      if (mult < 4) continue;
      for (const [reach, c, sp] of [
        [mult === 5 ? 34 : 22, col + 'a6', 5.2],
        [mult === 5 ? 17 : 10, '#fff3b0b0', 7.4],
      ] as [number, string, number][]) {
        g.fillStyle = c;
        g.beginPath();
        g.moveTo(x0, H);
        const n = 11;
        for (let i = 0; i <= n; i++) {
          // each one licks up at its own pace
          const y = H - (i / n) * H * 1.05;
          const f = 0.5 + 0.5 * Math.sin(t * sp + i * 2.4 + sd * 1.7) * Math.sin(t * 2.3 + i * 1.1);
          const fade = 1 - (i / n) * 0.75;
          g.lineTo(x0 + dir * 2 * ui, y + (H / n) * 0.42);
          g.lineTo(x0 + dir * reach * ui * f * fade, y - (H / n) * 0.2);
        }
        g.lineTo(x0, 0);
        g.closePath();
        g.fill();
      }
    }
  }
}
