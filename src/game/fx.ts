// Screen juice: particles, comic pop-ups, shake, flashes, banners.

export interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  size: number;
  color: string;
  kind: number; // 0 dot, 1 spark (streak), 2 smoke, 3 confetti, 4 ember, 5 flare smoke (soft, swelling), 6 fire, 7 paint, 8 a star off a rocket, 9 water
  grav: number;
  /** Confetti: cut into one of the months' shapes (bits.ts SHAPE). */
  sh?: number;
}

export interface Popup {
  x: number;
  y: number;
  z: number;
  text: string;
  color: string;
  life: number;
  max: number;
  size: number;
  rot: number;
  up?: number; // how far it's moved over to make room for something newer (on the glass)
  who?: number; // the man it was said of, if it was said right on top of one: it goes where he goes
}

export interface Banner {
  text: string;
  sub: string;
  color: string;
  color2: string;
  life: number;
  max: number;
  big: boolean;
  /** Along the bottom, out of the way of what's going on. */
  low?: boolean;
  /** How long it's been behind another one. */
  wait: number;
}

export interface Ghost {
  id: number;
  x: number;
  y: number;
  face: number;
  run: number;
  life: number;
}

/** How much of the camera kick, and of the bright flashes, somebody wants (settings). */
export const CALM = { shake: 1, flash: 1 };

export class Fx {
  parts: Particle[] = [];
  pops: Popup[] = [];
  banners: Banner[] = [];
  ghosts: Ghost[] = [];
  trail: { x: number; y: number; z: number; hot: boolean }[] = [];
  shake = 0;
  flash = 0;
  flashColor = '#fff';
  hype = 0; // crowd excitement 0..1
  /** On top of that, each crew's own people and everyone else: on their feet, or (the first two) with nothing to cheer. */
  cheer: [number, number, number] = [0, 0, 0];
  glum: [number, number] = [0, 0];
  /** Something for team `t`'s people to get up for. A big one sits the others down. */
  roar(t: number, v = 1) {
    if (t !== 0 && t !== 1) return;
    this.cheer[t] = Math.max(this.cheer[t], v);
    this.cheer[2] = Math.max(this.cheer[2], v * 0.6);
    if (v < 0.75) return;
    this.glum[t] = 0;
    this.glum[1 - t] = 1;
    this.cheer[1 - t] = 0;
  }
  /** The whole place making something of it (0..1): headlights flashing, lamps, lights on wires. */
  glee = 0;
  /** Cameras going off in the stands: how many (0 none .. 1 all of them). */
  snaps = 0;
  rattle = 0; // glass / fence shake
  net: [number, number] = [0, 0]; // net ripple per end (index 0 = -x goal)
  shootT: number[] = new Array(12).fill(0);
  /** And what's left of a pass (and which way it went), a catch, a pick-up and a pump fake. */
  passT: number[] = new Array(12).fill(0);
  passA: number[] = new Array(12).fill(0);
  catchT: number[] = new Array(12).fill(0);
  scoopT: number[] = new Array(12).fill(0);
  fakeT: number[] = new Array(12).fill(0);
  /** Lifting a man's stick (+ and counting down), or having his own lifted (- and counting up). */
  liftT: number[] = new Array(12).fill(0);
  /** The last shot was thrown behind the back (picks the wind-up). */
  btb: boolean[] = new Array(12).fill(false);
  hitT: number[] = new Array(12).fill(0);
  /** Just been hit: .5 his feet went from under him, 1 he left the floor, 2 head over heels (the renderer clears it). */
  fly: number[] = new Array(12).fill(0);
  /** And the man who did it: .5 a bump, 1 put him down, more if he sent him flying (the renderer clears this one too). */
  ram: number[] = new Array(12).fill(0);
  zoomKick = 0;
  /** Goal flares going off along the end boards: where, in which colours, and for how much longer. */
  flares: { pts: { x: number; y: number }[]; cols: string[]; t: number; max: number }[] = [];
  /** Rings of light or dust running out along the floor. */
  waves: { x: number; y: number; r: number; t: number; max: number; color: string; k: number }[] = [];
  wave(x: number, y: number, r: number, color: string, k = 1, t = 0.4) {
    this.waves.push({ x, y, r, t, max: t, color, k });
    if (this.waves.length > 8) this.waves.shift();
  }

