import { describe, expect, it } from 'vitest';
import { GEAR, ballById, trailById } from './data/gear';
import { TOPS } from './data/looks';
import { BITS, SIGN } from './data/seasonart';
import { BIT_COLS, SHAPE } from './game/bits';
import { AT, HAT0, LOOT_MAX, LOOT_XP, MONTHS, lootFor, monthOf, monthWith } from './season';

describe('the months', () => {
  it('are twelve, in order, each with a name and a sign of its own', () => {
    expect(MONTHS.map((m) => m.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(new Set(MONTHS.map((m) => m.name)).size).toBe(12);
    expect(new Set(MONTHS.map((m) => m.c1)).size).toBe(12);
    for (const m of MONTHS) {
      expect(SIGN[m.id].length, m.name).toBeGreaterThan(0);
      expect(BIT_COLS[m.id].length, m.name).toBeGreaterThan(0);
      for (const b of [m.air, m.litter]) {
        expect(BITS[b].length, b).toBeGreaterThan(0);
        expect(SHAPE[b], b).toBeDefined();
      }
      expect(m.line.length, m.name).toBeLessThan(60);
      for (const c of [m.c1, m.c2, m.c3]) expect(c).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it('are found by a key or a day', () => {
    expect(monthOf('2026-12').name).toBe('LIT UP');
    expect(monthOf(new Date(2027, 0, 1)).name).toBe('DEEP FREEZE');
    expect(monthOf('nonsense')).toBe(MONTHS[0]);
  });

  it('have a ball, a trail and a hat nobody else has', () => {
    expect(HAT0 + 12).toBe(TOPS.length);
    for (const m of MONTHS) {
      expect(ballById(m.ball).id).toBe(m.ball);
      expect(trailById(m.trail).bit, m.trail).toBeTruthy();
      expect(TOPS[+m.hat].mesh, m.name).toBeTruthy();
      expect(monthWith('ball', m.ball)).toBe(m);
      expect(monthWith('trail', m.trail)).toBe(m);
      expect(monthWith('top', m.hat)).toBe(m);
    }
    expect(monthWith('trail', 'ember')).toBeUndefined();
    expect(GEAR.filter((g) => g.from === 'month')).toHaveLength(36);
  });

  it('let go of more the harder somebody is hit, and none for a nudge', () => {
    expect([undefined, 0, 1, 2, 3].map(lootFor)).toEqual([0, 0, 1, 2, 3]);
    // a good night on the floor is worth about a win, not a tier
    expect(LOOT_MAX * LOOT_XP).toBeLessThanOrEqual(30);
    expect(AT.ball).toBeLessThan(AT.trail);
    expect(AT.trail).toBeLessThan(AT.hat);
  });
});
