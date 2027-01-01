// Touch (floating stick + contextual buttons), keyboard and gamepad.
import { thump } from './haptics';
import { Input, SNAP, noInput } from '../sim/types';
import { edges } from '../fit';
import { FONT } from './render';

interface Btn {
  x: number;
  y: number;
  r: number;
  down: boolean;
  /** performance.now() of the last press, for the ripple. */
  at?: number;
  id: 'a' | 'b' | 'c' | 'g' | 'pause';
}

export interface Labels {
  a: string;
  b: string;
  c: string;
}

/** Where the thumbs go: how big, how solid, and anything that's been moved (further in from its edge, further up, in the
 *  same units the layout's in, so it's right on any phone and swaps over with the hands). */
export type Thumb = 's' | 'a' | 'b' | 'c' | 'g';
export interface Pad {
  k: number;
  o: number;
  at?: Partial<Record<Thumb, [number, number]>>;
}
export const stockPad = (): Pad => ({ k: 1, o: 1 });
/** How far in, how far up, and how big, before anybody's touched it. */
const HOME: Record<Thumb, [number, number, number]> = { s: [96, 92, 50], b: [62, 66, 42], a: [152, 48, 34], c: [84, 158, 34], g: [168, 132, 28] };

export class Controls {
  touchUsed = false;
  pad: Pad = stockPad();
  lefty = false;
  autoSprint = true;
  /** A short buzz under the thumb on each button press (phones that support it). */
  haptic = true;
  private sprOn = false;
  /** While true the shoot button is an aim pad: sliding the thumb on it aims instead of rolling to another button. */
  aimMode = false;
  /** School: the control being taught, lit up with a pointer on it. */
  teach: 'stick' | 'a' | 'b' | 'c' | 'g' | null = null;
  /** Buttons whose move would land right now: they glow. */
  hot = { b: false, c: false };
  /** Seconds till a pass lands on your man where he could hit it first time (-1 none): a ring closes on SHOOT. */
  snap = -1;
  /** And it's one of theirs about to let go: his ring's the colour of the one on the floor. */
  foe = false;
  /** Where on the glass everybody who counts is standing ([x, y, half his height]): a button on top of one of them goes
   *  thin enough to see him through. */
  men: number[][] = [];
  private thin: Partial<Record<Btn['id'], number>> = {};
  private drag = { on: false, ox: 0, oy: 0, x: 0, y: 0 };
  /** BARRAGE: no buttons, the whole glass is one stick. `near`: is there something just here to go straight to? */
  whole: { near(x: number, y: number): boolean } | null = null;
  private wipe = { id: -2, ox: 0, oy: 0, x: 0, y: 0, on: false, at: false, up: -1e9 };
  private mouse = { x: 0, y: 0, on: false };
  /** Whether anybody's done anything with it yet. */
  moved = false;
  onPause: () => void = () => {};
  onTap: () => void = () => {};
  private keys = new Set<string>();
  private stick = { id: -1, ox: 0, oy: 0, x: 0, y: 0, on: false, at: 0, far: 0 };
  private btns: Btn[] = [];
  private ptr = new Map<number, Btn['id'] | 'stick'>();
  private W = 0;
  private H = 0;
  private ui = 1;
  private el: HTMLElement;
  private off: (() => void)[] = [];
  private padPause = false;

  constructor(el: HTMLElement) {
    this.el = el;
    this.touchUsed = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const on = (t: EventTarget, k: string, f: (e: any) => void, o?: AddEventListenerOptions) => {
      t.addEventListener(k, f, o);
      this.off.push(() => t.removeEventListener(k, f, o));
    };
    on(el, 'pointerdown', (e: PointerEvent) => this.pd(e));
    on(el, 'pointermove', (e: PointerEvent) => this.pm(e));
    on(el, 'pointerup', (e: PointerEvent) => this.pu(e));
    on(el, 'pointercancel', (e: PointerEvent) => this.pu(e));
    on(el, 'contextmenu', (e: Event) => e.preventDefault());
    // (an iPhone's browser takes a thumb that runs in from the edge for the way back, whatever the style sheet says, unless it's told here)
    on(el, 'touchstart', (e: TouchEvent) => {
      const x = e.changedTouches[0].clientX;
      if (e.cancelable && (x < 32 || x > window.innerWidth - 32)) e.preventDefault();
    }, { passive: false });
    on(window, 'keydown', (e: KeyboardEvent) => {
      if (e.repeat) return;
      const k = e.key.toLowerCase();
      this.keys.add(k);
      this.mouse.on = false;
      if (k === 'escape' || k === 'p') this.onPause();
      else this.onTap();
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    });
    on(window, 'keyup', (e: KeyboardEvent) => this.keys.delete(e.key.toLowerCase()));
    on(window, 'blur', () => this.keys.clear());
  }