  /** Things that happen a moment from now. */
  private due: { t: number; f: () => void }[] = [];
  later(t: number, f: () => void) {
    this.due.push({ t, f });
  }
  /** So a firework can be heard as well (the match hooks this up). */
  sound: ((name: string, vol: number, rate: number) => void) | null = null;
  /** Lightning: jagged lines down out of the sky, gone in a blink. */
  bolts: { p: [number, number, number][]; w: number; t: number; max: number }[] = [];
  bolt(x: number, y: number) {
    const line = (a: [number, number, number], b: [number, number, number], n: number, j: number, w: number, t: number) => {
      const p: [number, number, number][] = [];
      for (let i = 0; i <= n; i++) {
        const u = i / n;
        const k = i && i < n ? j * (0.4 + 0.6 * (1 - u)) : 0;
        p.push([a[0] + (b[0] - a[0]) * u + (this.r() - 0.5) * k, a[1] + (b[1] - a[1]) * u + (this.r() - 0.5) * k, a[2] + (b[2] - a[2]) * u]);
      }
      this.bolts.push({ p, w, t, max: t });
      return p;
    };
    const m = line([x + (this.r() - 0.5) * 24, y + (this.r() - 0.5) * 24, 74], [x, y, 0.1], 13, 9, 1, 0.34);
    for (let k = 0; k < 3; k++) {
      const s = m[3 + k * 2 + Math.floor(this.r() * 2)];
      line(s, [s[0] + (this.r() - 0.5) * 30, s[1] + (this.r() - 0.5) * 30, Math.max(2, s[2] - 16 - this.r() * 14)], 6, 6, 0.45, 0.2);
    }
  }
  /** A ball of light: swells and goes, or (`suck`) shrinks down to nothing first. */
  orbs: { x: number; y: number; z: number; r: number; color: string; t: number; max: number; suck: boolean }[] = [];
  orb(x: number, y: number, z: number, r: number, color: string, t: number, suck = false) {
    this.orbs.push({ x, y, z, r, color, t, max: t, suck });
  }
  /** Fire coming up through the floor. */
  jets: { x: number; y: number; t: number; wait: number; on?: number }[] = [];
  /** No air in the scene (flat view, old phones): fire is made of puffs. */
  flat = true;
  jet(x: number, y: number, t: number, wait = 0) {
    this.jets.push({ x, y, t, wait });
  }
  /** Paint on the floor. */
  splats: { x: number; y: number; r: number; color: string; seed: number; t: number }[] = [];
  splat(x: number, y: number, r: number, color: string) {
    this.splats.push({ x, y, r, color, seed: this.r() * 9, t: 0 });
    if (this.splats.length > 70) this.splats.shift();
  }

  /** Everything in the air gone, and nothing on its way. */
  clear() {
    this.parts.length = this.pops.length = this.banners.length = this.ghosts.length = this.trail.length = this.flares.length = this.waves.length = 0;
    this.due.length = this.bolts.length = this.orbs.length = this.jets.length = this.splats.length = 0;
    this.shake = this.flash = this.rattle = this.zoomKick = 0;
    this.net = [0, 0];
  }

  private r() {
    return Math.random();
  }

