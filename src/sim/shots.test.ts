// What a well-taken shot is worth, and how a long night ends.
import { describe, expect, it } from 'vitest';
import { TEAMS, starterCrew } from '../data/teams';
import { heart, lift, lvlOf } from './heart';
import { cfgForDifficulty, createState, setOwner, step } from './sim';
import { AIM_REACH, BM, GOAL_HALF, OUT, PH, PS, SNAP, noInput } from './types';
import { lookWhy, shotProb } from './util';

/** A man on his own with the ball, `x` feet up the floor and a bit to one side; everybody else is miles away. */
function alone(seed: number, x: number) {
  const s = createState(cfgForDifficulty(1, 60, true), [starterCrew(3), TEAMS[4]], seed);
  while (s.phase !== PH.PLAY) step(s, [noInput(), noInput()]);
  for (const p of s.P) {
    p.st = PS.FREE;
    p.vx = p.vy = 0;
    p.charge = p.aiCharge = 0;
    if (p.gk) continue;
    p.x = -40 - p.slot * 4;
    p.y = p.team ? 20 : -20;
  }
  const c = s.P[2];
  c.x = x;
  c.y = 9;
  setOwner(s, 2);
  s.ctrl[0] = 2;
  s.crossed = true;
  return s;
}

/** Wind up, let go once it's `at`, and say how many in a hundred go in. */
function rate(x: number, at: number, n = 260): number {
  let goals = 0;
  let shots = 0;
  for (let i = 0; i < n; i++) {
    const s = alone(100 + i * 7, x);
    for (let k = 0; k < 120 && s.ball.mode === BM.HELD; k++) step(s, [{ ...noInput(), b: s.P[2].charge < at }, noInput()]);
    if (s.ball.mode !== BM.SHOT || s.ball.from !== 2) continue;
    shots++;
    goals += +(s.ball.out === OUT.GOAL);
  }
  expect(shots).toBeGreaterThan(n * 0.9);
  return (100 * goals) / shots;
}

describe('off the goalie, or off the iron', () => {
  it('it is out in front of him, and for a moment it is anybody’s but his', () => {
    for (const out of [OUT.REBOUND, OUT.POST])
      for (let i = 0; i < 12; i++) {
        const s = alone(300 + i, 62);
        for (let k = 0; k < 120 && s.ball.mode === BM.HELD; k++) step(s, [{ ...noInput(), b: s.P[2].charge < 0.6 }, noInput()]);
        s.ball.out = out;
        while (s.ball.mode === BM.SHOT) step(s, [noInput(), noInput()]);
        expect(s.ball.mode).toBe(BM.LOOSE);
        const g = s.P[11];
        if (out === OUT.REBOUND) expect(Math.hypot(s.ball.x - 88, s.ball.y)).toBeGreaterThan(Math.hypot(g.x - 88, g.y));
        for (let k = 0; k < 30; k++) {
          step(s, [noInput(), noInput()]);
          expect(s.ball.owner).not.toBe(g.id);
        }
      }
  });
});

describe('a second go at it', () => {
  /** One lying loose, your man running at it till he's got it, and his thumb on SHOOT: when, in ticks from the start and from when he's had it (-1 before). */
  const scoop = (at: number, press: (k: number, had: number) => boolean) => {
    const s = alone(55, at - 7);
    s.P[2].y = 0;
    s.P[2].vx = 16;
    Object.assign(s.ball, { owner: -1, mode: BM.LOOSE, x: at, y: 0, z: 0.2, vx: 0, vy: 0, vz: 0, life: 0 });
    let got = -1;
    let poked = false;
    for (let k = 0; k < 80; k++) {
      if (s.ball.owner === 2 && got < 0) got = k;
      step(s, [{ ...noInput(), mx: got < 0 ? 1 : 0, b: press(k, got < 0 ? -1 : k - got) }, noInput()]);
      poked ||= s.P[2].st === PS.CHECK;
      const e = s.ev.find((q) => q.k === 'shot' || q.k === 'fake');
      if (e) return { what: e.k + (e.s || ''), after: got < 0 ? 0 : k - got, poked };
    }
    return { what: '', after: -1, poked };
  };
  it('SHOOT on the way to one that is loose in front of their net puts it straight back in', () => {
    const r = scoop(66, (k) => k < 4);
    expect(r.what).toContain('dug');
    expect(r.after).toBeLessThan(2);
    expect(r.poked).toBe(false);
  });
  it('a tap just after he has got it is a shot, and a while after it is a fake, same as ever', () => {
    expect(scoop(66, (_k, had) => had >= 10 && had < 12).what).toContain('dug');
    expect(scoop(66, (_k, had) => had >= 30 && had < 32).what).toContain('fake');
  });
  it('a good crew does the same to you, and a rookie one never', () => {
    const back = (diff: number) => {
      let n = 0;
      for (let i = 0; i < 24; i++) {
        const cfg = cfgForDifficulty(diff, 60, false);
        cfg.human = [true, false];
        const s = createState(cfg, [TEAMS[4], TEAMS[5]], 300 + i);
        while (s.phase !== PH.PLAY) step(s, [noInput(), noInput()]);
        for (const p of s.P) if (!p.gk) Object.assign(p, { x: 40, y: (p.id % 6) * 9 - 20, vx: 0, vy: 0 });
        Object.assign(s.P[8], { x: -60, y: 2, vx: -12, vy: 0 });
        Object.assign(s.ball, { owner: -1, mode: BM.LOOSE, x: -69, y: 2, z: 0.2, vx: 0, vy: 0, vz: 0, life: 0 });
        for (let k = 0, got = -1; k < 90 && (got < 0 || k - got < 3); k++) {
          step(s, [noInput(), noInput()]);
          if (s.ev.some((e) => e.k === 'pickup' && e.p === 8)) got = k;
          if (s.ev.some((e) => e.k === 'shot' && e.p === 8 && e.s?.includes(' dug'))) n++;
        }
      }
      return n;
    };
    expect(back(0)).toBe(0);
    expect(back(3)).toBeGreaterThan(8);
  });
  it('out by halfway SHOOT is a poke', () => {
    const r = scoop(20, (k) => k < 4);
    expect(r.poked).toBe(true);
    expect(r.what).toBe('');
  });
});

