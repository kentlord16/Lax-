// Plays a kept goal back as a clip: the frames through the 3D scene, whatever cameras the edit calls for, and the
// writing on top, all onto one canvas. Give it a time and it gives you that picture, so it can be watched live or
// turned into a file a frame at a time.
import { ballById, blastById, headById, trailById } from '../data/gear';
import { createState } from '../sim/sim';
import { GOAL_X, PH, PS, S } from '../sim/types';
import { Cine } from './cine';
import { Clip, CutId, Plan, landing, plan, stepAt, tailOf, tween } from './clip';
import { LookId, overlay } from './clipart';
import { looseAt } from './maskoff';
import { Fx } from './fx';
import { blastAt, blastShow } from './gearfx';
import { RView, Renderer } from './render';

export type Shape = 'tall' | 'wide';
export interface Cue {
  t: number;
  n: string;
  vol?: number;
  rate?: number;
}

const DEG = Math.PI / 180;

export class Theatre {
  plan: Plan;
  shape: Shape = 'tall';
  cut: CutId = 'director';
  look: LookId = 'clean';
  /** Where we are, in seconds. */
  t = 0;
  /** What's heard as it goes by. */
  onCue: ((c: Cue) => void) | null = null;
  site = '';
  private fx = new Fx();
  private s: S;
  private r: Renderer;
  private cine = new Cine();
  /** The flat layer: only used where the scene can't draw its own air, or there's no 3D at all. */
  private flat = document.createElement('canvas');
  private tint = document.createElement('canvas');
  private beat = -1;
  /** Time in the picture, which slows down when it does. */
  private vt = 0;
  private cues: Cue[] = [];
  private done = 0;
  private lit = false;

  constructor(
    public clip: Clip,
    public out: HTMLCanvasElement,
  ) {
    const o = clip.set;
    this.s = createState({ ...o.cfg, drill: undefined }, o.teams, 1);
    this.r = new Renderer(this.flat, o.arena, o.teams, this.fx);
    this.r.persp = true;
    this.r.use3d();
    this.r.trail = trailById(o.trail);
    this.r.trail2 = trailById(o.theirs?.trail);
    const gl = this.r.gl;
    if (gl) {
      gl.celly = o.celly || 'mix';
      gl.head = headById(o.head);
      gl.head2 = headById(o.theirs?.head);
      gl.ball = ballById(o.ball);
      gl.hoist = -1;
      const m = clip.mask;
      if (m?.f) gl.maskFly = { t: 1, f: m.f };
      if (m?.hurt[0]) gl.crack(1, ...m.hurt);
      if (o.party) gl.setRules(o.party.map((q) => q.id));
    }
    this.plan = plan(clip, this.cut);
    this.set({});
  }

  destroy() {
    this.r.destroy();
  }

  /** Change the edit; it starts again from the top. */
  set(o: { shape?: Shape; cut?: CutId; look?: LookId }) {
    if (o.shape) this.shape = o.shape;
    if (o.look) this.look = o.look;
    if (o.cut) this.cut = o.cut;
    this.plan = plan(this.clip, this.cut, this.shape === 'tall');
    this.cues = this.script();
    this.r.gl?.tone(this.look === 'noir' ? 1.75 : this.look === 'tape' ? 0.7 : 1, this.look === 'noir' ? 0 : this.look === 'tape' ? 1.18 : this.look === 'crew' ? 0.55 : 1);
    this.rewind();
  }

  /** How big a picture to draw: `px` along its short side, and how much of that the 3D gets. */
  size(px: number, k = 1) {
    const [w, h] = this.shape === 'tall' ? [px, Math.round((px * 16) / 9)] : [Math.round((px * 16) / 9), px];
    // (video encoders want even numbers)
    const W = w & ~1;
    const H = h & ~1;
    if (this.out.width !== W || this.out.height !== H) {
      this.out.width = W;
      this.out.height = H;
    }
    const r = this.r;
    r.W = W;
    r.H = H;
    r.dpr = 1;
    r.ui = px / 390;
    this.flat.width = W;
    this.flat.height = H;
    if (r.gl) {
      r.gl.gl.resize(W, H, k);
      r.gl.W = W;
      r.gl.H = H;
    }
  }

