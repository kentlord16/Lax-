import { describe, expect, it } from 'vitest';
import { BAG_WINS, DRY, ODDS, countWin, rollBag, toNextBag } from './bag';
import { GEAR, KINDS, gearOf } from './data/gear';
import { rewardsFor } from './pass';
import { MONTHS } from './season';
import { PARTY_CUTS } from './party';
import { LV_MAX, addXp, choices, needFor, progress, train, xpFrom } from './level';
import { TEAMS, mulberry, overall } from './data/teams';
import type { PlayerDef } from './sim/types';

describe('gear bags', () => {
  it('come with the 1st, 4th and 8th win of the day and start over tomorrow', () => {
    let w = undefined as Parameters<typeof countWin>[0];
    const got: number[] = [];
    for (let i = 1; i <= 12; i++) {
      const c = countWin(w, '2026-12-22');
      w = c.w;
      if (c.bag) got.push(i);
    }
    expect(got).toEqual(BAG_WINS);
    expect(toNextBag(w, '2026-12-22')).toBe(0);
    expect(toNextBag(w, '2026-12-23')).toBe(1);
    expect(toNextBag({ d: 'a', n: 1 }, 'a')).toBe(3);
  });

  it('turn into what the odds say, by exactly the taps they show', () => {
    const r = mulberry(5);
    const n = [0, 0, 0, 0];
    for (let i = 0; i < 6000; i++) {
      const b = rollBag(r, 0, () => false);
      n[b.tier]++;
      expect(b.ups.filter(Boolean).length).toBe(b.tier - b.from);
      if (b.item.k === 'gear') expect(b.item.g.from).toBe('bag');
    }
    n.forEach((v, i) => expect(Math.abs((v / 6000) * 100 - ODDS[i])).toBeLessThan(2.5));
    expect(ODDS.reduce((a, b) => a + b, 0)).toBe(100);
  });

  it('never stay dry for long, and the good ones are what they say they are', () => {
    const r = mulberry(9);
    for (let i = 0; i < 300; i++) {
      expect(rollBag(r, 0, () => false, DRY).tier).toBeGreaterThanOrEqual(2);
      const g = rollBag(r, 1, () => false);
      expect(g.from).toBe(2);
      expect(g.tier).toBeGreaterThanOrEqual(2);
      const l = rollBag(r, 2, () => false);
      expect([l.from, l.tier, l.ups.some(Boolean)]).toEqual([3, 3, false]);
      if (l.item.k === 'gear') expect(l.item.g.r).toBe(3);
    }
  });

  it('never hand over something you have, and pay cash once you have the lot', () => {
    const r = mulberry(3);
    const own = new Set<string>();
    let n = 0;
    while (n++ < 4000 && own.size < GEAR.filter((g) => g.from === 'bag').length) {
      const b = rollBag(r, 0, (g) => own.has(g.k + g.id), 0);
      if (b.item.k !== 'gear') continue;
      const id = b.item.g.k + b.item.g.id;
      expect(own.has(id)).toBe(false);
      own.add(id);
    }
    expect(own.size).toBe(GEAR.filter((g) => g.from === 'bag').length);
    // about how long the whole set takes, so nobody runs out in a week or waits a year
    expect(n).toBeGreaterThan(40);
    expect(n).toBeLessThan(160);
    for (let i = 0; i < 50; i++) expect(rollBag(r, 1, () => true).item.k).toBe('cash');
  });

  it('has one of everything in the catalogue, all of it reachable', () => {
    const ids = GEAR.map((g) => g.k + ':' + g.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const g of GEAR) expect(g.name, g.k + g.id).toBeTruthy();
    for (const k of KINDS) expect(GEAR.filter((g) => g.k === k && g.from === 'free').length, k).toBeGreaterThan(0);
    const track = MONTHS.map((M) => rewardsFor(`2027-${String(M.n).padStart(2, '0')}`));
    for (const g of GEAR.filter((q) => q.from === 'pass')) expect(track.every((R) => R.some((x) => x.k === g.k && 'id' in x && x.id === g.id)), g.id).toBe(true);
    for (const g of GEAR.filter((q) => q.from === 'month')) expect(track.filter((R) => R.some((x) => x.k === g.k && 'id' in x && x.id === g.id)).length, g.id).toBe(1);
    for (const c of PARTY_CUTS) expect(gearOf('cut', String(c.cut))?.from).toBe('party');
  });
});

describe('levels', () => {
  const man = (): PlayerDef => JSON.parse(JSON.stringify(TEAMS[0].roster[1]));
  it('come from what a man does, with a lid on a monster night', () => {
    const quiet = xpFrom({ g: 0, a: 0, sh: 1, hit: 0, ta: 0, lb: 1, sv: 0 }, false, false, false);
    const good = xpFrom({ g: 2, a: 1, sh: 5, hit: 2, ta: 1, lb: 3, sv: 0 }, false, true, true);
    expect(good).toBeGreaterThan(quiet * 3);
    expect(xpFrom({ g: 20, a: 9, sh: 40, hit: 30, ta: 9, lb: 20, sv: 0 }, false, true, true)).toBe(110);
    expect(xpFrom({ g: 0, a: 0, sh: 0, hit: 0, ta: 0, lb: 0, sv: 9 }, true, true, false)).toBeGreaterThan(40);
  });
  it('carry over, stack up, and wait for you to choose', () => {
    const p = man();
    expect(addXp(p, needFor(1) - 1)).toBeNull();
    expect(progress(p)).toBeGreaterThan(0.9);
    expect(addXp(p, 1 + needFor(2) + 5)).toEqual({ from: 1, to: 3 });
    expect(p.up).toBe(2);
    expect(p.xp).toBe(5);
    const a = choices(p, false);
    expect(a).toHaveLength(3);
    expect(choices(p, false)).toEqual(a);
    const o = overall(p);
    train(p, a[0]);
    expect(p.up).toBe(1);
    expect(overall(p)).toBeGreaterThanOrEqual(o);
    expect(choices(p, false)).not.toEqual(a);
  });
  it('stop at the top, and make a kid a star but not a god', () => {
    const p = man();
    const gk = man();
    let games = 0;
    while ((p.lv || 1) < LV_MAX && games < 2000) {
      addXp(p, 45);
      addXp(gk, 45);
      games++;
    }
    expect(p.lv).toBe(LV_MAX);
    expect(addXp(p, 500)).toBeNull();
    expect(games).toBeGreaterThan(120);
    const was = overall(p);
    while (p.up) train(p, choices(p, false)[0]);
    expect(overall(p) - was).toBeGreaterThan(5);
    expect(overall(p) - was).toBeLessThan(18);
    while (gk.up) train(gk, choices(gk, true)[0]);
    for (const v of Object.values(p.a)) expect(v).toBeLessThanOrEqual(99);
  });
});
