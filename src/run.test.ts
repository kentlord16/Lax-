import { describe, expect, it } from 'vitest';
import { PERKS, Run, bankGame, cfgForRun, daySeed, draftFor, foeFor, modsFor, newRun, newlyOpen, redraw, runSquares, takePerk } from './run';
import { NOMODS } from './sim/mods';
import { TEAMS, starterCrew } from './data/teams';
import { createState, step } from './sim/sim';
import { PH, noInput } from './sim/types';

const at = (n: number, seed = 5): Run => ({ ...newRun(seed), n });

describe('winner stays', () => {
  it('meets the same crews on the same seed, and never the same crew twice running', () => {
    for (let s = 1; s < 40; s++) {
      let prev = '';
      for (let n = 0; n < 16; n++) {
        const f = foeFor(at(n, s));
        expect(f).toEqual(foeFor(at(n, s)));
        expect(TEAMS.some((t) => t.id === f.team)).toBe(true);
        expect(f.team).not.toBe(prev);
        prev = f.team;
      }
    }
  });
  it('gets harder: difficulty never drops and kings turn up every fifth game', () => {
    let d = 0;
    for (let n = 0; n < 20; n++) {
      const f = foeFor(at(n));
      expect(f.diff).toBeGreaterThanOrEqual(d);
      d = f.diff;
      expect(f.king).toBe((n + 1) % 5 === 0);
    }
    expect(d).toBe(3);
  });
  it('drafts three different perks and respects what is unlocked and maxed', () => {
    for (let s = 1; s < 60; s++) {
      const r = at(1, s);
      r.perks = { legs: 3, heater: 2 };
      const o = draftFor(r, 0);
      expect(new Set(o.map((p) => p.id)).size).toBe(3);
      expect(o.every((p) => p.need === 0 && p.id !== 'legs')).toBe(true);
    }
  });
  it('always offers a legendary after a king', () => {
    for (let s = 1; s < 30; s++) expect(draftFor(at(5, s), 0)[0].rar).toBe(2);
  });
  it('a redraw changes the offer and runs out', () => {
    const r = at(2);
    const a = draftFor(r, 5).map((p) => p.id).join();
    expect(redraw(r)).toBe(true);
    expect(draftFor(r, 5).map((p) => p.id).join()).not.toBe(a);
    expect(redraw(r)).toBe(false);
  });
  it('stacks perks into the numbers the sim reads', () => {
    expect(modsFor({})).toEqual(NOMODS);
    const m = modsFor({ legs: 2, pads: 3, downtown: 1 });
    expect(m.spd).toBeCloseTo(1.04 * 1.04);
    expect(m.gk).toBeCloseTo(0.12);
    expect(m.deep).toBe(1);
  });
  it('ends on a loss, unless there is a penny in the pocket', () => {
    const r = newRun(3);
    expect(bankGame(r, 5, 2)).toBe('on');
    expect(r.draft).toBe(true);
    takePerk(r, 'penny');
    expect(bankGame(r, 1, 5)).toBe('saved');
    expect(r.perks.penny).toBeUndefined();
    expect(bankGame(r, 4, 5)).toBe('down');
    expect(r.n).toBe(1);
    expect(runSquares(r)).toBe('🟩🟥🟥');
  });
  it('opens perks at new bests and ids are unique', () => {
    expect(newlyOpen(0, 3).length).toBeGreaterThan(2);
    expect(newlyOpen(3, 3)).toEqual([]);
    expect(new Set(PERKS.map((p) => p.id)).size).toBe(PERKS.length);
  });
  it('gives everyone the same daily', () => {
    expect(daySeed('2026-12-22')).toBe(daySeed('2026-12-22'));
    expect(daySeed('2026-12-22')).not.toBe(daySeed('2026-12-23'));
  });
});

describe('perks on the floor', () => {
  const play = (perks: Record<string, number>, foe: Record<string, number> = {}, twist = '', n = 0) => {
    const r = at(n);
    r.perks = perks;
    const f = { ...foeFor(r), perks: foe, twist: twist as never };
    const c = cfgForRun(r, f);
    c.human = [false, false];
    return createState(c, [starterCrew(1), TEAMS[0]], 77);
  };
  const go = (s: ReturnType<typeof play>, ticks: number, see?: (k: string, s?: string) => void) => {
    for (let i = 0; i < ticks && s.phase !== PH.FINAL; i++) {
      step(s, [noInput(), noInput()]);
      for (const e of s.ev) see?.(e.k, e.s);
    }
  };
  it('plays one period, first to five', () => {
    const s = play({});
    expect(s.q).toBe(4);
    s.score = [4, 0];
    go(s, 60 * 400);
    expect(s.phase).toBe(PH.FINAL);
    expect(Math.max(...s.score)).toBeGreaterThanOrEqual(4);
    expect(s.winner).toBe(s.score[0] > s.score[1] ? 0 : 1);
  });
  it('HEAD START, HOT START and the house rules set the opening picture', () => {
    const s = play({ headstart: 1, hotstart: 1 }, {}, 'gold');
    expect(s.score).toEqual([1, 0]);
    expect(s.grit).toEqual([1, 0]);
    expect(s.gold).toBe(true);
    expect(play({}, {}, 'heat').grit).toEqual([1, 1]);
  });
  it('BRICKED UP stops two sure goals and no more', () => {
    // (it comes to about one a game, and some nights he's never beaten: enough of them for luck not to matter)
    let n = 0;
    for (let k = 0; k < 14; k++) {
      const s = play({ bricked: 1 }, { heater: 3 });
      s.seed = 100 + k;
      s.cfg.lvl = [0, 3];
      s.cfg.first = 99;
      let m = 0;
      go(s, 60 * 240, (e, id) => {
        if (e === 'perk' && id === 'bricked') m++;
        // nothing gets past him until both are spent
        if (e === 'goal' && s.ball.fromTeam === 1) expect(s.fr[0]).toBe(2);
      });
      expect(m).toBeLessThanOrEqual(2);
      n += m;
    }
    expect(n).toBeGreaterThan(8);
  });
  it('perks make a side better', () => {
    const margin = (a: Record<string, number>, b: Record<string, number>) => {
      let d = 0;
      for (let k = 0; k < 14; k++) {
        const s = play(a, b, '', 3);
        s.cfg.lvl = [2, 2];
        s.cfg.first = 99;
        s.cfg.qLen = s.clock = 160;
        s.seed = 500 + k;
        go(s, 60 * 420);
        d += s.score[0] - s.score[1];
      }
      return d / 14;
    };
    const kit = { legs: 2, heater: 2, pads: 2, heavy: 1, snowball: 1 };
    expect(margin(kit, {})).toBeGreaterThan(margin({}, kit) + 2);
  });
});
