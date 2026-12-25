// JUST YOU: one man, all game.
import { describe, expect, it } from 'vitest';
import { TEAMS, starterCrew } from '../data/teams';
import { Grade, LETTERS, gradeAt, letter } from '../grade';
import { cfgForDifficulty, createState, setOwner, step } from './sim';
import { BM, type Input, PH, PS, type S, noInput } from './types';
import { dist, lone } from './util';

function game(seed = 5, one = 2, street = true): S {
  const cfg = cfgForDifficulty(1, 60, street);
  cfg.one = one;
  return createState(cfg, [starterCrew(3), TEAMS[4]], seed);
}
/** Past the draw and into play, with nobody touching anything. */
function live(seed = 5, one = 2): S {
  const s = game(seed, one);
  while (s.phase !== PH.PLAY) step(s, [noInput(), noInput()]);
  return s;
}
const press = (o: Partial<Input>): [Input, Input] => [{ ...noInput(), ...o }, noInput()];
/** Ours, and settled in their end: `who` has it, up top. */
function set(s: S, who: number) {
  s.ps = null;
  s.phase = PH.PLAY;
  for (const p of s.P) {
    p.st = PS.FREE;
    p.vx = p.vy = 0;
    p.charge = p.aiCharge = 0;
    if (p.gk) continue;
    const a = (p.slot / 5) * 6.28;
    p.x = 52 + Math.cos(a) * 16 + (p.team ? 7 : 0);
    p.y = Math.sin(a) * 22;
  }
  const c = s.P[who];
  c.x = 44;
  c.y = 0;
  setOwner(s, who);
  s.crossed = true;
}

describe('just you', () => {
  it('only ever runs the one man, and he takes the draws', () => {
    const s = game(11, 3, false);
    let r = 7;
    const rnd = () => (r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 4294967296;
    let I = noInput();
    let draws = 0;
    let mates = 0;
    for (let n = 0; n < 24000 && s.phase !== PH.FINAL; n++) {
      if (n % 11 === 0) I = { ...noInput(), mx: rnd() * 2 - 1, my: rnd() * 2 - 1, a: rnd() < 0.2, b: rnd() < 0.3, c: rnd() < 0.2 };
      step(s, [I, noInput()]);
      if (lone(s, 0) >= 0 && s.phase !== PH.GOAL) expect(s.ctrl[0]).toBe(3);
      if (s.phase === PH.FACEOFF && s.P[3].st !== PS.BOX) {
        draws++;
        expect(Math.hypot(s.P[3].x, s.P[3].y)).toBeLessThan(4);
      }
      if (s.ball.owner >= 0 && s.ball.owner < 5 && s.ball.owner !== 3) mates++;
    }
    expect(draws).toBeGreaterThan(100);
    // and the others get on with it when they have it
    expect(mates).toBeGreaterThan(150);
  });

  it('PASS asks for it, and it comes', () => {
    const s = live();
    set(s, 0);
    s.P[2].x = 60;
    s.P[2].y = 20;
    step(s, press({ a: true }));
    let got = false;
    for (let i = 0; i < 90 && !got; i++) {
      step(s, press({}));
      got = s.ball.owner === 2 || (s.ball.mode === BM.PASS && s.ball.tgt === 2);
    }
    expect(got).toBe(true);
    expect(s.ctrl[0]).toBe(2);
  });

  it('asks for a man on defence, then for help with him', () => {
    const s = live();
    set(s, 0);
    // theirs now
    for (const p of s.P) p.x = -p.x;
    setOwner(s, 7);
    s.crossed = true;
    for (let i = 0; i < 9; i++) step(s, press({}));
    const me = s.P[2];
    if (me.mark === s.ball.owner) me.mark = 6 + ((s.ball.owner - 6 + 1) % 5);
    const was = me.mark;
    const his = s.P.find((p) => p.team === 0 && p !== me && p.mark === s.ball.owner);
    step(s, press({ a: true }));
    if (s.ball.owner >= 6) {
      expect(me.mark).toBe(s.ball.owner);
      if (his) expect(his.mark).toBe(was);
      expect(s.ev.some((e) => e.k === 'swap')).toBe(true);
      step(s, press({}));
      step(s, press({ a: true }));
      expect(s.ev.some((e) => e.k === 'help')).toBe(true);
      expect(s.slide[0]).toBeGreaterThanOrEqual(0);
      expect(s.slide[0]).not.toBe(2);
    }
  });

  it('plants himself for a pick while DODGE is held, and only next to the man on the ball', () => {
    const s = live();
    set(s, 0);
    const me = s.P[2];
    const d = s.P[8];
    d.x = 49;
    d.y = 0;
    me.x = 50;
    me.y = 5;
    let planted = false;
    for (let i = 0; i < 40 && s.ball.owner === 0; i++) {
      s.P[0].x = 44;
      s.P[0].y = 0;
      d.x = 49;
      d.y = 0;
      step(s, press({ c: true }));
      planted ||= me.set;
    }
    expect(planted).toBe(true);
    step(s, press({}));
    expect(me.set).toBe(false);
  });
});

describe('the grade', () => {
  it('has letters in order', () => {
    expect(letter(0)).toBe('F');
    expect(letter(100)).toBe('A+');
    let was = -1;
    for (let v = 0; v <= 100; v++) {
      expect(gradeAt(v)).toBeGreaterThanOrEqual(was);
      was = gradeAt(v);
    }
    expect(was).toBe(LETTERS.length - 1);
  });

  it('goes up for a goal and down when his man gets one', () => {
    const s = live();
    set(s, 2);
    const g = new Grade(2);
    const v0 = g.v;
    s.ev = [{ k: 'goal', t: 0, p: 2, p2: -1 }];
    const up = g.see(s);
    expect(up[0].k).toBe('goal');
    expect(g.v).toBeGreaterThan(v0);
    const v1 = g.v;
    s.P[2].mark = 7;
    s.ev = [{ k: 'shot', t: 1, p: 7, s: '' }];
    g.see(s);
    s.ev = [{ k: 'goal', t: 1, p: 7, p2: -1 }];
    expect(g.see(s)[0].k).toBe('beat');
    expect(g.v).toBeLessThan(v1);
    expect(g.sheet().up[0][0]).toBe('goal');
    expect(g.sheet().down[0][0]).toBe('beat');
  });

  it('is harder to push up the higher it is', () => {
    const s = live();
    set(s, 2);
    const at = (v: number) => {
      const g = new Grade(2);
      g.v = v;
      s.ev = [{ k: 'goal', t: 0, p: 2, p2: -1 }];
      g.see(s);
      return g.v - v;
    };
    expect(at(40)).toBeGreaterThan(at(70));
    expect(at(70)).toBeGreaterThan(at(92));
  });

  it('knows somebody standing still from somebody playing', () => {
    const s = game(21, 1);
    const g = new Grade(1);
    for (let n = 0; n < 16000 && s.phase !== PH.FINAL; n++) {
      step(s, [noInput(), noInput()]);
      g.see(s);
    }
    expect(g.at).toBeLessThan(LETTERS.indexOf('C+'));
    expect(dist(s.P[0], s.P[1])).toBeGreaterThan(0);
  });
});
