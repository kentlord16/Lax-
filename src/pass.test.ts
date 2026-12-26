import { describe, expect, it } from 'vitest';
import { BONUS_CASH, PASS_TIERS, TIER_XP, bagFor, bonusOf, crossed, daysLeft, monthKey, rewardsFor, tierOf, tierProgress, tierWith, xpFor } from './pass';
import { CELLYS } from './data/cellys';
import { gearOf } from './data/gear';
import { AT, LOOT_MAX, LOOT_XP, MONTHS } from './season';

const sum = (l: [string, number][]) => l.reduce((n, x) => n + x[1], 0);

describe('street pass', () => {
  it('has a reward for every tier in every month, all of them real', () => {
    for (const M of MONTHS) {
      const R = rewardsFor(`2027-${String(M.n).padStart(2, '0')}`);
      expect(R.length).toBe(PASS_TIERS);
      for (const r of R) {
        expect(r, M.name).toBeTruthy();
        if (r.k === 'cash') expect(r.v).toBeGreaterThan(0);
        else if (r.k === 'celly') expect(CELLYS.some((t) => t.id === r.id && t.cost > 0)).toBe(true);
        else expect(['pass', 'month'], `${r.k} ${r.id}`).toContain(gearOf(r.k, r.id)?.from);
      }
    }
  });

  it('has three things of its own in it, and they are the only ones that change', () => {
    const [a, b] = [rewardsFor('2026-12'), rewardsFor('2027-01')];
    const own = Object.values(AT) as number[];
    a.forEach((r, i) => (own.includes(i + 1) ? expect(r).not.toEqual(b[i]) : expect(r).toEqual(b[i])));
    expect(a[AT.hat - 1]).toEqual({ k: 'top', id: MONTHS[11].hat });
    expect(tierWith('ball', MONTHS[0].ball, '2027-01')).toBe(AT.ball);
    expect(tierWith('ball', MONTHS[0].ball, '2027-02')).toBe(0);
    expect([0, 1, 2, 3].map((r) => bagFor(r as 0 | 1 | 2 | 3))).toEqual([0, 0, 1, 2]);
  });

  it('pays for what you pick up, up to a point', () => {
    const base = { won: true, qLen: 60, goals: 3 };
    const w = sum(xpFor(base));
    expect(sum(xpFor({ ...base, loot: { n: 4, name: 'PRESENTS' } }))).toBe(w + 4 * LOOT_XP);
    expect(sum(xpFor({ ...base, loot: { n: 99, name: 'PRESENTS' } }))).toBe(w + LOOT_MAX * LOOT_XP);
    expect(xpFor({ ...base, loot: { n: 0, name: 'PRESENTS' } })).toEqual(xpFor(base));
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
    const m = '2026-12';
    const c = crossed(80, 330, m);
    expect(c.map((x) => x.tier)).toEqual([1, 2, 3]);
    expect(c[0].r).toEqual(rewardsFor(m)[0]);
    const late = crossed(end - 50, end + 310, m);
    expect(late.map((x) => x.tier)).toEqual([PASS_TIERS, PASS_TIERS + 1, PASS_TIERS + 2]);
    expect(late[2].r).toEqual({ k: 'cash', v: BONUS_CASH });
    expect(crossed(120, 150, m)).toEqual([]);
  });

  it('knows which month it is and counts the days left in it', () => {
    expect(monthKey(new Date(2026, 11, 21))).toBe('2026-12');
    expect(daysLeft(new Date(2026, 11, 21, 12))).toBe(11);
    expect(daysLeft(new Date(2026, 11, 31, 23))).toBe(1);
  });
});