  /** Everything you'd hear, and when. */
  script(): Cue[] {
    const p = this.plan;
    const q: Cue[] = [];
    p.shots.forEach((x, i) => q.push({ t: x.t, n: 'shot', vol: i ? 0.7 : 1, rate: x.k > 0.8 ? 1 : 0.62 }));
    p.goals.forEach((x, i) => {
      if (i) q.push({ t: x.t, n: 'net', vol: 1.3, rate: 0.5 }, { t: x.t, n: 'bighit', vol: 0.55, rate: 0.55 });
      else q.push({ t: x.t, n: 'net', vol: 1.2 }, { t: x.t, n: 'bighit', vol: 0.5, rate: 0.8 }, { t: x.t + 0.05, n: 'horn', vol: 0.8 }, { t: x.t, n: 'cheer' });
    });
    p.cuts.forEach((t) => q.push({ t: Math.max(0, t - 0.12), n: 'dodge', vol: 2, rate: 0.8 }));
    q.push({ t: p.plate + 0.05, n: 'hit', vol: 0.8 }, { t: p.plate + 0.1, n: 'cheer', vol: 0.8 });
    q.push({ t: p.len - 1.3, n: 'rip', vol: 0.5, rate: 0.7 }, { t: p.len - 1.18, n: 'bighit', vol: 0.45, rate: 0.7 });
    return q.sort((a, b) => a.t - b.t);
  }
  /** How loud the place is, through the clip. */
  crowd(): [number, number][] {
    const g = this.plan.goals[0]?.t ?? 1;
    const p = Math.max(g + 1.2, this.plan.plate);
    return [[Math.max(0.1, g - 1), 0.3], [g, 0.5], [g + 0.15, 1], [g + 1, 0.55], [p, 0.6], [p + 0.3, 0.9], [this.plan.len, 0.5]];
  }
  /** Where the music comes in so that the goal lands on the one. */
  get drop() {
    return (this.plan.goals[0]?.t ?? 0) % 2.5;
  }

  rewind() {
    this.t = 0;
    this.beat = -1;
    this.done = 0;
    this.lit = false;
    this.fx.clear();
    this.cine.cut();
  }

  /** The picture `t` seconds in, `dt` on from the last one asked for. */
  frame(t: number, dt: number) {
    const p = this.plan;
    const c = this.clip;
    const r = this.r;
    const gl = r.gl;
    const fx = this.fx;
    const s = this.s;
    if (t < this.t) this.rewind();
    this.t = t;
    const now = stepAt(p, t);
    const b = p.beats[now.b];
    const after = now.pos >= c.at;
    const last = c.f.length - 1;
    s.phase = after ? PH.GOAL : PH.PLAY;
    s.pt = 2;
    s.poss = 0;
    s.lastScorer = c.p;
    s.score = [after || c.when === 'SHOOTOUT' ? c.score[0] : c.score[0] - c.pts, c.score[1]];
    s.gold = c.gold && !after;
    s.gritT[0] = c.grit ? 4 : 0;
    const q = tween(c.f, now.pos);
    // off the end of what was caught he stays put and carries on celebrating
    if (now.pos >= last - 0.01) for (const m of q.P) (m.vx = 0), (m.vy = 0);
    const cut = now.b !== this.beat;
    if (cut) {
      if (!b.on) {
        this.cine.cut();
        fx.clear();
      }
      if (now.b === p.beats.length - 1) this.lit = false;
      this.beat = now.b;
    }
    // what happens on the way
    const kit = r.kits[0];
    const d = c.f[c.at].ball.x < 0 ? -1 : 1;
    const cols = [kit.c1, kit.c2];
    const blast = gl ? blastById(c.set.blast).id : 'std';
    for (; this.done < this.cues.length && this.cues[this.done].t <= t; this.done++) this.onCue?.(this.cues[this.done]);
    p.goals.forEach((g, i) => {
      if (g.t > t || g.t <= t - Math.max(dt, 1e-4)) return;
      fx.net[d > 0 ? 1 : 0] = 1;
      fx.flash = i ? 0.35 : 0.6;
      fx.flashColor = i ? '#ffffff' : kit.c1;
      fx.kick(i ? 0.5 : 1);
      fx.hype = 1;
      fx.roar(d > 0 ? 0 : 1, 1);
      if (blast !== 'std') blastAt(fx, blast, d * GOAL_X, 0, -d, cols);
      else fx.confetti(d * (GOAL_X - 3), 0, [kit.c1, kit.c2, '#ffffff', '#ffe14a']);
    });
    const spd = Math.max(0.05, now.k);
    this.vt += dt * spd;
    fx.hype = Math.max(fx.hype, after ? 0.75 : 0.35);
    fx.update(dt * spd);
    // ---- the camera
    const hero = b.cam === 'hero';
    // (nobody glows in his portrait)
    if (hero) s.gritT[0] = 0;
    const man = q.P[c.p];
    const tall = this.shape === 'tall';
    const dtc = cut && !b.on ? 0 : dt;
    if (gl) {
      gl.star = hero ? c.p : -1;
      gl.lens = hero ? (tall ? 37 : 31) * DEG : 0;
      gl.shot = !hero ? null : tall ? { at: 3.9, eye: 4.4, far: 24 } : { at: 4.4, eye: 4.6, far: 22 };
      gl.jump = b.on ? 0 : 0.8;
    }
    if (hero) {
      const f = c.f[last].P[c.p];
      if (gl) gl.cine = null;
      r.follow(f.x, f.y, dtc, cut && !b.on, 3, f);
    } else if (b.cam === 'mask' && c.mask?.f) {
      const g = q.P[11];
      const m = looseAt(c.mask.f, g.mk ?? 0).p;
      if (gl) gl.cine = this.cine.go('mask', { x: m[0], y: m[1], z: m[2] }, { x: g.x, y: g.y, face: c.mask.f.face }, d, b.sd ?? 1, tall, this.vt, dtc);
      r.follow(g.x, g.y, dtc, true, 2, g);
    } else {
      const from = c.f[c.rel].P[c.p];
      // up to the shot it's about whoever has it; over his shoulder it stays where he shot from
      const own = q.ball.owner;
      const on = now.pos >= c.rel ? (b.cam === 'chase' || b.cam === 'ball' ? from : man) : own >= 0 && q.P[own] ? q.P[own] : q.ball;
      const mv = on as { vx?: number; vy?: number };
      const v = this.cine.go(b.cam as Exclude<typeof b.cam, 'hero'>, q.ball, on === from ? on : { x: on.x, y: on.y, vx: (mv.vx || 0) * spd, vy: (mv.vy || 0) * spd, low: on === man && landing(man) }, d, b.sd ?? (from.y > 0 ? 1 : -1), tall, this.vt, dtc, b.st);
      if (gl) gl.cine = v;
      r.follow(q.ball.x, q.ball.y, dtc, true, 2, on);
    }
    if (hero && !this.lit && t > p.plate + 0.25 && gl) {
      // and behind him, once we're down there with him
      this.lit = true;
      const [ux, uy] = gl.viewDir(man, 1.2);
      const f = c.f[last].P[c.p];
      if (blast !== 'std') blastShow(fx, blast, f.x, f.y, ux, uy, cols);
      else fx.confetti(f.x + ux * 12, f.y + uy * 12, [kit.c1, kit.c2, '#ffffff', '#ffe14a'], 60);
    }
    const v: RView = { s, P: q.P, ball: q.ball, me: -1, t: this.vt, replay: true, demo: true, hint: '', dt: dtc * spd, passTo: -1, mode: hero ? 3 : 2, on: b.cam === 'mask' ? 11 : undefined, k: 1, calm: 1, tail: tailOf(c.f, now.pos) };
    if (gl?.gl.motes) {
      fx.flat = false;
      gl.trail = r.trail;
      gl.trail2 = r.trail2;
      gl.push = 0;
      gl.draw(v, v.dt, { ctrl: -1, passTo: -1, mode: v.mode || 0 });
    } else r.draw({ ...v, replay: !gl ? false : true });
    this.print();
  }

