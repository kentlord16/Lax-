import { describe, expect, it } from 'vitest';
import { ROUGH, SKY_IDS as ALL, canBe, skyPay } from './weather';
import { ARENAS } from './game/arenas';
import { SKIES, SKY_IDS, TURN_H, draw, gust, outdoors, skyAt, skyName, skyOf, turnsAt, under } from './weather';
import { cfgForDifficulty, createState, step } from './sim/sim';
import { BM, DT } from './sim/types';
import { TEAMS } from './data/teams';

const DAY = 86400e3;
describe('the forecast', () => {
  it('is the same for everybody, and turns over a few times a day', () => {
    const t = Date.UTC(2026, 6, 4, 13, 20);
    for (const a of ARENAS) {
      expect(skyAt(a.id, t)).toBe(skyAt(a.id, t + 60e3));
      expect(turnsAt(t) - t).toBeGreaterThan(0);
      expect(turnsAt(t) - t).toBeLessThanOrEqual(TURN_H * 3600e3);
    }
    const day = Array.from({ length: 24 / TURN_H }, (_, i) => skyAt('docks', t + i * TURN_H * 3600e3));
    expect(new Set(day).size).toBeGreaterThan(1);
  });

  it('never rains indoors', () => {
    for (const id of ['subway', 'barn']) {
      expect(outdoors(id)).toBe(false);
      for (let i = 0; i < 60; i++) expect(skyAt(id, i * 5e7)).toBe('clear');
      const a = ARENAS.find((q) => q.id === id)!;
      expect(under(a, 'storm')).toBe(a);
    }
  });

  it('snows in the winter and thunders in the summer, and gives every floor all it has over a year', () => {
    const over = (id: string, from: number, days: number) => {
      const n: Record<string, number> = {};
      for (let i = 0; i < days * 8; i++) {
        const s = skyAt(id, from + i * 3 * 3600e3);
        n[s] = (n[s] || 0) + 1;
      }
      return n;
    };
    const jan = over('lot', Date.UTC(2027, 0, 1), 28);
    const jul = over('lot', Date.UTC(2027, 6, 1), 28);
    expect(jan.snow).toBeGreaterThan(20);
    expect(jul.snow || 0).toBeLessThan(2);
    expect(jul.storm).toBeGreaterThan(jan.storm || 0);
    for (const id of ['lot', 'docks', 'roof']) expect(Object.keys(over(id, 0, 365)).sort()).toEqual([...SKY_IDS].sort());
    // the lot in the evening sun is still what it mostly is
    expect(jul.clear / (28 * 8)).toBeGreaterThan(0.25);
    expect(jul.clear / (28 * 8)).toBeLessThan(0.65);
  });

  it('is settled by the seed for a run', () => {
    expect(skyOf('lot', 44, 3)).toBe(skyOf('lot', 44, 3));
    expect(new Set(Array.from({ length: 40 }, (_, i) => skyOf('lot', 44, i))).size).toBeGreaterThan(3);
    expect(draw('nowhere', 0.5)).toBe('clear');
  });

  it('dresses the floor without touching the one it was given', () => {
    const lot = ARENAS[0];
    const was = JSON.stringify(lot);
    for (const k of SKY_IDS) {
      const a = under(lot, k);
      expect(a.wx).toBe(k);
      expect(a.id).toBe('lot');
      expect(skyName(a)).toBeTruthy();
    }
    expect(JSON.stringify(lot)).toBe(was);
    expect(under(ARENAS[1], 'clear').weather).toBe('none');
    expect(skyName(under(ARENAS[2], 'snow'))).toBe('BLIZZARD');
  });
});

describe('what it does', () => {
  /** How far a ball dropped on the floor at 30 ft/s gets in two seconds. */
  const roll = (sky: keyof typeof SKIES) => {
    const cfg = cfgForDifficulty(1, 60, false);
    cfg.wx = SKIES[sky].wx;
    const s = createState(cfg, [TEAMS[0], TEAMS[1]], 5);
    const idle = { mx: 0, my: 0, a: false, b: false, c: false, spr: false } as never;
    for (let i = 0; i < 200; i++) step(s, [idle, idle]);
    // everybody off, so nobody picks it up
    for (const p of s.P) { p.x = -80 + p.id; p.y = 38; p.st = 7; p.box = 99; }
    Object.assign(s.ball, { mode: BM.LOOSE, owner: -1, x: -40, y: 0, z: 0.2, vx: 30, vy: 0, vz: 0 });
    for (let i = 0; i < 2 / DT; i++) step(s, [idle, idle]);
    return Math.hypot(s.ball.x + 40, s.ball.y);
  };
  it('runs on in the rain and stops dead in the snow', () => {
    const dry = roll('clear');
    expect(roll('rain')).toBeGreaterThan(dry * 1.15);
    expect(roll('snow')).toBeLessThan(dry * 0.75);
    expect(roll('fog')).toBeCloseTo(dry, 5);
  });

  it('blows one way, never backwards and never harder than it says', () => {
    for (let t = 0; t < 120; t += 0.25) {
      const [x, y, k] = gust(t);
      expect(Math.hypot(x, y)).toBeCloseTo(1);
      expect(y).toBeGreaterThan(0);
      expect(k).toBeGreaterThanOrEqual(0);
      expect(k).toBeLessThanOrEqual(1);
    }
    expect(DAY).toBe(86400000);
  });

  it('pays a bit extra for a win in the rough, to the nearest five', () => {
    expect(skyPay(100, 'clear')).toBe(0);
    expect(skyPay(100)).toBe(0);
    expect(skyPay(100, 'storm')).toBe(25);
    expect(skyPay(20, 'rain')).toBe(5);
    expect(ROUGH).toHaveLength(ALL.length - 1);
  });

  it('can be won in everywhere it can happen, and every kind happens somewhere', () => {
    for (const k of ROUGH) expect(['lot', 'docks', 'frost', 'roof'].some((a) => canBe(a, k))).toBe(true);
    expect(canBe('barn', 'rain')).toBe(false);
    expect(canBe('frost', 'rain')).toBe(false);
  });
});
