import { describe, expect, it } from 'vitest';
import { TEAMS } from './data/teams';
import { DAY_PAY, EXTRA, GOAL_PTS, GO_PAY, LOOKS, MEDALS, MORE, type Note, Rapid, STEPS, STEP_TIME, TIME, bankRapid, medalsFor, noRapid, todaysSet } from './rapid';
import { cfgForDifficulty, createState, step } from './sim/sim';
import { BM, DT, GOAL_X, HL, HW, PH, PS, type S, noInput } from './sim/types';

const deal = (seed = 11, n = 0) => {
  const cfg = cfgForDifficulty(1, 60, true);
  const R = new Rapid(seed, [TEAMS[0], TEAMS[1]], 2, true);
  R.n = n;
  cfg.rapid = R;
  const s = createState(cfg, [TEAMS[0], TEAMS[1]], 5);
  R.start(s);
  return { R, s };
};
const tick = (R: Rapid, s: S, i = noInput()) => {
  step(s, [i, noInput()]);
  return R.see(s).slice();
};
/** Pretend it went in off a stick. */
const score = (R: Rapid, s: S, how = '') => {
  s.ev.length = 0;
  s.ev.push({ k: 'shot', p: 2, t: 0, s: how }, { k: 'goal', p: 2, t: 0 });
  s.ball.ty = 0;
  s.ball.tz = 1;
  return R.see(s).slice();
};
/** On to the next one. */
const on = (R: Rapid, s: S) => {
  const n = R.cuts;
  for (let i = 0; i < 200 && R.cuts === n && !R.over; i++) {
    s.ev.length = 0;
    R.see(s);
  }
};