  destroy() {
    for (const f of this.off) f();
    this.off = [];
  }

  layout(W: number, H: number, ui: number) {
    this.W = W;
    this.H = H;
    this.ui = ui;
    const { l: sl, r: sr } = edges();
    this.inset = (this.lefty ? sl : sr) + 6 * ui;
    const keep = (id: Btn['id']) => this.btns.find((b) => b.id === id)?.down ?? false;
    this.btns = [
      ...(['b', 'a', 'c', 'g'] as const).map((id) => ({ id, ...this.spot(id), down: keep(id) })),
      { id: 'pause', x: this.lefty ? 26 * ui + sl : W - 26 * ui - sr, y: 24 * ui, r: 18 * ui, down: false },
    ];
  }

  /** The corner of the glass the buttons have got: how far across it starts, and how far down. Null with nothing there. */
  corner(): [number, number] | null {
    if (!this.touchUsed || !this.W) return null;
    let x = this.lefty ? 0 : this.W;
    let y = this.H;
    for (const b of this.btns) {
      if (b.id === 'pause' || b.id === 'g') continue;
      x = this.lefty ? Math.max(x, b.x + b.r) : Math.min(x, b.x - b.r);
      y = Math.min(y, b.y - b.r);
    }
    // (somebody's own idea of where they go may be anywhere at all)
    return [this.lefty ? Math.min(this.W * 0.34, x) : Math.max(this.W * 0.66, x), Math.max(this.H * 0.4, y)];
  }

  private inset = 0;
  /** Is this one's edge the right hand one? */
  private far(id: Thumb) {
    return (id === 's') === this.lefty;
  }
  /** Where one of them is, and how big. */
  spot(id: Thumb): { x: number; y: number; r: number } {
    const { k, at } = this.pad;
    const u = this.ui;
    const [d, up, r0] = HOME[id];
    const [dx, dy] = at?.[id] || [0, 0];
    const r = r0 * k * u;
    const x = (d * k + dx) * u + (id === 's' ? 0 : this.inset);
    const y = this.H - (up * k + dy) * u;
    return { x: Math.max(r, Math.min(this.W - r, this.far(id) ? this.W - x : x)), y: Math.max(r, Math.min(this.H - r, y)), r };
  }
  /** Put it there. */
  put(id: Thumb, x: number, y: number) {
    const { k } = this.pad;
    const u = this.ui;
    const [d, up, r0] = HOME[id];
    const r = r0 * k * u;
    x = Math.max(r, Math.min(this.W - r, x));
    y = Math.max(r, Math.min(this.H - r, y));
    const from = (this.far(id) ? this.W - x : x) - (id === 's' ? 0 : this.inset);
    this.pad = { ...this.pad, at: { ...this.pad.at, [id]: [Math.round(from / u - d * k), Math.round((this.H - y) / u - up * k)] } };
    this.layout(this.W, this.H, u);
  }
  /** Whichever's under this. */
  under(x: number, y: number): Thumb | null {
    let best: Thumb | null = null;
    let bd = 0;
    for (const id of ['b', 'a', 'c', 'g', 's'] as Thumb[]) {
      const q = this.spot(id);
      const d = Math.hypot(x - q.x, y - q.y) - q.r * 1.2;
      if (d < bd) {
        bd = d;
        best = id;
      }
    }
    return best;
  }
  /** How far the stick goes. */
  private get R() {
    return 50 * this.ui * this.pad.k;
  }

  private hit(x: number, y: number): Btn | null {
    let best: Btn | null = null;
    let bd = 1e9;
    for (const b of this.btns) {
      const d = Math.hypot(x - b.x, y - b.y) - b.r * 1.3;
      if (d < 0 && d < bd) {
        bd = d;
        best = b;
      }
    }
    return best;
  }

