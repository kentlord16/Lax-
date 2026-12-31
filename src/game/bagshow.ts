// The gear bag on the floor: dropped in from above, thumped until it gives up what it's got. Only how it moves and what
// it throws up; scene3d.ts draws it, ui/bag.ts runs the show.
import type { Fx } from './fx';
import { SkinMesh, loadModels } from './models';

/** Each kind of bag: canvas, trim, and the light that comes off it. */
export const BAG_LOOK = [
  { body: '#59606b', trim: '#c9ced6', web: '#1b1d21', glow: '#dfe6f0' },
  { body: '#1557d6', trim: '#8fc6ff', web: '#12141a', glow: '#3da5ff' },
  { body: '#7420cf', trim: '#ff5fd0', web: '#160f22', glow: '#b45cff' },
  { body: '#f0a800', trim: '#fff0a8', web: '#2a1c06', glow: '#ffc832' },
];

let file: ReturnType<typeof loadModels> | null = null;
/** The models come down the first time there's one to open: the bag zipped and open, or THE DROP's crate and its lid. */
export const bagModel = () => pair('prop_bag', 'prop_bago');
const pair = (a: string, b: string) => (file ||= loadModels('models/bag.bin')).then((m) => (m?.m[a] && m.m[b] ? { shut: m.m[a], open: m.m[b] } : null));

export class BagShow {
  x = 7.5;
  y = 0;
  tier = 0;
  /** Off the floor, squashed (+) or stretched (-), rocked over, turned. */
  z = 26;
  sq = 0;
  roll = 0;
  yaw = 0;
  /** 0 zipped .. 1 wide open. */
  open = 0;
  /** White hot, just after it changes. */
  heat = 0;
  /** Rays behind it. */
  rays = 0;
  gone = 0;
  t = 0;
  protected vz = -12;
  private vs = 0;
  private vr = 0;
  private vy = 0;
  private opening = false;
  protected down = false;
  private leaving = false;
  shut: SkinMesh | null = null;
  wide: SkinMesh | null = null;

  constructor(
    protected fx: Fx,
    tier: number,
    model = bagModel(),
  ) {
    this.tier = tier;
    model.then((m) => {
      if (m) [this.shut, this.wide] = [m.shut, m.open];
    });
  }

  get landed() {
    return this.down;
  }

  tick(dt: number) {
    this.t += dt;
    const { fx } = this;
    // (it waits up there until the model's in)
    if (!this.shut && this.t < 4) return;
    this.vz -= 62 * dt;
    this.z += this.vz * dt;
    if (this.z < 0) {
      const v = -this.vz;
      this.z = 0;
      this.vz = v > 9 ? v * 0.24 : 0;
      if (v > 5) {
        this.vs += v * 0.34;
        fx.thud(this.x, this.y, Math.min(16, 4 + v * 0.35), '#a8a196');
        if (v > 20) {
          fx.kick(0.6);
          fx.wave(this.x, this.y, 10, BAG_LOOK[this.tier].glow, 0.9, 0.35);
        }
        fx.sound?.('thud', Math.min(1, v / 24), 0.9);
      }
      this.down = true;
    }
    // springs: how squashed it is, how far it's rocked over, how far it's been turned
    this.vs += (-this.sq * 260 - this.vs * 12) * dt;
    this.sq = Math.max(-0.3, Math.min(0.42, this.sq + this.vs * dt));
    this.vr += (-this.roll * 210 - this.vr * 9) * dt;
    this.roll += this.vr * dt;
    this.vy += (-this.yaw * 120 - this.vy * 8) * dt;
    this.yaw += this.vy * dt;
    this.heat = Math.max(0, this.heat - dt * 1.7);
    if (this.opening) this.open += (1 - this.open) * Math.min(1, dt * 11);
    if (this.leaving) this.gone = Math.min(1, this.gone + dt * 2.6);
    // there's something in there that wants out
    if (this.down && !this.opening && Math.random() < dt * 0.9) this.vs += 1.6;
    if (this.tier && this.down && !this.leaving && Math.random() < dt * (6 + this.tier * 7)) {
      const a = Math.random() * 6.283;
      fx.add({ x: this.x + Math.cos(a) * 1.5, y: this.y + Math.sin(a) * 2.6, z: 0.3 + Math.random(), vx: 0, vy: 0, vz: 1.5 + Math.random() * 3, life: 0.9 + Math.random() * 0.9, size: 0.2 + Math.random() * 0.2, color: BAG_LOOK[this.tier].glow, kind: 4, grav: 0 });
    }
  }