/** A pass across to a man in range, and SHOOT hit with `left` seconds of it to go (or that long after it's landed). What he
 *  let go, if anything, by the time the thumb's been up half a second. */
function fed(seed: number, left: number, hold = 0.05): string {
  const s = alone(seed, 50);
  s.P[2].y = -16;
  s.P[3].x = 66;
  s.P[3].y = 14;
  let t = 0;
  let down = -1;
  let out = '';
  let hit = -1;
  for (let k = 0; k < 150; k++) {
    const b = s.ball;
    if (b.mode === BM.PASS && down < 0 && b.eta - b.life <= left) down = t;
    if (b.owner === 3 && hit < 0) hit = t;
    if (down < 0 && hit >= 0 && t - hit >= -left) down = t;
    const i = noInput();
    // the pass goes to whoever the stick points at
    if (t < 0.1) [i.mx, i.my, i.a] = [0.47, 0.88, t > 0.03];
    i.b = down >= 0 && t - down < hold;
    step(s, [i, noInput()]);
    for (const e of s.ev) if (e.k === 'shot') out = e.s || '-';
    if (out) return out;
    t += 1 / 60;
  }
  return out;
}

describe('one-timers', () => {
  it('a tap as the pass lands is a snap, a hair late too, and one much too soon is nothing at all', () => {
    for (let i = 0; i < 6; i++) {
      expect(fed(40 + i, SNAP * 0.7), 'on time').toContain(' snap');
      expect(fed(40 + i, 0.03), 'at the last').toContain(' snap');
      expect(fed(40 + i, -0.05), 'a hair late').toContain(' snap');
      expect(fed(40 + i, SNAP + 0.12), 'too soon, and let go of').toBe('');
    }
  });

  it('SHOOT held down all the way is a plain one-timer', () => {
    const got = fed(41, SNAP + 0.2, 2);
    expect(got).toContain('qs');
    expect(got).not.toContain('snap');
  });
});

/** One of theirs winding up from in close with your man right on him, and CHECK hit with `left` seconds of it to go. */
function guarded(seed: number, left: number, near = 3, f: (s: ReturnType<typeof alone>) => void = () => {}) {
  const s = alone(seed, -60);
  const v = s.P[8];
  const c = s.P[2];
  [v.x, v.y, v.face] = [-66, 5, Math.PI];
  setOwner(s, 8);
  s.ctrl[0] = 2;
  v.charge = 0.3;
  v.aiCharge = 0.95;
  f(s);
  const said: string[] = [];
  for (let k = 0; k < 60; k++) {
    // (nobody else gets involved)
    for (const p of s.P) if (p !== v && p !== c && !p.gk) [p.x, p.y, p.vx, p.vy] = [40 + p.slot * 3, p.team ? 20 : -20, 0, 0];
    [c.x, c.y, c.vx, c.vy] = [v.x + near, v.y + near * 0.6, 0, 0];
    const to = (v.aiCharge - v.charge) * 0.8;
    step(s, [{ ...noInput(), b: s.ball.owner === 8 && v.charge > 0 && to <= left && to > left - 0.05 }, noInput()]);
    for (const e of s.ev) if (['lift', 'shot', 'strip', 'check'].includes(e.k)) said.push(e.k);
    if (said.includes('shot') || said.includes('lift')) break;
  }
  return { s, said };
}

