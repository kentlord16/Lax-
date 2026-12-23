import { describe, expect, it } from 'vitest';
import { TEAMS } from '../data/teams';
import { cfgForDifficulty, createState, defaultCfg, ease, step } from './sim';
import { PH, noInput } from './types';
import { rung } from './util';

function play(a: number, b: number, seed: number, lvl: [number, number] = [2, 2]) {
  const cfg = defaultCfg();
  cfg.human = [false, false];
  cfg.lvl = lvl;
  cfg.qLen = 120;
  const s = createState(cfg, [TEAMS[a], TEAMS[b]], seed);
  const inp: [ReturnType<typeof noInput>, ReturnType<typeof noInput>] = [noInput(), noInput()];
  const evs: Record<string, number> = {};
  let n = 0;
  while (s.phase !== PH.FINAL && n < 60 * 60 * 30) {
    step(s, inp);
    for (const e of s.ev) evs[e.k + (e.k === 'whistle' ? ':' + e.s : '')] = (evs[e.k + (e.k === 'whistle' ? ':' + e.s : '')] || 0) + 1;
    n++;
    for (const p of s.P) if (!Number.isFinite(p.x + p.y + p.vx + p.vy)) throw new Error('NaN player ' + p.id + ' tick ' + n);
    if (!Number.isFinite(s.ball.x + s.ball.y + s.ball.z)) throw new Error('NaN ball tick ' + n);
  }
  return { s, evs, n };
}

describe('balance', () => {
  it('cpu v cpu games finish with sane numbers', () => {
    const tot: Record<string, number> = {};
    let goals = 0;
    let shots = 0;
    const N = 12;
    for (let i = 0; i < N; i++) {
      const { s, evs } = play(4, 5, 100 + i);
      expect(s.phase).toBe(PH.FINAL);
      goals += s.score[0] + s.score[1];
      shots += s.ts[0].shots + s.ts[1].shots;
      for (const k in evs) tot[k] = (tot[k] || 0) + evs[k];
      if (i < 4) console.log('score', s.score.join('-'), 'shots', s.ts[0].shots, s.ts[1].shots, 'hits', s.ts[0].hits, s.ts[1].hits, 'ta', s.ts[0].ta, s.ts[1].ta, 'pen', s.ts[0].pen, s.ts[1].pen);
    }
    for (const k in tot) tot[k] = +(tot[k] / N).toFixed(1);
    console.log('per game', JSON.stringify(tot));
    console.log('goals/game', goals / N, 'shots/game', shots / N, 'sh%', (goals / shots).toFixed(3));
    expect(goals / N).toBeGreaterThan(6);
    expect(goals / N).toBeLessThan(40);
  });
  it('better team usually wins', () => {
    let w = 0;
    for (let i = 0; i < 10; i++) {
      const { s } = play(9, 0, 7 + i);
      if (s.winner === 0) w++;
    }
    console.log('SYN beat RAT', w, '/10');
    expect(w).toBeGreaterThanOrEqual(7);
  });
  it('difficulty config builds', () => {
    expect(cfgForDifficulty(3, 120, false).lvl[1]).toBe(3);
    // and anywhere in between
    const a = cfgForDifficulty(1, 90, false), m = cfgForDifficulty(1.4, 90, false), z = cfgForDifficulty(2, 90, false);
    expect(m.lvl[1]).toBeCloseTo(1.4);
    expect(rung([1, 2, 4, 8], 1.5)).toBe(3);
    expect(rung([1, 2, 4, 8], 3)).toBe(8);
    expect(m.spdMul[1]).toBeGreaterThan(a.spdMul[1]);
    expect(m.spdMul[1]).toBeLessThan(z.spdMul[1]);
    expect(m.shotBias[0]).toBeLessThan(a.shotBias[0]);
    expect(m.shotBias[0]).toBeGreaterThan(z.shotBias[0]);
  });

  it('goes easier on a losing skid, but never as easy as the level below', () => {
    for (const d of [1, 2]) {
      const base = cfgForDifficulty(d, 120, false);
      const one = ease(cfgForDifficulty(d, 120, false), 1);
      const deep = ease(cfgForDifficulty(d, 120, false), 40);
      const below = cfgForDifficulty(d - 1, 120, false);
      expect(one).toEqual(base);
      expect(deep.spdMul[1]).toBeLessThan(base.spdMul[1]);
      expect(deep.spdMul[1]).toBeGreaterThan(below.spdMul[1]);
      expect(deep.shotBias[1]).toBeGreaterThan(below.shotBias[1]);
      expect(deep.checkBias[1]).toBeGreaterThan(below.checkBias[1]);
    }
  });
});
