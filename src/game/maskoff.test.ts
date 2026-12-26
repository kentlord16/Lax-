import { describe, expect, it } from 'vitest';
import { GEAR, KINDS, gearOf } from '../data/gear';
import { BAGGED, MASKS, STAKE, THEIRS, WALL } from '../data/masks';
import { TEAMS, starterCrew } from '../data/teams';
import { MEDALS } from '../barrage';
import { MaskOff, STRAIGHT, type Flight, facing, front, launch, looseAt, thumps } from './maskoff';
import { sanitizeTeam, sanitizeWear } from './net';

const goals = (m: MaskOff, list: string) => [...list].map((c) => m.goal(c === '1' ? 0 : 1));

describe('mask off', () => {
  it('takes four without an answer', () => {
    const m = new MaskOff(3, false);
    expect(goals(m, '1111')).toEqual(['', 'crack', 'crack', 'off']);
    expect([m.run, m.best, m.cracks]).toEqual([STRAIGHT, STRAIGHT, 3]);
  });
  it('gives him the time to tape it up when they score', () => {
    const m = new MaskOff(3, false);
    expect(goals(m, '1101011')).toEqual(['', 'crack', 'tape', '', '', '', 'crack']);
    expect([m.run, m.best, m.cracks, m.tape]).toEqual([2, 2, 2, 1]);
  });
  it('only happens to him once a night', () => {
    const m = new MaskOff(3, false);
    goals(m, '1111');
    m.fly = launch({ x: 86, y: 0, face: Math.PI }, 1, 4);
    expect(goals(m, '10111111')).toEqual(['', '', '', '', '', '', '', '']);
    expect(m.best).toBe(STRAIGHT);
  });
  it('is only there to be won when it isn’t yours, and they’re playing hard enough to care', () => {
    expect(new MaskOff(3, false).live).toBe(true);
    expect(new MaskOff(3, true).live).toBe(false);
    expect(new MaskOff(3, false, 'PRO').live).toBe(false);
  });
});

describe('where it goes', () => {
  const all: Flight[] = [];
  for (const d of [1, -1]) for (const by of [-8, 8]) for (const f of [0, 0.7, -2.2, 3.1]) all.push(launch({ x: d * 86, y: 1, face: f }, d, by));
  it('comes down, hops less every time and ends up sat on the floor', () => {
    for (const f of all) {
      const T = thumps(f);
      for (let i = 1; i < T.length; i++) {
        expect(T[i][0]).toBeGreaterThan(T[i - 1][0]);
        expect(T[i][1]).toBeLessThan(T[i - 1][1]);
      }
      const end = looseAt(f, 30);
      expect(end.p[2]).toBeCloseTo(0.78, 5);
      expect(looseAt(f, 40)).toEqual(end);
      for (let t = 0; t < 4; t += 0.05) expect(looseAt(f, t).p[2]).toBeGreaterThanOrEqual(0.78 - 1e-9);
    }
  });
  it('never jumps from one picture to the next', () => {
    for (const f of all)
      for (let t = 0; t < 4; t += 1 / 60) {
        const [a, b] = [looseAt(f, t).p, looseAt(f, t + 1 / 60).p];
        expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeLessThan(0.5);
      }
  });
  it('goes out on to the floor, away from whoever did it', () => {
    for (const d of [1, -1])
      for (const by of [-8, 8]) {
        const f = launch({ x: d * 86, y: 0, face: d > 0 ? Math.PI : 0 }, d, by);
        const p = looseAt(f, 30).p;
        expect(Math.sign(86 * d - p[0])).toBe(d);
        expect(Math.sign(p[1])).toBe(-Math.sign(by));
        expect(Math.abs(p[1])).toBeLessThan(12);
      }
  });
  it('has him looking out of his net, whichever way he was turned, and back again after', () => {
    for (const d of [1, -1])
      for (let a = -3.2; a < 3.2; a += 0.4) {
        const out = d > 0 ? Math.PI : 0;
        expect(Math.cos(front(a, d) - out)).toBeGreaterThan(0.5);
        const f = launch({ x: d * 86, y: 0, face: a }, d, 3);
        expect(Math.cos(facing(f, d, 0, a) - a)).toBeCloseTo(1, 6);
        expect(Math.cos(facing(f, d, 1, a) - front(a, d))).toBeCloseTo(1, 6);
        expect(Math.cos(facing(f, d, 4, a) - a)).toBeCloseTo(1, 6);
      }
  });
});

describe('the masks', () => {
  it('each have a name, a line and one way to get them', () => {
    expect(new Set(MASKS.map((m) => m.id)).size).toBe(MASKS.length);
    expect(new Set(MASKS.map((m) => m.name)).size).toBe(MASKS.length);
    MASKS.forEach((m, i) => {
      expect(m.d.length).toBeGreaterThan(8);
      expect(GEAR.filter((g) => g.k === 'mask' && g.id === String(i)).length).toBe(1);
      expect(gearOf('mask', String(i))!.name).toBe(m.name);
    });
    expect(KINDS).toContain('mask');
  });
  it('one for every medal in BARRAGE, one on every crew’s goalie, the rest in bags', () => {
    expect(WALL.length).toBe(MEDALS.length);
    for (const i of WALL) expect(gearOf('mask', String(i))!.from).toBe('wall');
    const worn = TEAMS.map((t) => t.mask!);
    expect(new Set(worn).size).toBe(TEAMS.length);
    for (const t of TEAMS) {
      expect(t.mask).toBe(THEIRS[t.id]);
      expect(gearOf('mask', String(t.mask))!.from).toBe('off');
      // (the harder it is to get, the better it looks on the shelf)
      expect(gearOf('mask', String(t.mask))!.r).toBe((STAKE[t.id] ?? 0) + 1);
    }
    const bags = Object.values(BAGGED).flat();
    expect(1 + WALL.length + worn.length + bags.length).toBe(MASKS.length);
  });
});

describe('dressed up for company', () => {
  it('shows a friend what you’ve got on', () => {
    const c = { ...starterCrew(4), cut: 5, lid: 3, mask: 11 };
    const t = sanitizeTeam(JSON.parse(JSON.stringify(c)))!;
    expect([t.cut, t.lid, t.mask]).toEqual([5, 3, 11]);
    expect(sanitizeWear({ head: 'x', trail: 7, blast: null })).toEqual(sanitizeWear(undefined));
  });
  it('and never anything there isn’t', () => {
    const c = { ...starterCrew(4), cut: 5000, lid: -3, mask: 'a' };
    const t = sanitizeTeam(JSON.parse(JSON.stringify(c)))!;
    expect(t.cut).toBeLessThan(20);
    expect([t.lid, t.mask]).toEqual([0, 0]);
    expect(sanitizeTeam({ ...c, mask: 99.4 })!.mask).toBe(MASKS.length - 1);
  });
});
