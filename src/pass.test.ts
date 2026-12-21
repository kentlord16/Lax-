import { describe, expect, it } from 'vitest';
import { BONUS_CASH, PASS_TIERS, REWARDS, TIER_XP, bonusOf, crossed, daysLeft, monthKey, seasonName, tierOf, tierProgress, xpFor } from './pass';
import { CELLYS } from './data/cellys';
import { HEADS, TRAILS } from './data/gear';

const sum = (l: [string, number][]) => l.reduce((n, x) => n + x[1], 0);

describe('street pass', () => {
  it('has a reward for every tier, all of them real', () => {
    expect(REWARDS.length).toBe(PASS_TIERS);
    for (const r of REWARDS) {
      if (r.k === 'cash') expect(r.v).toBeGreaterThan(0);
      else if (r.k === 'trail') expect(TRAILS.some((t) => t.id === r.id)).toBe(true);
      else if (r.k === 'head') expect(HEADS.some((t) => t.id === r.id)).toBe(true);
      else expect(CELLYS.some((t) => t.id === r.id && t.cost > 0)).toBe(true);
    }
  });

  it('pays about a tier for a normal game, more for a long one, little for a shootout', () => {
    const win = sum(xpFor({ won: true, qLen: 120, goals: 4 }));
    expect(win).toBeGreaterThanOrEqual(80);
    expect(win).toBeLessThanOrEqual(110);
    expect(sum(xpFor({ won: true, qLen: 180, goals: 4 }))).toBeGreaterThan(win);
    expect(sum(xpFor({ won: true, qLen: 30, goals: 0 }))).toBeLessThan(win * 0.7);
    // the boost doubles the lot
    expect(sum(xpFor({ won: true, qLen: 120, goals: 4, boost: true }))).toBe(win * 2);
    expect(sum(xpFor({ won: false, qLen: 120, goals: 0, flat: 35, first: true }))).toBe(65);
  });

  it('counts tiers, then bonus cash past the end', () => {
    expect(tierOf(0)).toBe(0);
    expect(tierOf(99)).toBe(0);
    expect(tierOf(100)).toBe(1);
    expect(tierOf(1e6)).toBe(PASS_TIERS);
    const end = PASS_TIERS * TIER_XP;
    expect(bonusOf(end + 149)).toBe(0);
    expect(bonusOf(end + 300)).toBe(2);
    expect(tierProgress(150)).toBeCloseTo(0.5);
    expect(tierProgress(end + 75)).toBeCloseTo(0.5);
    const c = crossed(80, 330);
    expect(c.map((x) => x.tier)).toEqual([1, 2, 3]);
    expect(c[0].r).toEqual(REWARDS[0]);
    const late = crossed(end - 50, end + 310);
    expect(late.map((x) => x.tier)).toEqual([PASS_TIERS, PASS_TIERS + 1, PASS_TIERS + 2]);
    expect(late[2].r).toEqual({ k: 'cash', v: BONUS_CASH });
    expect(crossed(120, 150)).toEqual([]);
  });

  it('names the month and counts the days left in it', () => {
    expect(monthKey(new Date(2026, 11, 21))).toBe('2026-12');
    expect(seasonName('2026-12')).toBe('DECEMBER');
    expect(daysLeft(new Date(2026, 11, 21, 12))).toBe(11);
    expect(daysLeft(new Date(2026, 11, 31, 23))).toBe(1);
  });
});
