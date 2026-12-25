import { describe, expect, it } from 'vitest';
import { gearOf, ringTop } from './data/gear';
import { TOP, TOPS } from './data/looks';
import { RINGERS } from './data/ringers';
import { TEAMS, starterCrew } from './data/teams';
import { ASKS, type AskId, type AskView, FRESH, ON_HOLD, RANKS, STEPS, askLine, askMet, bankCall, fillCalls, freshLeft, guestTeam, heard, moodAt, newRing, nextCrew, openLine, ringTeam, stepAt, stepCash, stepPart, word } from './ringer';
import { mouthOf } from './talk';

const crew = starterCrew(5);
const view = (o: Partial<AskView['stats'][number]> = {}, fo: [number, number] = [0, 0]): AskView => ({ me: 2, cap: 0, foe: 6, fo, stats: Array.from({ length: 12 }, (_, i) => ({ g: 0, a: 0, sh: 0, sv: 0, hit: 0, lb: 0, ta: 0, ...(i === 2 ? o : {}) })) });

describe('the ringer', () => {
  it('rings from the same three crews for the same person', () => {
    const [a, b, c] = [newRing(), newRing(), newRing()];
    fillCalls(a, 'x');
    fillCalls(b, 'x');
    fillCalls(c, 'y');
    expect(a.calls).toEqual(b.calls);
    expect(a.calls).not.toEqual(c.calls);
    expect(a.calls.length).toBe(ON_HOLD);
    expect(fillCalls(a, 'x')).toBe(false);
  });

  it('three different crews at a time, nobody up against themselves, nobody who has not heard of you', () => {
    const R = newRing();
    for (let k = 0; k < 120; k++) {
      fillCalls(R, 'seed');
      expect(new Set(R.calls.map((c) => c.crew)).size).toBe(ON_HOLD);
      const known = TEAMS.slice(0, heard(word(R))).map((t) => t.id);
      for (const c of R.calls) {
        expect(c.foe).not.toBe(c.crew);
        expect(known).toContain(c.crew);
        expect(RINGERS[c.crew].ask[c.ask]).toBeTruthy();
        expect(askLine(c, 'X')).not.toContain('{');
        expect(openLine(c)).toBeTruthy();
        expect(c.want).toBeGreaterThan(5);
        expect(c.want).toBeLessThan(12);
      }
      bankCall(R, R.calls[k % 3], 'd' + Math.floor(k / 5), 9, k % 2 > 0, k % 3 > 0);
    }
    expect(heard(word(R))).toBe(10);
  });

  it('starts with three who know you, and word gets about', () => {
    expect(heard(0)).toBe(3);
    expect(nextCrew(0)!.id).toBe(TEAMS[3].id);
    let was = 0;
    for (let w = 0; w <= 80; w++) {
      expect(heard(w)).toBeGreaterThanOrEqual(was);
      was = heard(w);
    }
    expect(was).toBe(10);
    expect(nextCrew(80)).toBe(null);
  });

  it('every captain has something to say about everything', () => {
    for (const t of TEAMS) {
      const v = RINGERS[t.id];
      expect(v.open.length).toBe(4);
      expect(v.up.length).toBe(4);
      expect(Object.keys(v.ask).length).toBe(3);
      for (const k of Object.keys(v.ask)) expect(ASKS[k as AskId]).toBeTruthy();
      for (const m of ['rave', 'fine', 'meh', 'bad'] as const) expect(v[m].length).toBe(2);
      // short enough to go on the glass, and never the same thing twice
      const all = [...v.open, ...v.up, ...v.rave, ...v.fine, ...v.meh, ...v.bad, ...Object.values(v.ask)];
      expect(new Set(all).size).toBe(all.length);
      for (const l of all) expect(l!.length).toBeLessThan(80);
    }
  });

  it('knows when the job is done', () => {
    expect(askMet('goal', 1, view({ g: 1 }))).toBe(true);
    expect(askMet('goal', 2, view({ g: 1 }))).toBe(false);
    expect(askMet('pts', 3, view({ g: 1, a: 2 }))).toBe(true);
    expect(askMet('draw', 1, view({}, [4, 4]))).toBe(false);
    expect(askMet('draw', 1, view({}, [5, 4]))).toBe(true);
    // their man, and yours
    const v = view();
    expect(askMet('shut', 0, v)).toBe(true);
    expect(askMet('star', 1, v)).toBe(false);
    v.stats[6].g = 1;
    v.stats[0].g = 1;
    expect(askMet('shut', 0, v)).toBe(false);
    expect(askMet('star', 1, v)).toBe(true);
    for (const a of Object.values(ASKS)) for (const n of a.need) expect(a.text(n, 'FANG')).toMatch(/^[A-Z0-9, ]+$/);
  });

  it('pays in trust: twice over for the first few a day, never back past a step', () => {
    const R = newRing();
    fillCalls(R, 's');
    const c = R.calls[0];
    expect(freshLeft(R, 'mon')).toBe(FRESH);
    const g = bankCall(R, c, 'mon', c.want, true, true);
    expect(g.stars).toEqual([true, true, true]);
    expect([g.was, g.now, g.dbl]).toEqual([0, 6, true]);
    expect(g.up).toEqual([1]);
    expect(R.got[c.crew]).toBe(1);
    expect(R.calls).not.toContain(c);
    expect([R.gp, R.w, R.clean]).toEqual([1, 1, 1]);
    expect(freshLeft(R, 'mon')).toBe(2);
    expect(freshLeft(R, 'tue')).toBe(3);
    // a stinker costs one, but he still knows your face
    const at = (n: number) => ({ ...c, n });
    expect(bankCall(R, at(90), 'mon', 0, false, false).now).toBe(5);
    expect(bankCall(R, at(91), 'mon', 0, false, false).now).toBe(4);
    expect(bankCall(R, at(92), 'mon', 0, false, false).now).toBe(3);
    expect(bankCall(R, at(93), 'mon', 0, false, false).now).toBe(3);
    // (used up: they count once now, and the step isn't paid out again)
    const z = bankCall(R, at(94), 'mon', 0, false, true);
    expect([z.now, z.dbl, z.up.length]).toEqual([4, false, 0]);
    expect(R.gp).toBe(6);
  });

  it('a middling night costs nothing', () => {
    const R = newRing();
    fillCalls(R, 's');
    R.trust[R.calls[0].crew] = 6;
    const g = bankCall(R, R.calls[0], 'mon', 6, false, false);
    expect(g.mood).toBe('meh');
    expect(g.now).toBe(6);
  });

  it('has a letter for every mood', () => {
    const c = { want: 7 } as Parameters<typeof moodAt>[0];
    expect([12, 10, 9, 7, 6, 5, 4, 0].map((n) => moodAt(c, n))).toEqual(['rave', 'rave', 'fine', 'fine', 'meh', 'meh', 'bad', 'bad']);
  });

  it('steps go up one after another', () => {
    expect([0, 3, 8, 15, 25, 99].map(stepAt)).toEqual([0, 1, 2, 3, 4, 4]);
    expect(RANKS.length).toBe(STEPS.length + 1);
    for (let p = 0; p < 40; p++) {
      expect(stepPart(p)).toBeGreaterThanOrEqual(0);
      expect(stepPart(p)).toBeLessThanOrEqual(1);
    }
    for (let i = 0; i < 10; i++) expect(stepCash(i, 4)).toBeGreaterThan(stepCash(i, 1));
  });

  it('puts you in their six, in their kit, with your own name', () => {
    for (const t of TEAMS) {
      const me = crew.roster[0];
      const r = ringTeam(t, me);
      expect(r.slot).toBeLessThan(5);
      expect(r.slot).not.toBe(mouthOf(t));
      expect(r.t.roster[r.slot]).toBe(me);
      expect(r.t.c1).toBe(t.c1);
      expect(r.t.roster.length).toBe(6);
      expect(new Set(r.t.roster.map((p) => p.num)).size).toBe(new Set(t.roster.filter((_, k) => k !== r.slot).map((p) => p.num)).size + 1);
      // and their own crew's as it was
      expect(t.roster.some((p) => p.id === me.id)).toBe(false);
    }
  });

  it('puts their captain in yours, never in your place', () => {
    for (const t of TEAMS) {
      for (let me = 0; me < 5; me++) {
        const him = t.roster[mouthOf(t)];
        const r = guestTeam(crew, him, me);
        expect(r.slot).not.toBe(me);
        expect(r.slot).toBeLessThan(5);
        expect(r.t.roster[me]).toBe(crew.roster[me]);
        expect(r.t.roster[r.slot].name).toBe(him.name);
      }
    }
  });

  it('has a hat for every crew, and only they can give it you', () => {
    expect(TOPS.length).toBeGreaterThanOrEqual(TOP.RING + TEAMS.length);
    TEAMS.forEach((t, i) => {
      expect(ringTop(t.id)).toBe(TOP.RING + i);
      expect(gearOf('top', String(ringTop(t.id)))!.from).toBe('ring');
    });
  });
});
