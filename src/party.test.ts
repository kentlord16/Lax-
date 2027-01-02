import { describe, expect, it } from 'vitest';
import { TEAMS } from './data/teams';
import { BIG, PARTY_CUTS, SMALL, TRACK, cfgForParty, dayNum, guestFor, nextCut, nightFor, partyFirst, partyTick, untilMidnight } from './party';
import { dayKey } from './league';
import { createState, step } from './sim/sim';
import { leapAir, leapReach } from './sim/air';
import { BM, PH, PS, S, noInput } from './sim/types';

const days = (n: number, from = Date.UTC(2026, 11, 1)) => Array.from({ length: n }, (_, i) => new Date(from + i * 86400000).toISOString().slice(0, 10));
const plain = { id: '-', name: '', d: '', say: '', tip: '', color: '', house: {} };

/** A whole game, computer against computer, looking in on every tick. */
function game(big: string, small: string, seed: number, see: (s: S) => void) {
  const nt = { day: '2026-12-22', arena: 0, big: BIG.find((r) => r.id === big) || plain, small: SMALL.find((r) => r.id === small) || plain };
  const cfg = cfgForParty(nt, 2);
  cfg.human = [false, false];
  const s = createState(cfg, [TEAMS[2], TEAMS[5]], seed);
  let n = 0;
  while (s.phase !== PH.FINAL && n++ < 60000) {
    step(s, [noInput(), noInput()]);
    see(s);
  }
  expect(s.phase).toBe(PH.FINAL);
  expect(s.winner).toBeGreaterThanOrEqual(0);
  return s;
}

describe('day keys', () => {
  it('reads the store\'s unpadded keys the same as padded ones', () => {
    expect(dayNum('2027-1-5')).toBe(dayNum('2027-01-05'));
    expect(dayNum('2027-1-6')).toBe(dayNum('2026-12-31') + 6);
  });
});