  update(dt: number) {
    for (const q of this.due) q.t -= dt;
    if (this.due.some((q) => q.t <= 0)) {
      const now = this.due.filter((q) => q.t <= 0);
      this.due = this.due.filter((q) => q.t > 0);
      for (const q of now) q.f();
    }
    for (let i = this.bolts.length - 1; i >= 0; i--) if ((this.bolts[i].t -= dt) <= 0) this.bolts.splice(i, 1);
    for (let i = this.orbs.length - 1; i >= 0; i--) if ((this.orbs[i].t -= dt) <= 0) this.orbs.splice(i, 1);
    for (let i = this.splats.length - 1; i >= 0; i--) if ((this.splats[i].t += dt) > 16) this.splats.splice(i, 1);
    for (let i = this.jets.length - 1; i >= 0; i--) {
      const q = this.jets[i];
      if ((q.wait -= dt) > 0) continue;
      if ((q.t -= dt) <= 0) {
        this.jets.splice(i, 1);
        continue;
      }
      q.on = (q.on || 0) + dt;
      if (this.flat)
        for (let n = dt * 40 * Math.min(1, q.t / 0.35); n > 0; n--) {
          if (n < 1 && this.r() > n) break;
          this.add({ x: q.x + (this.r() - 0.5) * 0.7, y: q.y + (this.r() - 0.5) * 0.7, z: 0.2, vx: (this.r() - 0.5) * 3, vy: (this.r() - 0.5) * 3, vz: 9 + this.r() * 17, life: 0.42 + this.r() * 0.3, size: 0.95 + this.r() * 0.6, color: '#ff9a2a', kind: 6, grav: -2 });
        }
      if (this.r() < dt * 34) this.ember(q.x, q.y, 2 + this.r() * 5);
    }
    for (let i = this.flares.length - 1; i >= 0; i--) {
      const f = this.flares[i];
      f.t -= dt;
      if (f.t <= 0) {
        this.flares.splice(i, 1);
        continue;
      }
      const age = f.max - f.t;
      f.pts.forEach(({ x, y }, k) => {
        // smoke drifts off the wall toward the middle of the floor
        const l = Math.hypot(x, y) || 1;
        const ix = -x / l;
        const iy = -y / l;
        // thick coloured smoke the whole time, a spark fountain for the first second and a bit
        let n = dt * 26 * (f.t < 0.6 ? f.t / 0.6 : 1);
        while (n > 0) {
          if (n < 1 && this.r() > n) break;
          n--;
          const w = this.r() * 5;
          this.add({ x: x + (this.r() - 0.5) * 1.5, y: y + (this.r() - 0.5) * 1.5, z: 4.2, vx: ix * w + (this.r() - 0.5) * 3, vy: iy * w + (this.r() - 0.5) * 3, vz: 8 + this.r() * 7, life: 1.5 + this.r() * 1.1, size: 1.4 + this.r() * 0.8, color: f.cols[(k + (this.r() < 0.3 ? 1 : 0)) % f.cols.length], kind: 5, grav: -1.2 });
        }
        if (age < 1.3) {
          let m = dt * 45;
          while (m > 0) {
            if (m < 1 && this.r() > m) break;
            m--;
            this.add({ x: x + (this.r() - 0.5), y: y + (this.r() - 0.5), z: 4.2, vx: ix * this.r() * 4 + (this.r() - 0.5) * 3, vy: iy * this.r() * 4 + (this.r() - 0.5) * 3, vz: 28 + this.r() * 18, life: 0.5 + this.r() * 0.45, size: 0.2, color: this.r() < 0.5 ? '#fff3b0' : '#ffd23f', kind: 1, grav: 46 });
          }
        }
      });
    }
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.parts[i] = this.parts[this.parts.length - 1];
        this.parts.pop();
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vz -= p.grav * dt;
      if (p.z < 0) {
        if (p.kind === 7) {
          this.splat(p.x, p.y, p.size * (2 + this.r() * 1.4), p.color);
          p.life = 0;
          continue;
        }
        p.z = 0;
        p.vz = -p.vz * 0.35;
        p.vx *= 0.6;
        p.vy *= 0.6;
      }
      if (p.kind === 2 || p.kind === 5 || p.kind === 6) {
        p.vx *= 0.96;
        p.vy *= 0.96;
      } else if (p.sh) {
        // (next to no weight to them)
        const k = Math.exp(-dt * 1.7);
        p.vx *= k;
        p.vy *= k;
        p.vz *= k;
      } else if (p.kind === 8) {
        // out fast, then hanging on the air
        const k = Math.exp(-dt * 2.5);
        p.vx *= k;
        p.vy *= k;
        p.vz *= k;
      }
    }
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const p = this.pops[i];
      p.life -= dt;
      p.z += dt * 2.2;
      if (p.life <= 0) this.pops.splice(i, 1);
    }
    // one at a time, in the order they came; and by the time there's room for it, one that's been kept waiting is old news
    if (this.banners.length) {
      for (let i = 1; i < this.banners.length; i++) this.banners[i].wait += dt;
      if ((this.banners[0].life -= dt) <= 0) {
        this.banners.shift();
        while (this.banners.length && this.banners[0].wait > 1.2) this.banners.shift();
      }
    }
    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      this.ghosts[i].life -= dt;
      if (this.ghosts[i].life <= 0) this.ghosts.splice(i, 1);
    }
    for (let i = this.waves.length - 1; i >= 0; i--) if ((this.waves[i].t -= dt) <= 0) this.waves.splice(i, 1);
    this.shake = Math.max(0, this.shake - dt * 2.6);
    this.flash = Math.max(0, this.flash - dt * 2.2);
    this.hype = Math.max(0, this.hype - dt * 0.18);
    this.glee = Math.max(0, this.glee - dt * 0.24);
    for (let i = 0; i < 3; i++) this.cheer[i] = Math.max(0, this.cheer[i] - dt * 0.15);
    for (let i = 0; i < 2; i++) this.glum[i] = Math.max(0, this.glum[i] - dt * 0.17);
    this.rattle = Math.max(0, this.rattle - dt * 2);
    this.zoomKick = Math.max(0, this.zoomKick - dt * 1.5);
    this.net[0] = Math.max(0, this.net[0] - dt * 1.4);
    this.net[1] = Math.max(0, this.net[1] - dt * 1.4);
    for (let i = 0; i < 12; i++) {
      if (this.shootT[i] > 0) this.shootT[i] -= dt;
      if (this.passT[i] > 0) this.passT[i] -= dt;
      if (this.catchT[i] > 0) this.catchT[i] -= dt;
      if (this.scoopT[i] > 0) this.scoopT[i] -= dt;
      if (this.fakeT[i] > 0) this.fakeT[i] -= dt;
      if (this.liftT[i] > 0) this.liftT[i] = Math.max(0, this.liftT[i] - dt);
      else if (this.liftT[i] < 0) this.liftT[i] = Math.min(0, this.liftT[i] + dt);
      if (this.hitT[i] > 0) this.hitT[i] -= dt;
    }
    if (this.parts.length > 620) this.parts.splice(0, this.parts.length - 620);
  }

  add(p: Partial<Particle> & { x: number; y: number }) {
    this.parts.push({ z: 0, vx: 0, vy: 0, vz: 0, life: 0.5, max: 0.5, size: 0.3, color: '#fff', kind: 0, grav: 30, ...p });
    const q = this.parts[this.parts.length - 1];
    q.max = q.life;
  }

  dust(x: number, y: number, n: number, color: string) {
    for (let i = 0; i < n; i++)
      this.add({ x, y, z: 0.2, vx: (this.r() - 0.5) * 9, vy: (this.r() - 0.5) * 9, vz: this.r() * 3, life: 0.35 + this.r() * 0.4, size: 0.5 + this.r() * 0.7, color, kind: 2, grav: -1 });
  }

  /** A boot through a puddle. */
  spray(x: number, y: number, vx: number, vy: number, k: number) {
    if (this.parts.length > 420) return;
    this.add({ x, y, z: 0.15, vx: vx + (this.r() - 0.5) * 6 * k, vy: vy + (this.r() - 0.5) * 6 * k, vz: 4 + this.r() * 5 * k, life: 0.22 + this.r() * 0.22, size: 0.1 + this.r() * 0.07, color: '#b8cce0', kind: 9, grav: 44 });
  }

  /** A body landing: a ring of dust thrown out along the floor from under him. */
  thud(x: number, y: number, n: number, color: string) {
    const a0 = this.r() * 6.3;
    for (let i = 0; i < n; i++) {
      const a = a0 + ((i + this.r() * 0.7) / n) * Math.PI * 2;
      const v = 9 + this.r() * 9;
      const d = 1.6 + this.r() * 1.2;
      this.add({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, z: 0.25, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 0.8 + this.r() * 2, life: 0.35 + this.r() * 0.35, size: 0.35 + this.r() * 0.45, color, kind: 2, grav: -1 });
    }
  }

  sparks(x: number, y: number, z: number, n: number, color: string, speed = 26) {
    for (let i = 0; i < n; i++) {
      const a = this.r() * Math.PI * 2;
      const sp = speed * (0.3 + this.r());
      this.add({ x, y, z, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: 4 + this.r() * 16, life: 0.25 + this.r() * 0.35, size: 0.22, color, kind: 1, grav: 46 });
    }
  }

  impact(x: number, y: number, big: boolean, colors: string[]) {
    const n = big ? 22 : 9;
    this.sparks(x, y, 3.5, n, '#ffe9a8', big ? 34 : 20);
    for (let i = 0; i < (big ? 10 : 3); i++) {
      const a = this.r() * Math.PI * 2;
      this.add({ x, y, z: 3 + this.r() * 2, vx: Math.cos(a) * 14 * this.r(), vy: Math.sin(a) * 14 * this.r(), vz: 8 + this.r() * 12, life: 0.6 + this.r() * 0.5, size: 0.3, color: colors[i % colors.length], kind: 3, grav: 40 });
    }
  }

  confetti(x: number, y: number, colors: string[], n = 60) {
    for (let i = 0; i < n; i++) {
      const a = this.r() * Math.PI * 2;
      const sp = 8 + this.r() * 30;
      this.add({ x, y, z: 2 + this.r() * 4, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: 14 + this.r() * 26, life: 1 + this.r() * 1.3, size: 0.32 + this.r() * 0.2, color: colors[i % colors.length], kind: 3, grav: 30 });
    }
  }

  /** A paper cannon: out of the floor and up in one go, leaning (lx, ly). */
  cannon(x: number, y: number, lx: number, ly: number, colors: string[], n = 80) {
    for (let i = 0; i < n; i++) {
      const v = 26 + this.r() * 30;
      const a = this.r() * Math.PI * 2;
      const w = this.r() * 0.3;
      this.add({ x, y, z: 0.6, vx: (lx + Math.cos(a) * w) * v, vy: (ly + Math.sin(a) * w) * v, vz: v, life: 1.6 + this.r() * 1.7, size: 0.3 + this.r() * 0.22, color: colors[i % colors.length], kind: 3, grav: 30 });
    }
    for (let i = 0; i < 7; i++) this.add({ x, y, z: 0.5, vx: lx * 9 + (this.r() - 0.5) * 5, vy: ly * 9 + (this.r() - 0.5) * 5, vz: 8 + this.r() * 14, life: 0.35 + this.r() * 0.35, size: 0.6 + this.r() * 0.7, color: '#8d939c', kind: 2, grav: -2 });
  }

  /** CANNONS: fire and smoke out of the end of the stick. */
  muzzle(x: number, y: number, z: number, vx: number, vy: number) {
    const l = Math.hypot(vx, vy) || 1;
    const ux = vx / l;
    const uy = vy / l;
    for (let i = 0; i < 9; i++) {
      const v = 5 + this.r() * 20;
      const hot = i < 4;
      this.add({ x: x + ux * i * 0.25, y: y + uy * i * 0.25, z, vx: ux * v + (this.r() - 0.5) * 8, vy: uy * v + (this.r() - 0.5) * 8, vz: 1 + this.r() * 5, life: hot ? 0.16 + this.r() * 0.14 : 0.5 + this.r() * 0.5, size: hot ? 0.8 + this.r() * 0.5 : 0.7 + this.r() * 0.6, color: '#c9c4bc', kind: hot ? 6 : 5, grav: -2 });
    }
    this.sparks(x, y, z, 7, '#ffd27a', 30);
    this.kick(0.35);
  }

  /** The hot potato goes off: a fireball, sparks everywhere, and black smoke that hangs about. */
  boom(x: number, y: number) {
    this.sparks(x, y, 4, 46, '#ffd27a', 52);
    // smoke first, so the fire is in front of it
    for (let i = 0; i < 13; i++) {
      const a = this.r() * Math.PI * 2;
      const v = 3 + this.r() * 13;
      this.add({ x: x + Math.cos(a), y: y + Math.sin(a), z: 3 + this.r() * 3, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 6 + this.r() * 11, life: 1.1 + this.r() * 1.1, size: 1.5 + this.r() * 1.1, color: i % 2 ? '#3b3836' : '#5c5650', kind: 5, grav: -2 });
    }
    for (let i = 0; i < 18; i++) {
      const a = this.r() * Math.PI * 2;
      const v = 3 + this.r() * 22;
      this.add({ x: x + Math.cos(a) * 0.8, y: y + Math.sin(a) * 0.8, z: 2.5 + this.r() * 3.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 3 + this.r() * 17, life: 0.38 + this.r() * 0.42, size: 1.9 + this.r() * 1.5, color: '#ff9a2a', kind: 6, grav: -3 });
    }
    for (let i = 0; i < 26; i++) this.ember(x + (this.r() - 0.5) * 6, y + (this.r() - 0.5) * 6, 1 + this.r() * 5);
    this.thud(x, y, 16, '#8a8078');
    this.wave(x, y, 19, '#ffb45a', 1, 0.42);
    this.flash = Math.max(this.flash, 0.6);
    this.flashColor = '#ffd9a0';
    this.kick(1.35);
  }

  /** Flares and spark fountains at points along the boards (a goal). */
  flare(pts: { x: number; y: number }[], cols: string[], t = 2.6) {
    // white smoke under floodlights is a hole in the picture: a pale crew's burns in their other colour
    const pale = (c: string) => /^#[0-9a-f]{6}$/i.test(c) && Math.min(parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)) > 165;
    const dyed = cols.filter((c) => !pale(c));
    cols = dyed.length ? dyed : ['#9fb4d8', '#c9ccd6'];
    this.flares.push({ pts, cols, t, max: t });
  }

  ember(x: number, y: number, z: number) {
    this.add({ x: x + (this.r() - 0.5) * 2, y: y + (this.r() - 0.5) * 1.2, z, vx: (this.r() - 0.5) * 4, vy: (this.r() - 0.5) * 3, vz: 5 + this.r() * 8, life: 0.3 + this.r() * 0.4, size: 0.35 + this.r() * 0.4, color: this.r() < 0.5 ? '#ffb020' : '#ff5a1f', kind: 4, grav: -6 });
  }

  pop(x: number, y: number, text: string, color = '#fff', size = 1, z = 7) {
    // (they all lean the same way, so two at once read as one sticker; the renderer keeps them off each other)
    this.pops.push({ x, y, z, text, color, life: 0.95, max: 0.95, size, rot: -0.07 + (this.r() - 0.5) * 0.05 });
    if (this.pops.length > 8) this.pops.shift();
  }

  banner(text: string, sub: string, color: string, color2: string, big = false, life = 2.2, low = false) {
    if (big) this.banners.length = 0;
    this.banners.push({ text, sub, color, color2, life, max: life, big, low, wait: 0 });
    if (this.banners.length > 3) this.banners.splice(1, 1);
  }

  kick(v: number) {
    this.shake = Math.min(1.4, Math.max(this.shake, v));
  }
}