  /** Thump it. `to` is what it turns into, if this is the one that does it. */
  tap(to: number | null) {
    const { fx } = this;
    const k = Math.random() < 0.5 ? -1 : 1;
    this.vz = to === null ? 9 : 15;
    this.vs = -5;
    this.vr += k * (to === null ? 4.2 : 7);
    this.vy += -k * (to === null ? 3 : 6.5);
    if (to === null) {
      fx.sparks(this.x, this.y, 1, 9, BAG_LOOK[this.tier].glow, 14);
      fx.kick(0.22);
      return;
    }
    this.tier = to;
    this.heat = 1;
    this.rays = 1;
    const L = BAG_LOOK[to];
    fx.sparks(this.x, this.y, 1.4, 30 + to * 16, L.glow, 26 + to * 6);
    fx.wave(this.x, this.y, 13 + to * 5, L.glow, 1.6, 0.5);
    fx.orb(this.x, this.y, 1.4, 5 + to * 1.5, L.glow, 0.35);
    fx.flash = 0.45 + to * 0.12;
    fx.flashColor = L.glow;
    fx.kick(0.4 + to * 0.22);
    if (to === 3) for (let i = 0; i < 3; i++) fx.later(0.12 * i, () => fx.wave(this.x, this.y, 30, i % 2 ? '#ffffff' : L.glow, 1.6, 0.6));
  }

  /** The zip goes, and out it all comes. */
  burst(cash: boolean) {
    const { fx } = this;
    const L = BAG_LOOK[this.tier];
    this.opening = true;
    this.vz = 7;
    this.vs = -4;
    this.rays = Math.max(this.rays, 0.7);
    fx.sparks(this.x, this.y, 1.6, 26 + this.tier * 14, L.glow, 24);
    fx.orb(this.x, this.y, 1.6, 6, L.glow, 0.4);
    fx.wave(this.x, this.y, 12 + this.tier * 4, L.glow, 1.5, 0.45);
    fx.flash = Math.max(fx.flash, 0.4 + this.tier * 0.13);
    fx.flashColor = L.glow;
    fx.kick(0.45);
    for (let i = 0; i < 34; i++) {
      const a = Math.random() * 6.283;
      const v = 1 + Math.random() * 7;
      fx.add({ x: this.x, y: this.y + (Math.random() - 0.5) * 2, z: 1.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 13 + Math.random() * 13, life: 1.4 + Math.random() * 1.1, size: cash ? 0.62 : 0.26, color: cash ? ['#5f8f52', '#7fae6b', '#a9cf95'][i % 3] : [L.glow, L.trim, '#ffffff'][i % 3], kind: 3, grav: cash ? 13 : 20 });
    }
  }

  /** Done with it. */
  leave() {
    this.leaving = true;
  }
}

/** How high the box is, before the lid (in its own feet: it's drawn at BOX_K). */
export const BOX_TOP = 1.45;
export const BOX_K = 1.28;

/** THE DROP's crate: the same drop and thump, only what's in it gets out round the lid first, and then the lid goes. White
 *  light is money, blue there's some of the pass in with it, gold is the jackpot. */
export class DropShow extends BagShow {
  /** Where the lid's got to from its place on top (toward you, up, along), how far over backwards, and how crooked. */
  lid = { x: 0, y: 0, z: 0, a: 0, b: 0 };
  /** How much light's getting out round it. */
  crack = 0;
  private v = { x: 0, y: 0, z: 0, a: 0, b: 0 };
  private off = false;

  constructor(fx: Fx) {
    super(fx, 0, pair('prop_drop', 'prop_droplid'));
  }

  tick(dt: number) {
    const was = this.landed;
    super.tick(dt);
    if (!this.shut) return;
    const { lid: l, v } = this;
    // (it's nailed on badly: it jumps when the crate lands)
    if (!was && this.landed) v.y = 5;
    v.y -= 58 * dt;
    for (const k of ['x', 'y', 'z', 'a', 'b'] as const) l[k] += v[k] * dt;
    const floor = this.off ? 0.02 - BOX_TOP : 0;
    if (l.y < floor) {
      l.y = floor;
      if (this.off && v.y < -8) {
        this.fx.thud(this.x + l.x, this.y + l.z, 7, '#a8a196');
        this.fx.sound?.('thud', 0.6, 1.5);
      }
      v.y = v.y < -5 ? -v.y * 0.32 : 0;
      v.x *= 0.45;
      v.z *= 0.45;
      if (this.off) {
        // down flat, one way up or the other
        v.a *= 0.3;
        v.b *= 0.3;
      }
    }
    if (l.y <= floor + 0.01) {
      const flat = Math.round(l.a / Math.PI) * Math.PI;
      l.a += (flat - l.a) * Math.min(1, dt * 14);
      if (this.off) l.b *= 1 - Math.min(1, dt * 14);
      v.a = v.b = 0;
      if (this.off) v.x = v.z = 0;
    }
  }

  tap(to: number | null) {
    super.tap(to || null);
    this.crack = 0.75;
    this.v.y = 9;
    this.v.b = this.lid.b > 0 ? -1.1 : 1.1;
  }

  burst() {
    super.burst(true);
    this.off = true;
    this.crack = 1;
    this.v = { x: -5.5, y: 21, z: 7.5, a: 8.4, b: 1.6 };
    this.fx.sound?.('thud', 0.9, 1.3);
  }
}