describe('the lift', () => {
  it('a CHECK as he lets go puts a stick under his: no shot, and it’s up for grabs', () => {
    for (let i = 0; i < 12; i++) {
      const { s, said } = guarded(60 + i, 0.05 + (i % 4) * 0.045);
      expect(said, `${0.05 + (i % 4) * 0.045} s to go`).toEqual(['lift']);
      expect(s.ball.mode).toBe(BM.LOOSE);
      expect(s.P[8].st).toBe(PS.STAGGER);
      expect(s.ball.noPick).toBe(8);
    }
  });
  it('too soon is only a check, and from too far away it’s nothing', () => {
    for (let i = 0; i < 12; i++) {
      expect(guarded(60 + i, 0.42).said).not.toContain('lift');
      expect(guarded(60 + i, 0.12, 7).said).not.toContain('lift');
    }
  });
  it('nobody lifts one of a crew on a RAMPAGE', () => {
    for (let i = 0; i < 6; i++) expect(guarded(60 + i, 0.12, 3, (s) => ([s.rage[1], s.gritT[1]] = [1, 5])).said).not.toContain('lift');
  });
  it('the CPU never does it to you', () => {
    let lifts = 0;
    for (let i = 0; i < 4; i++) {
      const s = createState(cfgForDifficulty(3, 45, true), [starterCrew(3), TEAMS[8]], 70 + i);
      for (let k = 0; k < 9000 && s.phase !== PH.FINAL; k++) {
        const c = s.P[s.ctrl[0]];
        step(s, [{ ...noInput(), mx: 0.8, my: Math.sin(k / 40), b: s.ball.owner === c.id && k % 50 < 38 }, noInput()]);
        lifts += s.ev.filter((e) => e.k === 'lift' && e.t === 1).length;
      }
    }
    expect(lifts).toBe(0);
  });
});

describe('what’s wrong with a look', () => {
  const why = (f: (s: ReturnType<typeof alone>) => void, x = 74, ty = 0.8) => {
    const s = alone(9, x);
    s.P[2].y = 4;
    s.P[11].x = 84;
    s.P[11].y = -1.6;
    f(s);
    return lookWhy(s, s.P[2], ty * GOAL_HALF * AIM_REACH);
  };
  it('says so', () => {
    expect(why(() => {})).toBe('');
    expect(why(() => {}, 48)).toBe('far');
    expect(why((s) => (s.P[2].y = 24), 82)).toBe('angle');
    expect(why((s) => ([s.P[6].x, s.P[6].y] = [74, 7]))).toBe('man');
    expect(why((s) => ([s.P[6].x, s.P[6].y] = [81, 1.4]))).toBe('lane');
    expect(why((s) => (s.P[11].y = 2.6))).toBe('goalie');
  });
});

describe('well behind', () => {
  const at = (a: number, b: number) => {
    const s = alone(3, 60);
    s.score = [a, b];
    return s;
  };
  it('they dig in, and nobody else does anything different', () => {
    expect(heart(at(3, 3), 0)).toBe(0);
    expect(heart(at(3, 4), 0)).toBe(0);
    expect(heart(at(0, 3), 0)).toBe(0.5);
    expect(heart(at(0, 9), 0)).toBe(1);
    expect(heart(at(9, 0), 0)).toBe(0);
    // a CPU crew eases off when it's running away with it, and comes at you when it isn't
    expect(lift(at(0, 6), 1)).toBeLessThan(0);
    expect(lift(at(6, 0), 1)).toBeGreaterThan(0);
    expect(lvlOf(at(0, 6), 1)).toBeLessThan(lvlOf(at(0, 0), 1));
    expect(lvlOf(at(6, 0), 1)).toBeGreaterThan(lvlOf(at(0, 0), 1));
    // your own mates are as good as they are
    expect(lvlOf(at(0, 6), 0)).toBe(lvlOf(at(0, 0), 0));
  });
  it('not in overtime sums, shootouts or anywhere it’s been turned off', () => {
    const s = at(0, 6);
    s.cfg.heart = false;
    expect(heart(s, 0)).toBe(0);
    expect(lift(s, 1)).toBe(0);
    s.cfg.heart = true;
    s.cfg.human = [true, true];
    expect(heart(s, 0)).toBe(1);
    expect(lift(s, 1)).toBe(0);
  });
});

describe('shots', () => {
  it('let go in the green from in close, it ought to go in', () => {
    const good = rate(74, 0.86);
    const early = rate(74, 0.5);
    expect(good).toBeGreaterThan(55);
    expect(good - early).toBeGreaterThan(18);
    // from way out the green's worth having, but it's no cheat code
    expect(rate(46, 0.86)).toBeLessThan(35);
  });

  it('gets easier to end it the longer overtime goes on', () => {
    const s = alone(5, 66);
    const p = s.P[2];
    const at = (q: number) => {
      s.q = q;
      return shotProb(s, p, 0.7, 2, false);
    };
    expect(at(5)).toBeCloseTo(at(4), 1);
    expect(at(6)).toBeGreaterThan(at(5) + 0.02);
    expect(at(8)).toBeGreaterThan(at(6));
    expect(at(30)).toBeLessThan(0.94);
  });
});
