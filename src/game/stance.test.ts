import { describe, expect, it } from 'vitest';
import * as S from './stance';
import type { Stance } from './stance';

// (which way the stick points, however long the arrow is)
const flat = (p: Stance) => [...p.B, ...p.d.map((v) => v / Math.hypot(...p.d)), p.tw, p.lean, p.crouch, p.step, p.sway, p.kick, ...(p.free || [])];
const far = (a: Stance, b: Stance) => Math.max(...flat({ ...a, free: null }).map((v, i) => Math.abs(v - flat({ ...b, free: null })[i])));

/** Every pose there is, somewhere in the middle of it. */
const all = (t: number): [string, Stance][] => {
  const base = S.cradle(Math.sin(t * 9), 0.6);
  const out: [string, Stance][] = [
    ['cradle', base], ['guard', S.guard(3 + t * 20, t, 2)], ['ready', S.ready(t, 1)], ['drive', S.drive(t)], ['slap', S.swat(true, t)], ['poke', S.swat(false, t)],
    ['reel', S.reel(Math.cos(t * 6), Math.sin(t * 6), 1 - t, t * 3)], ['dish', S.dish(t * S.PASS_T, t * 6 - 3)], ['reach', S.reachFor(t * 6 - 3, 16 * (1 - t), 8 * t)],
    ['soft', S.soft(t * S.CATCH_T, base)], ['dig', S.digFor(3 - 3 * t, 4 * t - 2, t, base)], ['dug', S.dugOut(t * S.SCOOP_T, base)], ['pump', S.pump(Math.cos(t * 7), t, base)],
    ['shield near', S.shield(t * 6 - 3, -1, 0.4, t, base)], ['shield across', S.shield(t * 6 - 3, 1, 0.4, t, base)], ['keeper', S.keeper(80 * t, t, t, 5)],
  ];
  for (let i = 0; i < 4; i++) out.push([`loaf ${i}`, S.loaf(t * 4 + i * 5.5, 0)], [`wind ${i}`, S.windUp(i, t, base)], [`fly ${i}`, S.letFly(i, t * S.RIP_T)], [`fake ${i}`, S.pumpFake(i, t * S.FAKE_T, base)]);
  return out;
};

describe('how he stands', () => {
  it('is always a pose a man can get into', () => {
    for (let t = 0; t <= 1.0001; t += 0.05)
      for (const [name, p] of all(t)) {
        for (const v of flat(p)) expect(Number.isFinite(v), `${name} at ${t.toFixed(2)}`).toBe(true);
        // hands where arms reach: in front of him or a little behind, off the floor, below the top of his head
        expect(Math.abs(p.B[0]), name).toBeLessThan(2.3);
        expect(p.B[1], name).toBeGreaterThan(1.8);
        expect(p.B[1], name).toBeLessThan(6);
        expect(Math.abs(p.B[2]), name).toBeLessThan(1.8);
        expect(Math.hypot(...p.d), name).toBeGreaterThan(0.6);
        expect(p.crouch, name).toBeGreaterThanOrEqual(-0.01);
        expect(p.crouch, name).toBeLessThan(0.9);
      }
  });

  it('is the same thing the other way round for a lefty, and twice round is where he started', () => {
    for (const [name, p] of all(0.4)) {
      const l = S.handed(p, -1);
      expect(l.B[2], name).toBeCloseTo(-p.B[2]);
      expect(l.d[2], name).toBeCloseTo(-p.d[2]);
      expect(l.tw, name).toBeCloseTo(-p.tw);
      expect(l.B[0], name).toBe(p.B[0]);
      expect(far(S.handed(l, -1), p), name).toBeLessThan(1e-9);
      expect(S.handed(p, 1)).toBe(p);
    }
  });

  it('goes from one to the next without a jump', () => {
    const base = S.cradle(0.3, 0.5);
    for (let i = 0; i < 4; i++) {
      // let go of from where he'd wound it up to, and a fake ends where he was
      expect(far(S.windUp(i, 1, base), S.letFly(i, 0))).toBeLessThan(1e-6);
      expect(far(S.pumpFake(i, S.FAKE_T, base), base)).toBeLessThan(1e-6);
      expect(S.hopAt(i, 0)).toBe(0);
      expect(S.hopAt(i, S.RIP_T)).toBe(0);
    }
    expect(S.hopAt(S.RIP.JUMP, 0.2)).toBeGreaterThan(1);
    expect(far(S.soft(S.CATCH_T, base), base)).toBeLessThan(0.02);
    expect(far(S.dugOut(S.SCOOP_T, base), base)).toBeLessThan(1e-6);
    expect(far(S.pump(0.2, 0, base), base)).toBe(0);
    expect(far(S.shield(0, 1, 0, 0, base), base)).toBe(0);
    // no pose moves further in a sixtieth than a hand can (the swing itself is the fastest thing there is)
    for (let i = 0; i < 4; i++)
      for (let t = 0; t < S.RIP_T; t += 1 / 60) expect(Math.hypot(...S.letFly(i, t + 1 / 60).B.map((v, j) => v - S.letFly(i, t).B[j]))).toBeLessThan(0.7);
  });

  it('shoots it more than one way', () => {
    const run = new Set<number>();
    const set = new Set<number>();
    for (let id = 0; id < 5; id++) for (let n = 0; n < 6; n++) { run.add(S.ripFor(id, n, 20)); set.add(S.ripFor(id, n, 3)); }
    expect([...run].sort()).toEqual([S.RIP.OVER, S.RIP.SIDE, S.RIP.JUMP]);
    expect([...set].sort()).toEqual([S.RIP.OVER, S.RIP.SIDE, S.RIP.UNDER]);
  });

  it('has the goalie lower the nearer they get, and lower still for a wind-up', () => {
    expect(S.keeper(12, 0, 0, 5).crouch).toBeGreaterThan(S.keeper(75, 0, 0, 5).crouch);
    expect(S.keeper(12, 1, 0, 5).crouch).toBeGreaterThan(S.keeper(12, 0, 0, 5).crouch);
  });
});