describe('block party', () => {
  it('has the same rules for everyone all day, and never the same headliner two days running', () => {
    const ds = days(400);
    const seen = new Set<string>();
    let prev = '';
    for (const d of ds) {
      const a = nightFor(d);
      expect(a).toEqual(nightFor(d));
      expect(a.big.id).not.toBe(prev);
      expect(a.big.not || []).not.toContain(a.small.id);
      expect(a.arena).toBeGreaterThanOrEqual(0);
      expect(a.arena).toBeLessThan(6);
      prev = a.big.id;
      seen.add(a.big.id + a.small.id);
    }
    expect(seen.size).toBeGreaterThan(40);
    // every headliner comes round at least once in any 16 days
    for (let i = 0; i + 16 < 200; i += 5) expect(new Set(ds.slice(i, i + 16).map((d) => nightFor(d).big.id)).size).toBe(BIG.length);
  });

  it('starts a clean sheet each day and keeps the lifetime count', () => {
    const p = partyTick({ day: '2026-12-21', w: 4, l: 2, best: 6, wins: 11, nights: 3 }, '2026-12-22');
    expect(p).toEqual({ day: '2026-12-22', w: 0, l: 0, best: 0, log: '', wins: 11, nights: 3 });
    expect(partyTick(p, '2026-12-22')).toBe(p);
    expect(TRACK.map((t) => t.n)).toEqual([1, 3, 5]);
    expect(nextCut(0)!.n).toBe(PARTY_CUTS[0].n);
    expect(nextCut(99)).toBeUndefined();
    const u = untilMidnight(new Date(2026, 11, 22, 23, 59, 0));
    expect(u).toBe(60000);
    expect(dayNum(dayKey(new Date(2026, 11, 23))) - dayNum(dayKey(new Date(2026, 11, 22)))).toBe(1);
  });

  it('brings a different crew every game and better ones as you win', () => {
    let p = partyTick(undefined, '2026-12-22');
    let last = '';
    const diffs: number[] = [];
    for (let i = 0; i < 12; i++) {
      const g = guestFor(p, 50);
      expect(g.team).not.toBe(last);
      expect(TEAMS.some((t) => t.id === g.team)).toBe(true);
      last = g.team;
      diffs.push(g.diff);
      p = { ...p, w: p.w + 1 };
    }
    expect(diffs[0]).toBe(1);
    expect(diffs[11]).toBe(3);
    expect(guestFor(partyTick(undefined, '2026-12-22'), 2).diff).toBe(0);
  });

  it('plays every rule to the end without losing a man or the ball', () => {
    for (const [k, b] of BIG.entries()) {
      const sm = SMALL.filter((x) => !b.not?.includes(x.id))[k % 6];
      game(b.id, sm.id, 40 + k, (s) => {
        for (const p of s.P) {
          if (!Number.isFinite(p.x + p.y + p.vx + p.vy)) throw new Error(b.id + ' lost a man');
          if (p.st !== PS.BOX && (Math.abs(p.x) > 102 || Math.abs(p.y) > 45)) throw new Error(b.id + ' put a man through the boards');
        }
        if (!Number.isFinite(s.ball.x + s.ball.y + s.ball.z)) throw new Error(b.id + ' lost the ball');
      });
    }
  }, 60000);

  it('HOT POTATO: goes off in somebody’s hands, puts him down and spits the ball out', () => {
    let booms = 0;
    let gk = 0;
    for (let k = 0; k < 4; k++)
      game('potato', '', 70 + k, (s) => {
        if (s.fuse) expect(s.fuse.t).toBeLessThanOrEqual(6);
        for (const e of s.ev)
          if (e.k === 'boom') {
            booms++;
            if (e.v) gk++;
            if (e.p! >= 0) expect(s.P[e.p!].st).toBe(PS.DOWN);
            expect(s.ball.mode).toBe(BM.LOOSE);
            expect(s.fuse).toBeNull();
          }
      });
    expect(booms).toBeGreaterThan(4);
    expect(gk).toBeGreaterThan(0);
  }, 30000);

  it('BUMPER CARS: every hit takes him off his feet', () => {
    let hits = 0;
    let fly = 0;
    // (a handful of hits a game)
    for (const seed of [5, 6, 7, 8])
      game('bump', '', seed, (s) => {
        for (const e of s.ev)
          if (e.k === 'hit') {
            hits++;
            if ((e.v || 0) > 1) fly++;
          }
      });
    expect(hits).toBeGreaterThan(12);
    expect(fly / hits).toBeGreaterThan(0.7);
  }, 20000);

  it('MOON BOOTS: dives start further out and hang longer; GOLD RUSH counts two and goes to ten', () => {
    const nt = { day: 'x', arena: 0, big: BIG.find((r) => r.id === 'moon')!, small: SMALL.find((r) => r.id === 'gold')! };
    const s = createState(cfgForParty(nt, 1), [TEAMS[0], TEAMS[1]], 3);
    expect(leapReach(s)).toBeGreaterThan(28);
    expect(leapAir(s)).toBeGreaterThan(1.3);
    expect(partyFirst(nt)).toBe(10);
    let air = 0;
    const e = game('moon', 'gold', 9, (q) => {
      for (const v of q.ev) if (v.k === 'leap') air = Math.max(air, q.P[v.p!].stT);
    });
    expect(air).toBeGreaterThan(1);
    expect(e.score[0] % 2).toBe(0);
    expect(e.score[1] % 2).toBe(0);
  }, 20000);

  it('leaves an ordinary game exactly as it was', () => {
    const cfg = cfgForParty({ day: 'x', arena: 0, big: plain, small: plain }, 1);
    expect(cfg.house).toEqual({});
    const s = createState(cfg, [TEAMS[0], TEAMS[1]], 3);
    expect(leapReach(s)).toBeCloseTo(17.75);
    expect(leapAir(s)).toBe(1);
  });
});
