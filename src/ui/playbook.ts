// The Playbook: every move, done live on the floor behind the page by one of yours, with his thumbs on the glass beside
// him; one tap and it's your turn. The cards along the bottom are the same moves chalked on a wall.
import { TEAMS } from '../data/teams';
import { dense } from '../fit';
import { ARENAS } from '../game/arenas';
import { audio } from '../game/audio';
import type { Match } from '../game/match';
import { CATS, Coach, MOVES, type Move, chalk } from '../moves';
import type { Input } from '../sim/types';
import { MOVE_PAY, movesDone, nailMove, save } from '../store';
import { btn, h, mount, scr, topBar, touch } from './dom';
import { beginSchool, lessonStage } from './game';
import { mainMenu } from './menus';
import { sticker } from './stickers';

const FONT = 'Anton, "Lax Marks", Impact, sans-serif';
const PI = Math.PI;

// ---------------------------------------------------------------- chalk

/** The same wobble every time for the same line. */
const wob = (n: number) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5;
  return (v - Math.floor(v)) * 2 - 1;
};

/** The move as somebody would chalk it up: O is yours, X is theirs, dashes are the ball. */
export function drawChalk(cv: HTMLCanvasElement, i: number) {
  const g = cv.getContext('2d')!;
  const dpr = dense(3);
  const W = cv.clientWidth || 88;
  const H = cv.clientHeight || 66;
  cv.width = Math.round(W * dpr);
  cv.height = Math.round(H * dpr);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const c = chalk(i);
  // everything in it, and the goal if it isn't far
  let x0 = 1e9;
  let x1 = -1e9;
  let y0 = 1e9;
  let y1 = -1e9;
  const eat = (x: number, y: number) => {
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  };
  for (const m of c.men) if (m.id % 6 !== 5) eat(m.x, m.y);
  for (const r of c.runs) for (const p of r.p) if (r.id % 6 !== 5) eat(...p);
  for (const b of c.balls) eat(...b.a), eat(...b.b);
  for (const d of [1, -1]) if (Math.abs(d * 88 - (d > 0 ? x1 : x0)) < 26) eat(d * 90, 5), eat(d * 90, -5);
  const u = Math.max(3.2, W / 26);
  const k = Math.min((W - u * 2.6) / Math.max(18, y1 - y0), (H - u * 2.6) / Math.max(18, x1 - x0));
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  // up the floor is up the card, the way you see it when you play
  const P = (x: number, y: number): [number, number] => [W / 2 + (y - cy) * k, H / 2 - (x - cx) * k];
  g.lineCap = g.lineJoin = 'round';
  let seed = i * 53 + 7;
  /** Twice over, a hair apart, like a hand would. */
  const line = (pts: [number, number][], col: string, w: number, dash = false, arrow = false) => {
    if (pts.length < 2) return;
    g.strokeStyle = col;
    for (let q = 0; q < 2; q++) {
      g.lineWidth = w * (q ? 0.55 : 1);
      g.globalAlpha = q ? 0.55 : 0.92;
      g.setLineDash(dash ? [u * 0.95, u * 0.95] : []);
      g.beginPath();
      pts.forEach(([x, y], n) => {
        const X = x + wob(seed++) * u * 0.1;
        const Y = y + wob(seed++) * u * 0.1;
        if (!n) g.moveTo(X, Y);
        else if (n < pts.length - 1) g.quadraticCurveTo(X, Y, (X + pts[n + 1][0]) / 2, (Y + pts[n + 1][1]) / 2);
        else g.lineTo(X, Y);
      });
      g.stroke();
    }
    g.setLineDash([]);
    g.globalAlpha = 0.92;
    if (arrow) {
      const [ex, ey] = pts[pts.length - 1];
      // which way it was going a little way back, so a wobble at the end doesn't turn the head
      let j = pts.length - 2;
      while (j > 0 && Math.hypot(ex - pts[j][0], ey - pts[j][1]) < u * 1.5) j--;
      const a = Math.atan2(ey - pts[j][1], ex - pts[j][0]);
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(ex - Math.cos(a - 0.6) * u * 1.4, ey - Math.sin(a - 0.6) * u * 1.4);
      g.lineTo(ex, ey);
      g.lineTo(ex - Math.cos(a + 0.6) * u * 1.4, ey - Math.sin(a + 0.6) * u * 1.4);
      g.stroke();
    }
    g.globalAlpha = 1;
  };
  // the floor: a goal and its crease, halfway if it's in there
  const dim = 'rgba(214,222,235,0.5)';
  for (const d of [1, -1]) {
    const arc: [number, number][] = [];
    for (let n = 0; n <= 12; n++) {
      const a = PI / 2 + (n / 12) * PI;
      arc.push(P(d * (88 + Math.cos(a) * 9.25), Math.sin(a) * 9.25));
    }
    line(arc, dim, 1);
    line([P(d * 88, -3.3), P(d * 91.5, -2.6), P(d * 91.5, 2.6), P(d * 88, 3.3), P(d * 88, -3.3)], dim, 1.5);
  }
  line([P(0, -44), P(0, 44)], 'rgba(214,222,235,0.28)', 1);
  const you = '#ffe14a';
  const mine = '#f4f6fa';
  const his = '#ff7a5c';
  for (const r of c.runs) {
    if (r.id % 6 === 5 || r.p.length < 3) continue;
    line(r.p.map(([x, y]) => P(x, y)), r.id === 0 ? you : r.id < 6 ? mine : his, r.id === 0 ? 2.1 : 1.6, false, true);
  }
  for (const b of c.balls) line([P(...b.a), P(...b.b)], '#8fe0ff', b.shot ? 2 : 1.7, !b.shot, true);
  for (const m of c.marks) {
    const [x, y] = P(m.x, m.y);
    if (m.k === 'crunch') {
      g.fillStyle = '#ffe14a';
      g.strokeStyle = '#17181d';
      g.lineWidth = 1;
      g.beginPath();
      for (let n = 0; n < 16; n++) {
        const a = (n / 16) * PI * 2;
        const q = u * (n % 2 ? 0.85 : 1.75);
        g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
      }
      g.closePath();
      g.stroke();
      g.fill();
    } else if (m.k === 'swerve') {
      line([[x - u * 1.5, y + u * 1.2], [x + u * 1.3, y + u * 0.4], [x - u * 1.3, y - u * 0.4], [x + u * 1.5, y - u * 1.2]], you, 2.2);
    } else if (m.k === 'leap') {
      line([[x - u * 1.7, y - u * 0.6], [x, y - u * 2.1], [x + u * 1.7, y - u * 0.6]], you, 2.2);
    } else {
      line([[x - u * 1.2, y + u * 0.9], [x - u * 0.9, y - u * 1.1], [x - u * 0.1, y - u * 0.1], [x + u * 0.4, y - u * 2], [x + u * 1.2, y + u * 0.9]], '#ff8a2a', 2.2);
    }
  }
  for (const m of c.men) {
    const [x, y] = P(m.x, m.y);
    const r = u * (m.id % 6 === 5 ? 0.75 : 0.95);
    g.lineWidth = 2;
    if (m.id < 6) {
      g.strokeStyle = m.id ? mine : you;
      g.fillStyle = m.id ? '#22252d' : you;
      g.beginPath();
      g.arc(x, y, r, 0, PI * 2);
      g.fill();
      g.stroke();
    } else {
      line([[x - r, y - r], [x + r, y + r]], his, 2.2);
      line([[x + r, y - r], [x - r, y + r]], his, 2.2);
    }
  }
}