  /** The picture, whatever's been done to it, and the writing. */
  private print() {
    const o = this.out;
    const g = o.getContext('2d')!;
    const W = o.width;
    const H = o.height;
    const gl = this.r.gl;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    const pic: HTMLCanvasElement = gl ? gl.gl.canvas : this.flat;
    if (this.look === 'tape') this.chroma(g, pic, W, H);
    else g.drawImage(pic, 0, 0, W, H);
    if (gl && !gl.gl.motes) g.drawImage(this.flat, 0, 0, W, H);
    if (this.look === 'crew') {
      const [k] = this.r.kits;
      const s = g.createLinearGradient(0, 0, W, H);
      s.addColorStop(0, k.c1);
      s.addColorStop(1, k.c2);
      g.globalCompositeOperation = 'soft-light';
      g.globalAlpha = 0.85;
      g.fillStyle = s;
      g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'color';
      g.globalAlpha = 0.28;
      g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
    }
    const tall = this.shape === 'tall';
    const k = (tall ? W : H) / 1080;
    g.setTransform(k, 0, 0, k, 0, 0);
    overlay({ g, W: W / k, H: H / k, tall, t: this.t, p: this.plan, c: this.clip, kits: this.r.kits, look: this.look, site: this.site });
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  /** The colours never quite lined up on those things: red a touch one way, the rest a touch the other. */
  private chroma(g: CanvasRenderingContext2D, pic: HTMLCanvasElement, W: number, H: number) {
    const c = this.tint;
    if (c.width !== W || c.height !== H) {
      c.width = W;
      c.height = H;
    }
    const q = c.getContext('2d')!;
    const off = W * 0.0032;
    const wob = Math.sin(this.t * 40) > 0.93 ? W * 0.006 : 0;
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);
    [['#ff0000', -off], ['#00ffff', off]].forEach(([col, x]) => {
      q.globalCompositeOperation = 'source-over';
      q.drawImage(pic, 0, 0, W, H);
      q.globalCompositeOperation = 'multiply';
      q.fillStyle = col as string;
      q.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'lighter';
      g.drawImage(c, (x as number) + wob, 0);
    });
    g.globalCompositeOperation = 'source-over';
  }
}