describe('rapid fire', () => {
  it('starts on a breakaway, whoever you are', () => {
    for (let k = 1; k < 30; k++) {
      const { R, s } = deal(k * 977);
      expect(R.look.id).toBe('break');
      expect(s.ball.owner).toBe(2);
      expect(s.ctrl[0]).toBe(2);
      expect(Math.hypot(s.ball.x - s.P[2].x, s.ball.y - s.P[2].y)).toBeLessThan(2);
      expect(R.t).toBe(TIME);
    }
  });

  it('deals the same chances to everybody with the same number', () => {
    const list = (play: number) => {
      const { R, s } = deal(424242);
      const out: string[] = [];
      for (let k = 0; k < 26; k++) {
        out.push(R.look.id + (R.gold ? '*' : '') + s.P.filter((p) => p.st !== PS.BOX).map((p) => p.x.toFixed(2) + p.y.toFixed(2)).join());
        // some put them away, some let them go
        for (let i = 0; i < play * k; i++) if (tick(R, s).length && R.cuts > k + 1) break;
        if (R.cuts === k + 1) {
          score(R, s);
          on(R, s);
        }
        R.t = 40;
      }
      return out;
    };
    expect(list(0)).toEqual(list(3));
  });

  it('lays every chance out on the floor, sensibly', () => {
    for (const l of LOOKS)
      for (const n of [l.from + 1, 20, 40])
        for (let k = 1; k < 5; k++) {
          const cfg = cfgForDifficulty(1, 60, true);
          const R = new Rapid(k * 31, [TEAMS[0], TEAMS[1]], 4, false);
          (R as unknown as { draw: () => unknown }).draw = () => l;
          R.n = n;
          cfg.rapid = R;
          const s = createState(cfg, [TEAMS[0], TEAMS[1]], 5);
          R.start(s);
          const men = s.P.filter((p) => p.st !== PS.BOX);
          expect(men.some((p) => p.id === 4)).toBe(true);
          expect(men.some((p) => p.id === 11)).toBe(true);
          for (const p of men) {
            expect(Math.abs(p.x)).toBeLessThan(HL);
            expect(Math.abs(p.y)).toBeLessThan(HW);
            for (const q of men) if (q.id > p.id) expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(2);
          }
          expect(s.ball.mode).toBe(l.id === 'reb' ? BM.LOOSE : BM.HELD);
          // nobody touching anything: it runs its course and there's another one
          let end = -1;
          for (let i = 0; i < 60 * 12 && end < 0; i++) if (tick(R, s).some((q) => q.k === 'miss' || q.k === 'goal')) end = i;
          expect(end).toBeGreaterThan(20);
          expect(end * DT).toBeLessThan(l.len + 3);
        }
  });

  it('pays more for goals on the trot, and gives you time for them', () => {
    const { R, s } = deal();
    const got: Note[][] = [];
    for (let k = 0; k < 12; k++) {
      got.push(score(R, s));
      on(R, s);
      R.gold = false;
    }
    const goals = got.map((q) => q.find((n) => n.k === 'goal') as Extract<Note, { k: 'goal' }>);
    expect(goals.map((g) => g.mult)).toEqual([1, 2, 2, 3, 3, 3, 4, 4, 4, 4, 5, 5]);
    expect(got.filter((q) => q.some((n) => n.k === 'up')).length).toBe(STEPS.length - 1);
    expect(goals[0].v).toBeGreaterThanOrEqual(GOAL_PTS);
    expect(R.row).toBe(12);
    expect(R.best).toBe(12);
    // time stops for the goals, and four steps put some back
    expect(R.t).toBeGreaterThan(TIME + STEP_TIME * 4 - 1.5);
    expect(R.score).toBe(goals.reduce((n, g) => n + g.v, 0));
  });

  it('counts the flash and the gold ball', () => {
    const { R, s } = deal();
    R.gold = false;
    let [g] = score(R, s, 'qs air') as Extract<Note, { k: 'goal' }>[];
    expect(g.tags.map((t) => t[0])).toContain('ALLEY-OOP');
    expect(g.v).toBe((GOAL_PTS + EXTRA.oop) * g.mult);
    on(R, s);
    R.gold = true;
    [g] = score(R, s, 'perfect') as Extract<Note, { k: 'goal' }>[];
    expect(g.v % 2).toBe(0);
    expect(g.gold).toBe(true);
  });

  it('puts it back to ×1 when they get it', () => {
    const { R, s } = deal();
    for (let k = 0; k < 4; k++) {
      score(R, s);
      on(R, s);
    }
    expect(R.mult).toBe(3);
    s.ev.length = 0;
    s.ball.owner = 11;
    const [m] = R.see(s) as Extract<Note, { k: 'miss' }>[];
    expect(m.k).toBe('miss');
    expect(m.lost).toBe(3);
    expect(R.mult).toBe(1);
    expect(R.best).toBe(4);
  });

  it('lets a chance that is still on when the clock goes be finished, for double', () => {
    const { R, s } = deal();
    R.t = 0.05;
    const seen: string[] = [];
    for (let i = 0; i < 10; i++) for (const n of tick(R, s)) seen.push(n.k);
    expect(seen).toContain('last');
    expect(R.over).toBe(false);
    R.gold = false;
    const g = score(R, s).find((n) => n.k === 'goal') as Extract<Note, { k: 'goal' }>;
    expect(g.last).toBe(true);
    expect(g.v).toBeGreaterThanOrEqual(GOAL_PTS * 2);
    on(R, s);
    expect(R.over).toBe(true);
    const was = R.score;
    R.extend(s);
    expect(R.over).toBe(false);
    expect(R.t).toBe(MORE);
    expect(R.score).toBe(was);
  });

  it('never leaves its minute hanging, and never lets the game carry on round it', () => {
    for (let k = 1; k < 7; k++) {
      const { R, s } = deal(k * 5309);
      let secs = 0;
      while (!R.over && secs < 400) {
        // somebody mashing it
        const i = noInput();
        i.mx = 1;
        i.spr = true;
        i.b = (Math.floor(secs * 60) + k) % 50 < 34;
        i.ay = k % 2 ? 0.9 : -0.9;
        tick(R, s, i);
        secs += DT;
        expect([PH.PLAY, PH.GOAL]).toContain(s.phase);
        expect(Number.isFinite(s.ball.x)).toBe(true);
      }
      expect(R.over).toBe(true);
      expect(secs).toBeGreaterThan(TIME);
      expect(secs).toBeLessThan(TIME * 2.5);
      expect(R.n).toBeGreaterThan(15);
      for (const p of s.P) if (p.st !== PS.BOX) expect(Math.abs(p.x)).toBeLessThan(HL + 1);
    }
  });

  it('pays a medal once, and today’s once a day', () => {
    expect(medalsFor(0)).toBe(0);
    expect(MEDALS.map((m) => medalsFor(m.at))).toEqual([1, 2, 3, 4]);
    const q = noRapid();
    const go = (score: number, day = '', paid: { m: number } | null = null) => bankRapid(q, { score, best: 3, top: 400, known: ['break'], paid }, day);
    const sum = (l: [string, number][]) => l.reduce((n, x) => n + x[1], 0);
    let r = go(MEDALS[1].at);
    expect(sum(r.lines)).toBe(GO_PAY[2] + MEDALS[0].pay + MEDALS[1].pay);
    expect(r.first).toBe(2);
    r = go(MEDALS[1].at);
    expect(sum(r.lines)).toBe(GO_PAY[2]);
    r = go(MEDALS[0].at, 'a');
    expect(sum(r.lines)).toBe(GO_PAY[1] + DAY_PAY[0]);
    r = go(MEDALS[1].at, 'a');
    expect(sum(r.lines)).toBe(GO_PAY[2] + DAY_PAY[1]);
    r = go(MEDALS[1].at, 'a');
    expect(sum(r.lines)).toBe(GO_PAY[2]);
    expect(q.dbest).toBe(MEDALS[1].at);
    r = go(MEDALS[0].at, 'b');
    expect(sum(r.lines)).toBe(GO_PAY[1] + DAY_PAY[0]);
    expect(q.dbest).toBe(MEDALS[0].at);
    // the same go with more time put on it: only what it's gone up by
    const n = q.n;
    r = go(MEDALS[1].at, '', { m: 1 });
    expect(sum(r.lines)).toBe(GO_PAY[2] - GO_PAY[1]);
    expect(q.n).toBe(n);
    expect(q.best).toBe(MEDALS[1].at);
    expect(q.known).toEqual(['break']);
  });

  it('shoots around with no clock on it: harder as you bury them, easier when you miss, and nothing to win', () => {
    const cfg = cfgForDifficulty(1, 60, true);
    const R = new Rapid(77, [TEAMS[0], TEAMS[1]], 2, true, [], true);
    cfg.rapid = R;
    const s = createState(cfg, [TEAMS[0], TEAMS[1]], 5);
    R.start(s);
    const h0 = R.hard;
    expect(R.len).toBe(R.look.len * 1.5);
    for (let k = 1; k <= 9; k++) {
      score(R, s);
      expect(R.gold).toBe(false);
      expect(R.row).toBe(k);
      on(R, s);
    }
    expect(R.hard).toBeGreaterThan(h0 + 0.5);
    // nobody touches it for five minutes: he misses a few, and it's still going
    for (let i = 0; i < 18000; i++) tick(R, s);
    expect(R.over).toBe(false);
    expect(R.last).toBe(false);
    expect(R.t).toBe(TIME);
    expect(R.row).toBe(0);
    expect(R.hard).toBe(0);
    expect(R.best).toBe(9);
    expect(R.n).toBeGreaterThan(20);
  });

  it('has a set for every day', () => {
    expect(todaysSet('2026-12-24')).toBe(todaysSet('2026-12-24'));
    expect(todaysSet('2026-12-24')).not.toBe(todaysSet('2026-12-25'));
    expect(todaysSet('2026-12-24')).toBeGreaterThan(0);
    expect(GOAL_X).toBeLessThan(HL);
  });
});