// ---------------------------------------------------------------- thumbs

type Id = 'a' | 'b' | 'c' | 'g';
/** Where the buttons sit on a phone, on a little one 230 by 118. */
const SPOT: Record<Id, [number, number, number]> = { b: [190, 77, 24], a: [140, 89, 18], c: [181, 27, 18], g: [130, 42, 16] };
const KEYS: Record<Id, string> = { a: 'J', b: 'K', c: 'L', g: 'E' };

/** His thumbs: what the script is pressing, on a phone the size of a matchbox (or on the keys). */
class Thumbs {
  private at = { x: 52, y: 78, on: 0, d: 0 };
  private r = { x: 176, y: 62, d: 0 };
  private held: Partial<Record<Id, number>> = {};
  private word = { t: '', at: -9, x: 0, y: 0 };
  private rip: { x: number; y: number; t: number }[] = [];
  private t = 0;
  private keys = !touch();

  constructor(readonly cv: HTMLCanvasElement) {}

  clear() {
    this.held = {};
    this.word.at = -9;
    this.rip.length = 0;
  }

  draw(dt: number, inp: Input, pad: Match['pad'], c: Coach, col: string) {
    const cv = this.cv;
    const g = cv.getContext('2d')!;
    const dpr = dense(3);
    const k = (cv.clientWidth || 230) / 230;
    const W = Math.round(230 * k * dpr);
    if (cv.width !== W) {
      cv.width = W;
      cv.height = Math.round(118 * k * dpr);
    }
    this.t += dt;
    g.setTransform(dpr * k, 0, 0, dpr * k, 0, 0);
    g.clearRect(0, 0, 230, 118);
    const down: Record<Id, boolean> = { a: inp.a, b: inp.b, c: inp.c, g: inp.g };
    const lab: Record<Id, string> = { ...pad.lab, g: pad.grit >= 2 ? 'RAMPAGE' : 'GRIT' };
    const ids = (['b', 'a', 'c', 'g'] as Id[]).filter((id) => c.m.on.includes(id));
    // what each press turned out to be: a tap, a hold, or letting go of one
    for (const id of ids) {
      const h0 = this.held[id];
      const [x, y] = this.spot(id);
      if (down[id] && h0 === undefined) {
        this.held[id] = this.t;
        this.rip.push({ x, y, t: this.t });
        this.word = { t: 'TAP', at: this.t, x, y };
      } else if (down[id] && this.t - h0! > 0.16) this.word = { t: 'HOLD', at: this.t, x, y };
      else if (!down[id] && h0 !== undefined) {
        if (this.t - h0 > 0.16) this.word = { t: 'LET GO', at: this.t, x, y };
        delete this.held[id];
      }
    }
    if (this.keys) this.board(g, inp, ids, lab, pad.charge, col);
    else this.glass(g, dt, inp, ids, down, lab, pad.charge, col);
    this.rip = this.rip.filter((q) => {
      const a = (this.t - q.t) / 0.42;
      if (a >= 1) return false;
      g.strokeStyle = `rgba(255,225,74,${(1 - a) * 0.95})`;
      g.lineWidth = 4 * (1 - a) + 0.6;
      g.beginPath();
      g.arc(q.x, q.y, 18 + a * 22, 0, PI * 2);
      g.stroke();
      return true;
    });
    const w = this.word;
    const age = this.t - w.at;
    if (age < 0.7) {
      g.globalAlpha = Math.min(1, (0.7 - age) * 5);
      g.font = `italic 15px ${FONT}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const tw = g.measureText(w.t).width + 12;
      const x = Math.min(228 - tw / 2, w.x - (this.keys ? 0 : 6));
      const y = Math.max(10, w.y - (this.keys ? 30 : 36));
      g.fillStyle = w.t === 'LET GO' ? '#2bd65b' : '#ffe14a';
      g.beginPath();
      g.moveTo(x - tw / 2 + 3, y - 9);
      g.lineTo(x + tw / 2 + 3, y - 9);
      g.lineTo(x + tw / 2 - 3, y + 9);
      g.lineTo(x - tw / 2 - 3, y + 9);
      g.fill();
      g.fillStyle = '#131417';
      g.fillText(w.t, x, y + 1);
      g.globalAlpha = 1;
    }
  }

  private spot(id: Id): [number, number] {
    if (!this.keys) return [SPOT[id][0], SPOT[id][1]];
    const x = { a: 122, b: 158, c: 194, g: 122 }[id];
    return [x, id === 'g' ? 34 : 76];
  }

  /** A desk player's hands: the keys, lit as they go down. */
  private board(g: CanvasRenderingContext2D, inp: Input, ids: Id[], lab: Record<Id, string>, charge: number, col: string) {
    const cap = (x: number, y: number, t: string, on: boolean, tint = '#ffe14a', sub = '') => {
      g.fillStyle = 'rgba(0,0,0,0.45)';
      g.beginPath();
      g.roundRect(x - 15, y - 12, 30, 30, 5);
      g.fill();
      g.fillStyle = on ? tint : '#2b2f39';
      g.beginPath();
      g.roundRect(x - 15, y - 15 + (on ? 2 : 0), 30, 29, 5);
      g.fill();
      g.strokeStyle = on ? '#fff' : 'rgba(255,255,255,0.35)';
      g.lineWidth = 1.4;
      g.stroke();
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `15px ${FONT}`;
      g.fillStyle = on ? '#131417' : '#fff';
      g.fillText(t, x, y + (on ? 2 : 0));
      if (sub) {
        g.font = `9px ${FONT}`;
        g.fillStyle = '#c9ccd5';
        g.fillText(sub, x, y + 24);
      }
    };
    cap(50, 44, 'W', inp.mx > 0.3);
    cap(16, 78, 'A', inp.my < -0.3);
    cap(50, 78, 'S', inp.mx < -0.3);
    cap(84, 78, 'D', inp.my > 0.3);
    for (const id of ids) {
      const [x, y] = this.spot(id);
      cap(x, y, KEYS[id], inp[id], id === 'g' ? '#ff7a1a' : undefined, lab[id]);
      if (id === 'b' && charge > 0) {
        g.fillStyle = 'rgba(0,0,0,0.5)';
        g.fillRect(x - 17, y - 25, 34, 6);
        g.fillStyle = charge >= 0.8 && charge <= 1 ? '#2bd65b' : col;
        g.fillRect(x - 17, y - 25, 34 * Math.min(1, charge), 6);
      }
    }
  }

  /** A thumb laid on the glass from the bottom corner: the tip's what counts. */
  private thumb(g: CanvasRenderingContext2D, x: number, y: number, bx: number, by: number, press: number) {
    const a = Math.atan2(by - y, bx - x);
    const L = Math.hypot(bx - x, by - y);
    g.save();
    g.translate(x, y);
    g.rotate(a);
    const r = 13 - press * 1.6;
    g.beginPath();
    g.moveTo(0, -r);
    g.bezierCurveTo(L * 0.3, -r * 1.02, L * 0.5, -r * 1.3, L, -r * 1.55);
    g.lineTo(L, r * 1.55);
    g.bezierCurveTo(L * 0.5, r * 1.3, L * 0.3, r * 1.02, 0, r);
    g.arc(0, 0, r, PI / 2, PI * 1.5);
    g.closePath();
    const f = g.createLinearGradient(0, 0, L, 0);
    f.addColorStop(0, `rgba(255,255,255,${0.62 + press * 0.3})`);
    f.addColorStop(0.55, 'rgba(255,255,255,0.3)');
    f.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = f;
    g.fill();
    g.strokeStyle = 'rgba(10,11,14,0.5)';
    g.lineWidth = 1.2;
    g.stroke();
    // the nail
    g.beginPath();
    g.ellipse(-1, 0, r * 0.62, r * 0.56, 0, 0, PI * 2);
    g.fillStyle = `rgba(255,255,255,${0.35 + press * 0.3})`;
    g.fill();
    g.restore();
  }

  private glass(g: CanvasRenderingContext2D, dt: number, inp: Input, ids: Id[], down: Record<Id, boolean>, lab: Record<Id, string>, charge: number, col: string) {
    g.save();
    g.beginPath();
    g.roundRect(1.5, 1.5, 227, 115, 15);
    g.fillStyle = 'rgba(13,14,18,0.82)';
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.55)';
    g.lineWidth = 2.4;
    g.stroke();
    g.clip();
    // the stick (forward on the floor is up the glass)
    const R = 27;
    const sx = 50;
    const sy = 68;
    const mag = Math.hypot(inp.mx, inp.my);
    g.fillStyle = 'rgba(255,255,255,0.07)';
    g.strokeStyle = `rgba(255,255,255,${mag > 0.1 ? 0.75 : 0.35})`;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(sx, sy, R, 0, PI * 2);
    g.fill();
    g.stroke();
    if (inp.spr && mag > 0.3) {
      g.strokeStyle = '#ffe14a';
      g.beginPath();
      g.arc(sx, sy, R + 4, 0, PI * 2);
      g.stroke();
    }
    const ez = Math.min(1, dt * 15);
    const L = this.at;
    const px = sx + inp.my * R;
    const py = sy - inp.mx * R;
    L.on += ((mag > 0.1 ? 1 : 0) - L.on) * ez;
    L.x += (px - L.x) * ez;
    L.y += (py - L.y) * ez;
    if (mag > 0.1) {
      g.strokeStyle = 'rgba(255,225,74,0.9)';
      g.lineWidth = 4;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(sx, sy);
      g.lineTo(L.x, L.y);
      g.stroke();
    }
    let go: [number, number] | null = null;
    for (const id of ids) {
      const [x, y, r] = SPOT[id];
      const on = down[id];
      if (on) go = [x, y];
      const t = lab[id];
      const rr = r * (on ? 0.92 : 1);
      g.fillStyle = id === 'g' ? (t === 'RAMPAGE' ? '#e0102f' : '#ff7a1a') : id === 'b' ? col : 'rgba(70,75,88,0.95)';
      g.globalAlpha = t ? 1 : 0.35;
      g.beginPath();
      g.arc(x, y, rr, 0, PI * 2);
      g.fill();
      g.strokeStyle = on ? '#fff' : 'rgba(255,255,255,0.7)';
      g.lineWidth = on ? 3 : 1.8;
      g.stroke();
      if (id === 'b' && charge > 0) {
        g.strokeStyle = charge >= 0.8 && charge <= 1 ? '#2bd65b' : charge > 1 ? '#ff4a3a' : '#ffe14a';
        g.lineWidth = 4.5;
        g.beginPath();
        g.arc(x, y, r + 5, -PI / 2, -PI / 2 + PI * 2 * Math.min(1, charge));
        g.stroke();
      }
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `${t.length > 7 ? 7.5 : t.length > 5 ? 9 : 10.5}px ${FONT}`;
      g.lineWidth = 2.6;
      g.strokeStyle = 'rgba(0,0,0,0.7)';
      g.strokeText(t, x, y + 0.5);
      g.fillStyle = '#fff';
      g.fillText(t, x, y + 0.5);
      g.globalAlpha = 1;
    }
    const q = this.r;
    const k = Math.min(1, dt * 20);
    // resting between them, or on its way to the next one
    const rest = SPOT[ids[0] ?? 'b'];
    q.x += ((go ? go[0] : rest[0] - 8) + 5 - q.x) * k;
    q.y += ((go ? go[1] : rest[1] - 12) + 7 - q.y) * k;
    q.d += ((go ? 1 : 0) - q.d) * k;
    L.d += (Math.min(1, mag) - L.d) * k;
    this.thumb(g, L.x - 2, L.y + 4, -6, 150, L.d);
    if (ids.length) this.thumb(g, q.x, q.y, 250, 150, q.d);
    g.restore();
  }
}

// ---------------------------------------------------------------- the screen

const got = (m: Move) => !!save.moves?.[m.id];
const nextOne = (from = -1) => {
  for (let n = 1; n <= MOVES.length; n++) {
    const i = (from + n + MOVES.length) % MOVES.length;
    if (!got(MOVES[i])) return i;
  }
  return -1;
};
const foe = () => TEAMS[save.crew.c1 === TEAMS[1].c1 ? 2 : 1];

/** Open on a move (the next one you haven't done, if it isn't said which), or on the rules. */
export function playbook(on?: string, back: () => void = () => mainMenu()) {
  let i = MOVES.findIndex((m) => m.id === on);
  if (i < 0) i = Math.max(0, nextOne());
  let tab: number = on === 'rules' ? 3 : MOVES[i].cat;
  const teams: [typeof save.crew, typeof save.crew] = [save.crew, foe()];
  const c = new Coach(touch(), teams, i);
  const cv = h('canvas', { class: 'plpad' });
  const thumbs = new Thumbs(cv);
  let trying = false;
  const m = lessonStage(
    c,
    teams,
    ARENAS[0],
    () => (trying ? watch() : undefined),
    (dt) => {
      if (!trying && cv.isConnected) thumbs.draw(dt, c.inp, m.pad, c, m.r.kits[0].c1);
    },
  );
  /** Room for the page round it, or the whole screen when it's yours. */
  const frame = (mine: boolean) => {
    if (m.r.gl) m.r.gl.off = mine ? [0, 0] : [0.05, 0.17];
    m.r.userZoom = (save.settings.zoom || 1) * (mine ? 1.06 : 1.3);
  };

  const say = h('div', { class: 'plsay' });
  const cards = h('div', { class: 'plcards' });
  const tabs = h('div', { class: 'cltabs' });
  const go = h('div', { class: 'plgo' });
  const count = h('div', { class: 'tcount' });
  const page = scr('live plbook', topBar('PLAYBOOK', back, tabs, count), say, cv, rules(), h('div', { class: 'plbar' }, cards, go));

  const draw = (fresh = true) => {
    const mv = MOVES[i];
    count.textContent = `${movesDone()} / ${MOVES.length}`;
    page.classList.toggle('rules', tab === 3);
    tabs.replaceChildren(
      ...[...CATS, 'THE RULES'].map((name, k) => {
        const l = MOVES.filter((x) => x.cat === k);
        return h(
          'button',
          {
            class: k === tab ? 'on' : '',
            onclick: () => {
              if (k === tab) return;
              audio.play('click');
              tab = k;
              if (k < 3) {
                // the first one of these you haven't got yet
                const q = MOVES.findIndex((x) => x.cat === k && !got(x));
                i = q >= 0 ? q : MOVES.findIndex((x) => x.cat === k);
                show();
              }
              draw();
            },
          },
          h('b', null, name),
          h('small', null, k === 3 ? 'AND THE REST' : `${l.filter(got).length} / ${l.length}`),
        );
      }),
    );
    if (tab === 3) return;
    if (fresh) {
      say.classList.remove('in');
      void say.offsetWidth;
      say.classList.add('in');
    }
    say.replaceChildren(h('h2', null, mv.title), h('em', null, mv.why), h('p', null, mv.say[touch() ? 0 : 1]));
    // (all on the one line, however many there are)
    cards.style.setProperty('--n', String(Math.max(8, MOVES.filter((x) => x.cat === tab).length)));
    cards.replaceChildren(
      ...MOVES.map((x, k) => {
        if (x.cat !== tab) return null;
        const pic = h('canvas');
        const el = h(
          'button',
          {
            class: 'plc' + (k === i ? ' on' : '') + (got(x) ? ' got' : ''),
            'aria-label': x.title,
            onclick: () => {
              if (k === i) return tryIt();
              audio.play('click');
              i = k;
              show();
              draw();
            },
          },
          pic,
          h('b', null, x.title),
          got(x) ? h('i', null, '✔') : null,
        );
        requestAnimationFrame(() => pic.isConnected && drawChalk(pic, k));
        return el;
      }).filter((x): x is HTMLButtonElement => !!x),
    );
    go.replaceChildren(btn('TRY IT ▶', tryIt, 'pri big', got(mv) ? 'AGAIN' : `+$${MOVE_PAY}`));
  };

  const show = () => {
    thumbs.clear();
    c.pick(m.s, i, true);
    m.cutTo();
  };

  /** Back to being shown. */
  function watch(first = false) {
    if (trying) audio.crowd(false);
    trying = false;
    frame(false);
    show();
    if (!first) tab = MOVES[i].cat;
    draw();
    mount(page);
  }

  /** Your go. */
  function tryIt() {
    audio.unlock();
    trying = true;
    frame(true);
    c.pick(m.s, i, false);
    m.cutTo();
    audio.crowd(true, 0.3);
    const slot = h('div', { class: 'plnext' });
    mount(h('div', { class: 'scr schoolui pltry' + (save.settings.lefty ? ' lefty' : '') }, btn('◀ MOVES', () => watch(), 'ghost sm'), slot));
    c.nail = (mv) => {
      const r = nailMove(mv.id);
      const n = nextOne(i);
      if (r.cash) audio.play('cash');
      const all = r.all;
      slot.replaceChildren(
        ...([
          h('div', { class: 'pldone' + (r.cash ? ' new' : '') }, h('b', null, '✔ NAILED IT'), r.cash ? h('em', null, `+$${r.cash}`) : null, h('small', null, `${movesDone()} / ${MOVES.length}`)),
          all ? h('div', { class: 'plall' }, sticker('book'), h('div', null, h('b', null, all.name), h('span', null, 'That is every move there is. Go and use them.'))) : null,
          n >= 0 && n !== i ? btn('NEXT ▶', () => ((i = n), watch()), 'pri', MOVES[n].title) : all ? btn('PLAY ▶', () => mainMenu(), 'pri') : null,
        ].filter(Boolean) as HTMLElement[]),
      );
    };
  }

  watch(true);
}

// ---------------------------------------------------------------- the rest of it, in words

const li = (b: string, ...t: (string | Node)[]) => h('li', null, h('b', null, b), ' ', ...t);

function rulePanels() {
  const T = touch();
  const S = T ? 'SHOOT' : 'K';
  return [
    h(
      'div',
      { class: 'panel' },
      h('h3', null, 'THE GAME'),
      h(
        'ul',
        null,
        li('5 AND A GOALIE', 'a side, four quarters. Tied at the end? The next goal wins.'),
        li('30 SECONDS', 'to get a shot away. Off the goalie or the pipe starts it again.'),
        li('8 SECONDS', 'to get it over halfway, and no going back once you are in.'),
        li('THE CREASE', "is the goalie’s. You can fly over it. You cannot stand in it."),
        li('PENALTIES', '(league rules): slashing from behind, boarding, hitting a man who never had it. 30 seconds in the box, or until they score.'),
      ),
    ),
    h(
      'div',
      { class: 'panel' },
      h('h3', null, 'GOOD TO KNOW'),
      h(
        'ul',
        null,
        li('PICK A CORNER', T ? 'Slide your thumb on SHOOT while you hold it. Green corners are the ones he cannot reach.' : 'Steer while you hold K. Green corners are the ones he cannot reach.'),
        li('ONE LOOSE', `in front of their net? Run at it and hit ${S}. It goes straight back in.`),
        T ? li('TAP A TEAMMATE', 'on the floor and it goes straight to him.') : li('J', 'passes to whoever you are pointing at.'),
        li('SPRINT', T ? 'by pushing the stick to its edge. Watch the yellow ring around your man.' : 'with SHIFT. Watch the yellow ring around your man.'),
        li('SWITCH', 'takes the man nearest the ball. Point first to pick another.'),
        li('LET GO', 'of the stick on defense and he drifts back to the man he’s guarding.'),
        li('TURN YOUR BACK', 'on a checker and he has to reach through you.'),
      ),
    ),
    h(
      'div',
      { class: 'panel' },
      h('h3', null, 'WHAT FILLS THE BAR'),
      h(
        'ul',
        null,
        li('GRIT', 'comes from hits, strips, saves, dodges and goals. Full? Go off for ten seconds, or sit on it and wait for a RAMPAGE.'),
        li('STYLE CHAIN', `every different move in one trip up the floor adds a link. Score on x2 or better for more GRIT.`),
        li('DARES', 'the stands bet you cannot. Do it before the bar runs out for cash.'),
        li('SCRAPS', "now and then a big hit starts one. Jab, haymaker, block, lean away. Win it and you’re halfway to GRIT."),
        li('READ THE GOALIE', `Shots in a hurry rattle him. Keep the ${S} coming.`),
      ),
    ),
  ];
}

function rules() {
  return h('div', { class: 'plrules' }, h('div', { class: 'plrow' }, rulePanels()), h('div', { class: 'plfoot' }, h('span', null, 'Never played? Six quick drills, a minute all in.'), btn('RUN THE DRILLS', () => beginSchool(() => mainMenu()), 'pri sm')));
}

/** All of it in words, for the middle of a game. */
export function playbookText(): HTMLDivElement {
  const T = touch() ? 0 : 1;
  return h(
    'div',
    { class: 'help' },
    CATS.map((name, k) => h('div', { class: 'panel' }, h('h3', null, name), h('ul', null, MOVES.filter((m) => m.cat === k).map((m) => li(m.title, m.say[T]))))),
    rulePanels(),
  );
}
