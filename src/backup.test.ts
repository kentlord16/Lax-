import { describe, expect, it } from 'vitest';
import { openSave, packSave, whole } from './backup';
import { starterCrew } from './data/teams';
import { gearOf } from './data/gear';
import { FROM, type NudgeFrom, TILL, civil, planNudges } from './nudge';
import { MONTHS } from './season';
import { MIN_GAMES, goodTime } from './rate';

const save = () => ({ v: 1, cash: 1234, circuit: 3, crew: starterCrew(7), stats: { games: 40, wins: 22, losses: 18 }, name: 'Señor “Lax” 🥍', settings: { sfx: 0.5 }, rivals: { rats: { n: 'x', w: 1, l: 2 } } });

describe('a save as a line of text', () => {
  it('comes back as it went', async () => {
    const s = save();
    const code = await packSave(JSON.stringify(s));
    expect(code).toMatch(/^CLAX[01]\.[0-9a-z]+\.[0-9a-z]+\.[\w-]+$/);
    const r = await openSave(code);
    expect(r.why).toBeUndefined();
    expect(r.save).toEqual(JSON.parse(JSON.stringify(s)));
    // a good deal shorter than it was
    expect(code.length).toBeLessThan(JSON.stringify(s).length);
  });

  it('puts up with being sent about', async () => {
    const code = await packSave(JSON.stringify(save()));
    const wrapped = `here’s mine:\n\n ${code.replace(/(.{50})/g, '$1\r\n')} \n\nsee you there. Lax 1`;
    expect((await openSave(wrapped)).save?.cash).toBe(1234);
  });

  it('knows when there’s some missing, or it was never one', async () => {
    const code = await packSave(JSON.stringify(save()));
    expect((await openSave(code.slice(0, -9))).why).toBe('broken');
    expect((await openSave(code.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A')))).why).toBe('broken');
    expect((await openSave('hello')).why).toBe('none');
    expect((await openSave('')).why).toBe('none');
    // the right shape of thing, but nobody's save
    expect((await openSave(await packSave('{"cash":5}'))).why).toBe('broken');
    expect((await openSave(await packSave('nonsense'))).why).toBe('broken');
  });

  it('can tell a save when it sees one', () => {
    expect(whole(save())).toBe(true);
    expect(whole(null)).toBe(false);
    expect(whole({ ...save(), cash: 'lots' })).toBe(false);
    expect(whole({ ...save(), crew: { ...starterCrew(7), roster: starterCrew(7).roster.slice(1) } })).toBe(false);
  });
});

describe('a shout when nobody’s playing', () => {
  const at = (h: number, m = 0) => new Date(2026, 11, 24, h, m).getTime();
  const from = (o: Partial<NudgeFrom> = {}): NudgeFrom => ({ now: at(14), crates: 0, crate: 3 * 3600e3, streak: 4, today: true, crew: 'Concrete Crew', ...o });
  const hour = (t: number) => new Date(t).getHours() + new Date(t).getMinutes() / 60;

  it('never at night, never twice in a day, never in the past', () => {
    for (let h = 0; h < 24; h++)
      for (const crate of [0, 0.1, 1, 2.5, 4])
        for (const streak of [0, 1, 2, 9])
          for (const today of [true, false]) {
            const q = from({ now: at(h, 17), crate: crate * 3600e3, streak, today, card: ([undefined, 0, 3, 6] as const)[(h + streak) % 4] });
            const l = planNudges(q);
            expect(l.length).toBeLessThan(6);
            expect(new Set(l.map((n) => new Date(n.at).toDateString())).size).toBe(l.length);
            expect(new Set(l.map((n) => n.id)).size).toBe(l.length);
            for (const n of l) {
              expect(n.at).toBeGreaterThan(q.now);
              expect(hour(n.at)).toBeGreaterThanOrEqual(FROM);
              expect(hour(n.at)).toBeLessThanOrEqual(TILL);
              expect(n.title.length).toBeLessThan(32);
              expect(n.body.length).toBeLessThan(80);
            }
          }
  });

  it('says what matters most', () => {
    expect(planNudges(from({ crates: 1 }))[0].title).toBe('THE DROP’S IN');
    // a streak on the line tomorrow evening
    expect(planNudges(from({ crates: 2 }))[0].title).toBe('DAY 5');
    expect(new Date(planNudges(from({ crates: 2 }))[0].at).getDate()).toBe(25);
    // tonight, if today isn't one of them yet
    expect(new Date(planNudges(from({ today: false }))[0].at).getDate()).toBe(24);
    expect(planNudges(from({ foe: 'Alley Rats' })).some((n) => n.title.includes('ALLEY RATS'))).toBe(true);
  });

  it('has a word about today’s three', () => {
    // nothing on the line: there's somebody new in net tomorrow
    // (a friend comes before all of that, and it's this evening if there's still time)
    expect(planNudges(from({ owe: 'SAM', card: 6 }))[0]).toMatchObject({ title: 'SAM IS WAITING ON YOU', go: 'duel' });
    // the first of the month, and the hat that goes with the last of it
    const first = new Date(2027, 0, 1).getTime();
    const mo = (tiers: number, M = MONTHS[0], hat = 'THE ANTLERS') => planNudges(from({ month: { at: first, cal: M.cal, name: M.name, loot: M.loot[1], hat: tiers ? { name: hat, tiers } : undefined } })).filter((n) => n.go === 'pass');
    expect(mo(0).map((n) => n.title)).toEqual(['IT’S JANUARY: DEEP FREEZE']);
    expect(new Date(mo(0)[0].at).getDate()).toBe(1);
    expect(mo(20)).toHaveLength(1);
    expect(mo(3).map((n) => n.title)).toEqual(['3 DAYS LEFT: THE ANTLERS', 'IT’S JANUARY: DEEP FREEZE']);
    expect(new Date(mo(3)[0].at).getDate()).toBe(29);
    for (const M of MONTHS)
      for (const n of mo(1, M, gearOf('top', M.hat)!.name)) {
        expect(n.title.length, n.title).toBeLessThan(32);
        expect(n.body.length, n.body).toBeLessThan(80);
      }
    expect(new Date(planNudges(from({ owe: 'SAM' }))[0].at).getHours()).toBe(19);
    expect(planNudges(from({ crates: 2, streak: 1, card: 2 }))[0]).toMatchObject({ title: 'THERE’S A NEW KEEPER IN', go: 'today' });
    expect(new Date(planNudges(from({ crates: 2, streak: 1, card: 2 }))[0].at).getDate()).toBe(25);
    // one more for the bag matters more than the streak does
    expect(planNudges(from({ crates: 2, card: 6 }))[0]).toMatchObject({ title: 'ONE STAMP OFF A LEGEND BAG', go: 'today' });
    expect(planNudges(from({ crates: 2, card: 5 }))[0].title).toBe('DAY 5');
    expect(planNudges(from({ crates: 2, streak: 1 })).some((n) => n.go === 'today')).toBe(false);
  });

  it('says when a playoff’s about to be played without them', () => {
    const last = at(15) + 2 * 24 * 3600e3;
    const l = planNudges(from({ po: { final: true, foe: 'Midnight Shift', last } }));
    const n = l.find((x) => x.title === 'THE FINAL’S TONIGHT')!;
    expect(new Date(n.at).toDateString()).toBe(new Date(last).toDateString());
    expect(n.title.length).toBeLessThan(32);
    expect(n.body.length).toBeLessThan(80);
    // (that day's gone: nothing to say)
    expect(planNudges(from({ now: at(17), po: { final: false, foe: 'Ghosts', last: at(3) } })).some((x) => /SEMI/.test(x.title))).toBe(false);
  });

  it('waits for morning', () => {
    expect(hour(civil(at(3)))).toBe(FROM);
    expect(hour(civil(at(23)))).toBe(FROM);
    expect(new Date(civil(at(23))).getDate()).toBe(25);
    expect(civil(at(12))).toBe(at(12));
  });
});

describe('asking what they think of it', () => {
  const day = 24 * 3600e3;
  it('only when it’s gone well, and not before they know it', () => {
    expect(goodTime({ won: true, streak: 3, big: false }, MIN_GAMES, undefined, 0)).toBe(true);
    expect(goodTime({ won: true, streak: 1, big: true }, MIN_GAMES, undefined, 0)).toBe(true);
    expect(goodTime({ won: true, streak: 1, big: false }, MIN_GAMES, undefined, 0)).toBe(false);
    expect(goodTime({ won: false, streak: 0, big: true }, 90, undefined, 0)).toBe(false);
    expect(goodTime({ won: true, streak: 5, big: true }, MIN_GAMES - 1, undefined, 0)).toBe(false);
  });
  it('and not again for a good while', () => {
    const last = { at: 0, g: 10, n: 1 };
    const m = { won: true, streak: 6, big: true };
    expect(goodTime(m, 60, last, 10 * day)).toBe(false);
    expect(goodTime(m, 15, last, 90 * day)).toBe(false);
    expect(goodTime(m, 60, last, 90 * day)).toBe(true);
    expect(goodTime(m, 60, { ...last, n: 4 }, 900 * day)).toBe(false);
  });
});
