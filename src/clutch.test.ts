import { describe, expect, it } from 'vitest';
import { CHAPTERS, MOMENTS, clutchPay, judge, starCount } from './clutch';
import { TEAMS, starterCrew } from './data/teams';
import { cfgForDifficulty, createState, stageMoment, step } from './sim/sim';
import { BM, PH, PS, noInput } from './sim/types';

function staged(id: string, seed = 5) {
  const m = MOMENTS.find((x) => x.id === id)!;
  const cfg = cfgForDifficulty(m.hard ?? m.diff, 120, !!m.street || !!m.three);
  if (m.three) cfg.three = true;
  const s = createState(cfg, [starterCrew(seed), TEAMS.find((t) => t.id === m.opp)!], seed);
  stageMoment(s, m.stage);
  return { m, s };
}

describe('clutch moments', () => {
  it('every moment is real: a crew, a floor, sane numbers, two star goals', () => {
    expect(MOMENTS.length).toBe(18);
    expect(new Set(MOMENTS.map((m) => m.id)).size).toBe(18);
    for (const m of MOMENTS) {
      expect(TEAMS.some((t) => t.id === m.opp)).toBe(true);
      expect(m.stage.clock).toBeGreaterThan(0);
      expect(m.stars.length).toBe(2);
    }
    expect(CHAPTERS[0].need).toBe(0);
  });

  it('stages the situation: clock, score, the box and who has the ball', () => {
    const { s } = staged('kill');
    expect(s.q).toBe(4);
    expect(s.clock).toBe(30);
    expect(s.score).toEqual([6, 5]);
    expect(s.P.filter((p) => p.team === 0 && p.st === PS.BOX).length).toBe(1);
    expect(s.P[s.ball.owner].team).toBe(1);
    // and off it goes: two seconds on there's still a game to save, whichever way they come at you (bar the odd quick one)
    let on = 0;
    for (let k = 0; k < 10; k++) {
      const g = staged('kill', 5 + k).s;
      for (let i = 0; i < 120; i++) step(g, [noInput(), noInput()]);
      if (g.phase === PH.PLAY) on++;
    }
    expect(on).toBeGreaterThan(7);

    const tie = staged('tie').s;
    expect(tie.P[tie.ball.owner].team).toBe(0);
    expect(tie.crossed).toBe(true);

    const draw = staged('draw').s;
    expect(draw.phase).toBe(PH.FACEOFF);

    // a full bar to start with, or a RAMPAGE waiting to go: and it's yours, not theirs
    expect(staged('last').s.grit).toEqual([1, 0]);
    expect(staged('drill').s.grit).toEqual([2, 0]);
    expect(tie.grit).toEqual([0, 0]);

    const ps = staged('ice').s;
    expect(ps.ps?.p).toBeGreaterThanOrEqual(0);
    for (let i = 0; i < 120; i++) step(ps, [noInput(), noInput()]);
    expect(ps.ps?.live).toBe(true);
    expect(ps.ball.mode === BM.HELD || ps.ball.mode === BM.SHOT).toBe(true);
  });

  it('calls it: a goal wins a score moment, the horn ends a hold, stars read the game', () => {
    const { m, s } = staged('tie');
    const j = judge(m);
    expect(j.see(s, [])).toBeNull();
    s.clock = 30;
    s.score[0] = 4;
    s.ball.y = 3;
    s.ball.z = 4.6;
    const v = j.see(s, [{ k: 'goal', t: 0, p: 1, p2: 2 }])!;
    expect(v.won).toBe(true);
    expect(v.stars).toEqual([true, true, true]); // inside 20 s, top corner
    expect(j.see(s, [{ k: 'goal', t: 1 }])).toBe(v); // decided stays decided

    const k = staged('kill');
    const jk = judge(k.m);
    k.s.ts[0].hits = 2;
    expect(jk.see(k.s, [{ k: 'horn', v: 4 }])!.stars).toEqual([true, true, false]);
    const k2 = staged('kill');
    expect(judge(k2.m).see(k2.s, [{ k: 'goal', t: 1 }])!.won).toBe(false);

    const w = staged('door');
    w.s.score = [4, 4];
    expect(judge(w.m).see(w.s, [{ k: 'horn', v: 4 }])!.why).toBe('ONLY A TIE');
  });

  it('pays for new stars only', () => {
    expect(clutchPay(0, 3)).toEqual({ cash: 120, xp: 55, gain: 3 });
    expect(clutchPay(2, 1).cash).toBe(0);
    expect(starCount({ a: 3, b: 1 })).toBe(4);
  });
});