  private pos(e: PointerEvent): [number, number] {
    const r = this.el.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  /** How far a thumb goes to put the stick as far as it'll go. */
  get reach() {
    return 84 * this.ui * this.pad.k;
  }

  /** BARRAGE: where the hand is. Either a place on the glass, or how far it's pushed from where it started (each -1..1, up is up).
   *  Null when there's nobody touching anything. */
  hand(): { x: number; y: number; at?: [number, number] } | null {
    const K = this.keys;
    const kx = (K.has('d') || K.has('arrowright') ? 1 : 0) - (K.has('a') || K.has('arrowleft') ? 1 : 0);
    const ky = (K.has('w') || K.has('arrowup') ? 1 : 0) - (K.has('s') || K.has('arrowdown') ? 1 : 0);
    if (kx || ky) return (this.moved = true), { x: kx * 0.76, y: ky * 0.8 };
    for (const p of navigator.getGamepads ? navigator.getGamepads() : []) {
      if (!p) continue;
      const b = !!p.buttons[9]?.pressed;
      if (b && !this.padPause) this.onPause();
      this.padPause = b;
      const [x, y] = [p.axes[0] || 0, p.axes[1] || 0];
      const d = Math.hypot(x, y);
      // (a stick's hole is round and the net's got corners)
      if (d > 0.14) {
        const k = 1.06 / Math.max(Math.abs(x), Math.abs(y)) * Math.min(1, d);
        this.moved = true;
        return { x: Math.max(-1, Math.min(1, x * k)) * 0.8, y: Math.max(-1, Math.min(1, -y * k)) * 0.84 };
      }
      break;
    }
    const w = this.wipe;
    const now = performance.now();
    if (w.at && (w.on || now - w.up < 260)) return { x: 0, y: 0, at: [w.x, w.y] };
    if (w.on) {
      const R = this.reach;
      const c = (v: number) => Math.max(-1, Math.min(1, v / R));
      return { x: c(w.x - w.ox), y: c(w.oy - w.y) };
    }
    return this.mouse.on ? { x: 0, y: 0, at: [this.mouse.x, this.mouse.y] } : null;
  }

  private pd(e: PointerEvent) {
    if (e.pointerType !== 'mouse') this.touchUsed = true;
    const [x, y] = this.pos(e);
    this.onTap();
    if (this.whole) {
      const b = this.btns.find((q) => q.id === 'pause');
      if (b && Math.hypot(x - b.x, y - b.y) < b.r * 1.5) return this.onPause();
      if (e.pointerType !== 'mouse') {
        this.wipe = { id: e.pointerId, ox: x, oy: y, x, y, on: true, at: this.whole.near(x, y), up: -1e9 };
        this.mouse.on = false;
        this.moved = true;
      }
      try {
        this.el.setPointerCapture(e.pointerId);
      } catch {
        /* fine */
      }
      e.preventDefault();
      return;
    }
    const b = this.hit(x, y);
    if (b) {
      if (b.id === 'pause') {
        this.onPause();
        return;
      }
      b.down = true;
      b.at = performance.now();
      this.tick();
      this.ptr.set(e.pointerId, b.id);
      if (b.id === 'b') this.drag = { on: true, ox: x, oy: y, x, y };
    } else {
      const stickSide = this.lefty ? x > this.W * 0.5 : x < this.W * 0.5;
      if (stickSide && e.pointerType !== 'mouse') {
        this.stick = { id: e.pointerId, ox: x, oy: y, x, y, on: true, at: performance.now(), far: 0 };
        this.ptr.set(e.pointerId, 'stick');
      } else this.tapAt = { x, y, at: performance.now() };
    }
    try {
      this.el.setPointerCapture(e.pointerId);
    } catch {
      /* fine */
    }
    e.preventDefault();
  }

  /** A nudge under the thumb. */
  tick() {
    if (this.haptic) thump(8);
  }

  private pm(e: PointerEvent) {
    if (this.whole) {
      const [x, y] = this.pos(e);
      const w = this.wipe;
      if (e.pointerType === 'mouse') {
        this.mouse = { x, y, on: true };
        this.moved = true;
      } else if (w.on && w.id === e.pointerId) {
        w.x = x;
        w.y = y;
        // the middle of it trails along behind, so coming back the other way counts from the off
        const R = this.reach * 1.08;
        w.ox = Math.max(x - R, Math.min(x + R, w.ox));
        w.oy = Math.max(y - R, Math.min(y + R, w.oy));
      }
      return;
    }
    const k = this.ptr.get(e.pointerId);
    if (!k) return;
    const [x, y] = this.pos(e);
    if (k === 'stick') {
      this.stick.x = x;
      this.stick.y = y;
      this.stick.far = Math.max(this.stick.far, Math.hypot(x - this.stick.ox, y - this.stick.oy));
      // let the base trail the thumb so it never runs out of travel
      const R = this.R;
      const dx = x - this.stick.ox;
      const dy = y - this.stick.oy;
      const d = Math.hypot(dx, dy);
      if (d > R * 1.25) {
        this.stick.ox = x - (dx / d) * R * 1.25;
        this.stick.oy = y - (dy / d) * R * 1.25;
      }
    } else if (k === 'b' && this.aimMode && this.drag.on) {
      this.drag.x = x;
      this.drag.y = y;
    } else {
      // roll the thumb between buttons
      const b = this.hit(x, y);
      if (b && b.id !== k && b.id !== 'pause') {
        const old = this.btns.find((q) => q.id === k);
        if (old) old.down = false;
        b.down = true;
        b.at = performance.now();
        this.tick();
        this.ptr.set(e.pointerId, b.id);
      }
    }
  }

  private pu(e: PointerEvent) {
    if (this.wipe.id === e.pointerId && this.wipe.on) {
      this.wipe.on = false;
      this.wipe.up = performance.now();
      return;
    }
    const k = this.ptr.get(e.pointerId);
    this.ptr.delete(e.pointerId);
    if (k === 'stick') {
      this.stick.on = false;
      // a quick, still touch on the stick side is a tap, not a push
      if (performance.now() - this.stick.at < 230 && this.stick.far < 12 * this.ui) this.tapAt = { x: this.stick.ox, y: this.stick.oy, at: performance.now() };
    } else if (k) {
      const b = this.btns.find((q) => q.id === k);
      if (b) b.down = false;
      if (k === 'b') this.drag.on = false;
    }
  }

  /** Thumb slide on the shoot button: x right, y up, each -1..1. Null when it has not moved (auto aim). */
  aim(): { x: number; y: number } | null {
    if (!this.drag.on || !this.aimMode) return null;
    const R = 58 * this.ui;
    const x = Math.max(-1, Math.min(1, (this.drag.x - this.drag.ox) / R));
    const y = Math.max(-1, Math.min(1, (this.drag.oy - this.drag.y) / R));
    return Math.hypot(x, y) < 0.05 ? { x: 0, y: 0 } : { x, y };
  }

  /** A tap on the floor away from the buttons (tap a teammate to pass to him). */
  private tapAt: { x: number; y: number; at: number } | null = null;

  /** The last floor tap if it's fresh, once. */
  takeTap(): { x: number; y: number } | null {
    const t = this.tapAt;
    this.tapAt = null;
    return t && performance.now() - t.at < 250 ? t : null;
  }

  private btn(id: Btn['id']) {
    const b = this.btns.find((x) => x.id === id);
    if (!b) return false;
    // a flick of a tap can start and end between two frames: the one-shot buttons hold it a moment
    // so it still lands (SHOOT is left alone, its hold time is the wind-up)
    return b.down || (id !== 'b' && !!b.at && performance.now() - b.at < 70);
  }

  read(): Input {
    const i = noInput();
    const K = this.keys;
    let mx = 0;
    let my = 0;
    if (K.has('a') || K.has('arrowleft')) mx -= 1;
    if (K.has('d') || K.has('arrowright')) mx += 1;
    if (K.has('w') || K.has('arrowup')) my -= 1;
    if (K.has('s') || K.has('arrowdown')) my += 1;
    if (mx || my) {
      const l = Math.hypot(mx, my);
      mx /= l;
      my /= l;
    }
    i.spr = K.has('shift');
    i.a = K.has('j') || K.has('z');
    i.b = K.has('k') || K.has('x') || K.has(' ');
    i.c = K.has('l') || K.has('c');
    i.g = K.has('e') || K.has('g') || K.has('enter');
    if (this.stick.on) {
      const R = this.R;
      let dx = (this.stick.x - this.stick.ox) / R;
      let dy = (this.stick.y - this.stick.oy) / R;
      const d = Math.hypot(dx, dy);
      if (d > 1) {
        dx /= d;
        dy /= d;
      }
      if (d > 0.12) {
        // rescale past the dead zone and reach full jog before the rim, so small
        // thumb moves feel precise and big ones commit
        const m = Math.min(1, (Math.min(d, 1) - 0.12) / 0.6);
        const k = (m * (0.35 + 0.65 * m)) / Math.min(d, 1);
        mx = dx * k;
        my = dy * k;
        // hysteresis: a thumb resting on the rim shouldn't flicker in and out of a sprint
        if (this.autoSprint && d > (this.sprOn ? 0.78 : 0.9)) i.spr = true;
      }
    }
    i.a = i.a || this.btn('a');
    i.b = i.b || this.btn('b');
    i.c = i.c || this.btn('c');
    i.g = i.g || this.btn('g');
    // gamepad
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p) continue;
      const ax = p.axes[0] || 0;
      const ay = p.axes[1] || 0;
      if (Math.hypot(ax, ay) > 0.2) {
        mx = ax;
        my = ay;
      }
      const B = (n: number) => !!p.buttons[n]?.pressed;
      i.a = i.a || B(0);
      i.b = i.b || B(2) || B(1);
      i.c = i.c || B(3);
      i.g = i.g || B(4) || B(5);
      i.spr = i.spr || B(7) || B(6);
      if (B(9) && !this.padPause) this.onPause();
      this.padPause = B(9);
      break;
    }
    this.sprOn = i.spr;
    i.mx = mx;
    i.my = my;
    return i;
  }

  /** gritLv: the meter, 0..2 (two bars is a RAMPAGE). gritLeft: share of the burn left; gritSecs: the same in seconds. */
  /** The lesson's pointer: a thumb that shows the drag, or rings closing on the button. */
  private point(g: CanvasRenderingContext2D, t: number, sx: number, sy: number, R: number) {
    const ui = this.ui;
    g.save();
    if (this.teach === 'stick') {
      if (!this.stick.on) {
        // a ghost thumb lands, drags out and lifts
        const k = (t * 0.7) % 1;
        const e = k < 0.2 ? 0 : k < 0.75 ? (1 - Math.cos(((k - 0.2) / 0.55) * Math.PI)) / 2 : 1;
        const a = k < 0.15 ? k / 0.15 : k > 0.82 ? Math.max(0, (1 - k) / 0.18) : 1;
        const x = sx + e * R * 0.35;
        const y = sy - e * R * 1.15;
        g.globalAlpha *= a;
        g.strokeStyle = '#ffe14a';
        g.lineWidth = 5 * ui;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(sx, sy);
        g.lineTo(x, y);
        g.stroke();
        g.fillStyle = '#ffe14a';
        g.beginPath();
        g.arc(x, y, 19 * ui, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = '#111';
        g.lineWidth = 3 * ui;
        g.stroke();
      }
    } else {
      const b = this.btns.find((x) => x.id === this.teach);
      if (b && !b.down) {
        g.strokeStyle = '#ffe14a';
        for (let i = 0; i < 2; i++) {
          const k = (t * 1.1 + i * 0.5) % 1;
          g.globalAlpha = Math.min(1, k * 2.2);
          g.lineWidth = (2 + k * 3) * ui;
          g.beginPath();
          g.arc(b.x, b.y, b.r + (1 - k) * 34 * ui + 4 * ui, 0, Math.PI * 2);
          g.stroke();
        }
      }
    }
    g.restore();
  }

  private pauseBtn(g: CanvasRenderingContext2D) {
    const ui = this.ui;
    const pb = this.btns.find((b) => b.id === 'pause');
    if (pb) {
      g.fillStyle = 'rgba(12,13,16,0.6)';
      g.beginPath();
      g.arc(pb.x, pb.y, pb.r, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#fff';
      g.fillRect(pb.x - 6 * ui, pb.y - 7 * ui, 4 * ui, 14 * ui);
      g.fillRect(pb.x + 2 * ui, pb.y - 7 * ui, 4 * ui, 14 * ui);
    }
  }

  /** On a keyboard: the keys themselves, what each of them does right now, and which of them wants pressing. They light up, close
   *  in and wind up just as the buttons do. */
  private drawKeys(g: CanvasRenderingContext2D, lab: Labels, gritLv: number, gritOn: boolean, charge: number, t: number, color: string, gritLeft: number, rageOn: boolean, gritSecs: number) {
    const ui = this.ui;
    const full = g.globalAlpha;
    const C = 15 * ui;
    const box = (x: number, y: number, e: number) => {
      g.beginPath();
      if (g.roundRect) g.roundRect(x - C - e, y - C - e, 2 * (C + e), 2 * (C + e), 6 * ui + e * 0.7);
      else g.rect(x - C - e, y - C - e, 2 * (C + e), 2 * (C + e));
    };
    const ring = (x: number, y: number, e: number, c: string, w: number) => {
      g.strokeStyle = c;
      g.lineWidth = w * ui;
      box(x, y, e * ui);
      g.stroke();
    };
    const word = (s: string, x: number, y: number, px: number) => {
      g.font = `${Math.round(px * ui)}px ${FONT}`;
      g.lineWidth = 3 * ui;
      g.strokeStyle = 'rgba(0,0,0,0.6)';
      g.strokeText(s, x, y);
      g.fillStyle = '#fff';
      g.fillText(s, x, y);
    };
    const cap = (x: number, y: number, ch: string, down: boolean, fill: string) => {
      const d = down ? 3 * ui : 0;
      g.fillStyle = 'rgba(0,0,0,0.55)';
      box(x, y + 4 * ui, 0);
      g.fill();
      g.fillStyle = fill;
      box(x, y + d, 0);
      g.fill();
      g.strokeStyle = down ? '#fff' : 'rgba(255,255,255,0.62)';
      g.lineWidth = 2 * ui;
      g.stroke();
      word(ch, x, y + d + ui, 17);
      return y + d;
    };
    const bar = (x: number, y: number, k: number, c: string) => {
      g.fillStyle = 'rgba(0,0,0,0.6)';
      g.fillRect(x - C - 3 * ui, y, 2 * C + 6 * ui, 6 * ui);
      g.fillStyle = c;
      g.fillRect(x - C - 2 * ui, y + ui, (2 * C + 4 * ui) * Math.max(0, Math.min(1, k)), 4 * ui);
    };
    const dark = 'rgba(16,18,24,0.78)';
    const has = (...k: string[]) => k.some((q) => this.keys.has(q));
    const beat = 0.55 + 0.45 * Math.sin(t * 12);
    g.save();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    // J K L where they are on the keyboard, whatever they're for. (Clear of the line a tip goes on)
    const y = this.H - 74 * ui;
    const at = (n: number) => this.W - 48 * ui - this.inset - n * 64 * ui;
    for (const [n, id, ch, s, on] of [
      [2, 'a', 'J', lab.a, has('j', 'z')],
      [1, 'b', 'K', lab.b, has('k', 'x', ' ')],
      [0, 'c', 'L', lab.c, has('l', 'c')],
    ] as const) {
      if (!s) continue;
      const x = at(n);
      const main = id === 'b';
      const under = !this.teach && this.men.some(([mx, my, h]) => Math.abs(x - mx) < C + 12 * ui && Math.abs(y + 6 * ui - my) < h + C + 10 * ui);
      const thin = (this.thin[id] = (this.thin[id] || 0) + ((under ? 1 : 0) - (this.thin[id] || 0)) * 0.16);
      g.globalAlpha = full * (1 - thin * 0.55);
      const top = cap(x, y, ch, on, main ? color : dark);
      if ((main && this.hot.b) || (id === 'c' && this.hot.c)) ring(x, top, 4 + beat * 3, `rgba(255,225,74,${0.5 + beat * 0.4})`, 3.5);
      if (main && this.snap >= 0) ring(x, top, 3 + Math.min(1.2, this.snap) * 44, this.snap < SNAP ? '#2bff7a' : `rgba(${this.foe ? '255,106,58' : '60,240,255'},${Math.min(0.9, (1.2 - Math.min(1.2, this.snap)) * 2)})`, this.snap < SNAP ? 5 : 3.5);
      if (main && charge > 0) bar(x, top - C - 13 * ui, charge, charge >= 0.8 && charge <= 1 ? '#2bd65b' : charge > 1 ? '#ff4a3a' : '#ffe14a');
      if (this.teach === id && !on) for (let i = 0; i < 2; i++) ring(x, top, 3 + (1 - ((t * 1.1 + i * 0.5) % 1)) * 26, `rgba(255,225,74,${Math.min(1, ((t * 1.1 + i * 0.5) % 1) * 2.2)})`, 3);
      word(s, x, y + C + 15 * ui, main ? 13 : 11.5);
    }
    g.globalAlpha = full;
    if (gritLv >= 1 || gritOn) {
      const x = at(3);
      const rage = gritLv >= 2 || rageOn;
      const top = cap(x, y, 'E', has('e', 'g', 'enter'), rage ? '#e0102f' : '#ff7a1a');
      if (gritOn) bar(x, top - C - 13 * ui, gritLeft, rageOn ? '#ff2a45' : '#ff7a1a');
      else {
        ring(x, top, 4 + beat * 3, `rgba(255,225,74,${0.5 + beat * 0.4})`, 3.5);
        // (the second bar on its way: hold on and it's a RAMPAGE)
        if (gritLv > 1 && gritLv < 2) bar(x, top - C - 13 * ui, gritLv - 1, '#ff2a45');
        if (this.teach === 'g') ring(x, top, 3 + (1 - ((t * 1.1) % 1)) * 26, '#ffe14a', 3);
      }
      word(gritOn ? `${Math.ceil(Math.max(0, gritSecs))}` : rage ? 'RAMPAGE' : 'GRIT', x, y + C + 15 * ui, 12);
    }
    if (this.teach === 'stick') {
      for (const [dx, dy, ch, on] of [
        [0, -1, 'W', has('w', 'arrowup')],
        [-1, 0, 'A', has('a', 'arrowleft')],
        [0, 0, 'S', has('s', 'arrowdown')],
        [1, 0, 'D', has('d', 'arrowright')],
      ] as const) {
        const x = 78 * ui + dx * 37 * ui;
        const top = cap(x, this.H - 48 * ui + dy * 38 * ui, ch, on, dark);
        if (!on) ring(x, top, 3 + beat * 2, `rgba(255,225,74,${0.3 + beat * 0.5})`, 2.5);
      }
    } else if (this.teach || t < 24) {
      g.globalAlpha = full * (this.teach ? 1 : Math.min(1, (24 - t) / 2));
      g.textAlign = 'left';
      word('W A S D  MOVE  ·  SHIFT  SPRINT  ·  ESC  PAUSE', 14 * ui, this.H - 14 * ui, 11);
    }
    g.restore();
  }

  /** BARRAGE: the way out, and where the thumb is. */
  drawHand(g: CanvasRenderingContext2D) {
    this.pauseBtn(g);
    const w = this.wipe;
    if (!w.on || w.at) return;
    const ui = this.ui;
    const R = this.reach * 0.62;
    g.save();
    g.globalAlpha *= this.pad.o;
    g.lineWidth = 3 * ui;
    g.strokeStyle = 'rgba(255,255,255,0.3)';
    g.beginPath();
    g.arc(w.ox, w.oy, R, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.34)';
    g.beginPath();
    g.arc(w.x, w.y, R * 0.42, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  draw(g: CanvasRenderingContext2D, lab: Labels, gritLv: number, gritOn: boolean, charge: number, t: number, color: string, gritLeft = 0, rageOn = false, gritSecs = 0) {
    const gritReady = gritLv >= 1;
    const rage = gritLv >= 2 || rageOn;
    const ui = this.ui;
    const full = g.globalAlpha;
    this.pauseBtn(g);
    if (!this.touchUsed) return this.drawKeys(g, lab, gritLv, gritOn, charge, t, color, gritLeft, rageOn, gritSecs);
    // (as solid as they've asked for; whatever's being taught is there to be seen)
    const base = this.teach ? full : full * this.pad.o;
    g.globalAlpha = base;
    // stick
    const R = this.R;
    const home = this.spot('s');
    const sx = this.stick.on ? this.stick.ox : home.x;
    const sy = this.stick.on ? this.stick.oy : home.y;
    g.lineWidth = 3 * ui;
    g.strokeStyle = `rgba(255,255,255,${this.stick.on ? 0.5 : 0.22})`;
    g.fillStyle = 'rgba(12,13,16,0.28)';
    g.beginPath();
    g.arc(sx, sy, R, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    let kx = sx;
    let ky = sy;
    if (this.stick.on) {
      let dx = this.stick.x - this.stick.ox;
      let dy = this.stick.y - this.stick.oy;
      const d = Math.hypot(dx, dy);
      if (d > R) {
        dx = (dx / d) * R;
        dy = (dy / d) * R;
      }
      kx += dx;
      ky += dy;
      if (d > R * 0.12) {
        // a lit arc on the rim points where you're pushing
        const ang = Math.atan2(dy, dx);
        const k = Math.min(1, d / R);
        g.save();
        g.strokeStyle = `rgba(255,255,255,${0.35 + 0.5 * k})`;
        g.lineWidth = 4 * ui;
        g.lineCap = 'round';
        g.beginPath();
        g.arc(sx, sy, R, ang - 0.5, ang + 0.5);
        g.stroke();
        g.restore();
      }
      if (this.sprOn) {
        g.strokeStyle = 'rgba(255,225,74,0.8)';
        g.beginPath();
        g.arc(sx, sy, R + 5 * ui, 0, Math.PI * 2);
        g.stroke();
      }
    }
    g.fillStyle = `rgba(255,255,255,${this.stick.on ? 0.75 : 0.35})`;
    g.beginPath();
    g.arc(kx, ky, R * 0.44, 0, Math.PI * 2);
    g.fill();
    if (this.teach) this.point(g, t, sx, sy, R);
    // buttons
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const b of this.btns) {
      if (b.id === 'pause') continue;
      let label = b.id === 'a' ? lab.a : b.id === 'b' ? lab.b : b.id === 'c' ? lab.c : 'GRIT';
      const on = !this.teach && this.men.some(([x, y, h]) => Math.hypot(b.x - x, Math.max(0, Math.abs(b.y - y) - h)) < b.r + 6 * ui);
      const was = this.thin[b.id] || 0;
      const thin = (this.thin[b.id] = was + ((on ? 1 : 0) - was) * 0.16);
      const see = 1 - thin * 0.62;
      if (b.id === 'g') {
        if (!gritReady && !gritOn) continue;
        const pulse = 1 + Math.sin(t * (rage ? 16 : 10)) * (rage ? 0.11 : 0.08);
        g.fillStyle = gritOn ? (rageOn ? 'rgba(130,8,24,0.8)' : 'rgba(120,30,10,0.75)') : rage ? '#e0102f' : '#ff7a1a';
        g.strokeStyle = gritOn ? 'rgba(255,225,74,0.25)' : rage ? (Math.sin(t * 16) > 0 ? '#fff' : '#ffe14a') : '#ffe14a';
        g.lineWidth = 4 * ui;
        g.beginPath();
        g.arc(b.x, b.y, b.r * (gritOn ? 1 : pulse), 0, Math.PI * 2);
        g.globalAlpha = base * (1 - thin * 0.5);
        g.fill();
        g.globalAlpha = base;
        g.stroke();
        if (gritOn) {
          // time left, burning down round the rim
          g.strokeStyle = Math.sin(t * 14) > 0 ? '#ffe14a' : rageOn ? '#ff2a45' : '#ff7a1a';
          g.lineWidth = 5 * ui;
          g.beginPath();
          g.arc(b.x, b.y, b.r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(1, gritLeft)));
          g.stroke();
        } else if (gritLv > 1 && gritLv < 2) {
          // the second bar filling round the rim: hold on and it's a RAMPAGE
          g.strokeStyle = '#ff2a45';
          g.lineWidth = 5 * ui;
          g.beginPath();
          g.arc(b.x, b.y, b.r * pulse + 5 * ui, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (gritLv - 1));
          g.stroke();
        }
        label = gritOn ? `${Math.ceil(Math.max(0, gritSecs))}` : rage ? 'RAMPAGE' : 'GRIT';
      } else {
        // a button with nothing to do right now stays out of sight (taps still count)
        if (label === '') continue;
        // the main action wears the team colour; the rest stay quiet
        const main = b.id === 'b';
        const rr = b.r * (b.down ? 0.93 : 1);
        g.globalAlpha = base * see;
        g.fillStyle = 'rgba(0,0,0,0.28)';
        g.beginPath();
        g.arc(b.x, b.y + 3 * ui, rr, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = main ? color : 'rgba(16,18,24,0.62)';
        g.globalAlpha = base * see * (main ? (b.down ? 1 : 0.88) : 1);
        g.beginPath();
        g.arc(b.x, b.y, rr, 0, Math.PI * 2);
        g.fill();
        g.globalAlpha = base;
        if (b.down && !main) {
          g.fillStyle = 'rgba(255,255,255,0.22)';
          g.fill();
        }
        if ((b.id === 'b' && this.hot.b) || (b.id === 'c' && this.hot.c)) {
          // in range: a breathing halo says now
          const k = 0.55 + 0.45 * Math.sin(t * 12);
          g.save();
          g.strokeStyle = `rgba(255,225,74,${0.5 + k * 0.4})`;
          g.lineWidth = 4 * ui;
          g.beginPath();
          g.arc(b.x, b.y, rr + (5 + k * 3) * ui, 0, Math.PI * 2);
          g.stroke();
          g.restore();
          g.beginPath();
          g.arc(b.x, b.y, rr, 0, Math.PI * 2);
        }
        g.strokeStyle = b.down ? '#fff' : main ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.5)';
        g.lineWidth = (main ? 3.5 : 2.5) * ui;
        g.stroke();
        if (main && this.snap >= 0) {
          const now = this.snap < SNAP;
          g.save();
          g.strokeStyle = now ? '#2bff7a' : `rgba(${this.foe ? '255,106,58' : '60,240,255'},${Math.min(0.9, (1.2 - Math.min(1.2, this.snap)) * 2)})`;
          g.lineWidth = (now ? 6 : 4) * ui;
          g.beginPath();
          g.arc(b.x, b.y, rr + (3 + Math.min(1.2, this.snap) * 58) * ui, 0, Math.PI * 2);
          g.stroke();
          g.restore();
        }
        const age = b.at ? (performance.now() - b.at) / 260 : 1;
        if (age < 1) {
          // a ring pops off the button on each press: the thumb gets an answer even mid-scramble
          g.save();
          g.strokeStyle = `rgba(255,255,255,${0.6 * (1 - age)})`;
          g.lineWidth = 3 * ui * (1 - age) + 1;
          g.beginPath();
          g.arc(b.x, b.y, rr + age * 16 * ui, 0, Math.PI * 2);
          g.stroke();
          g.restore();
          g.beginPath();
          g.arc(b.x, b.y, rr, 0, Math.PI * 2);
        }
        if (b.id === 'b' && charge > 0) {
          g.strokeStyle = charge >= 0.8 && charge <= 1 ? '#2bd65b' : charge > 1 ? '#ff4a3a' : '#ffe14a';
          g.lineWidth = 6 * ui;
          g.beginPath();
          g.arc(b.x, b.y, b.r + 6 * ui, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, charge));
          g.stroke();
          // four corner dots show where to slide the thumb
          g.fillStyle = 'rgba(255,255,255,0.45)';
          for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
            g.beginPath();
            g.arc(b.x + dx * b.r * 0.62, b.y + dy * b.r * 0.55, 3.5 * ui, 0, Math.PI * 2);
            g.fill();
          }
          const a = this.aim();
          if (a) {
            g.fillStyle = 'rgba(255,255,255,0.9)';
            g.beginPath();
            g.arc(b.x + a.x * b.r * 0.7, b.y - a.y * b.r * 0.7, 9 * ui, 0, Math.PI * 2);
            g.fill();
          }
        }
      }
      g.font = `${Math.round((b.id === 'b' ? 17 : 14) * ui * Math.min(1.25, this.pad.k) * (label.length > 7 ? 0.82 : 1))}px ${FONT}`;
      g.lineWidth = 3 * ui;
      g.strokeStyle = 'rgba(0,0,0,0.55)';
      g.strokeText(label, b.x, b.y + 1);
      g.fillStyle = '#fff';
      g.fillText(label, b.x, b.y + 1);
    }
    g.globalAlpha = full;
  }
}
