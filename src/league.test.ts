import { describe, expect, it } from 'vitest';
import { mulberry } from './data/teams';
import { BETS, CUT, DIVS, TIERS, beltOf, betOdds, champOf, dailyStep, daysLeft, finishSeason, myGame, myPlayoff, newLeague, poPay, poRun, rankOf, recordPlayoff, recordRound, repDelta, rollLeague, simScore, standings, titles, weekKey, wonBy } from './league';
import type { League } from './league';

describe('ranks', () => {
  it('splits each tier into III, II, I and keeps legends counting', () => {
    expect(rankOf(0).label).toBe('ROOKIE III');
    expect(rankOf(299).label).toBe('ROOKIE I');
    expect(rankOf(300).label).toBe('STREET III');
    expect(rankOf(3000).label).toBe('LEGEND');
    expect(rankOf(3700).lo).toBe(3500);
    for (let r = 0; r < 4000; r += 37) {
      const k = rankOf(r);
      expect(k.frac).toBeGreaterThanOrEqual(0);
      expect(k.frac).toBeLessThan(1);
      expect(r).toBeGreaterThanOrEqual(k.lo);
    }
  });

  it('pays more for harder wins and never drops you out of a tier', () => {
    const base = { won: true, kind: 'quick' as const, diff: 0, margin: 1, streak: 0, qLen: 120 };
    expect(repDelta(0, { ...base, diff: 3 })).toBeGreaterThan(repDelta(0, base));
    expect(repDelta(0, { ...base, kind: 'online', diff: 2 })).toBeGreaterThan(repDelta(0, { ...base, diff: 2 }));
    // rookie wins stop paying full once you're well up the ladder
    expect(repDelta(2200, base)).toBeLessThan(repDelta(0, base));
    const lose = { ...base, won: false };
    expect(repDelta(0, lose)).toBe(0);
    expect(300 + repDelta(300, lose)).toBe(300);
    expect(repDelta(500, lose)).toBeLessThan(0);
    for (const t of TIERS) expect(t.min + repDelta(t.min + 1, lose) + 1).toBeGreaterThanOrEqual(t.min);
  });
});

describe('league', () => {
  const L0 = () => newLeague('2026-12-14', 0, 'salt');

  it('builds a round robin: everyone meets everyone once, four games a round', () => {
    const L = L0();
    expect(L.ids.length).toBe(8);
    expect(new Set(L.ids).size).toBe(8);
    expect(L.ids[0]).toBe('mine');
    const met = new Set<string>();
    for (const rd of L.rounds) {
      expect(rd.length).toBe(4);
      const seen = new Set<number>();
      for (const g of rd) {
        seen.add(g.a);
        seen.add(g.b);
        met.add([g.a, g.b].sort().join('-'));
      }
      expect(seen.size).toBe(8);
      expect(myGame(L, L.rounds.indexOf(rd))).not.toBeNull();
    }
    expect(met.size).toBe(28);
  });

  it('is the same league for the same week and player', () => {
    expect(JSON.stringify(L0())).toBe(JSON.stringify(L0()));
    expect(JSON.stringify(newLeague('2026-12-21', 0, 'salt').ids)).not.toBe(JSON.stringify(L0().ids));
  });

  it('keeps a sane table as rounds are played', () => {
    const L = L0();
    recordRound(L, 7, 3, false, 70, 'salt');
    recordRound(L, 4, 5, true, 70, 'salt');
    const rows = standings(L);
    for (const r of rows) expect(r.gp).toBe(2);
    const me = rows.find((r) => r.i === 0)!;
    expect(me.w).toBe(1);
    expect(me.otl).toBe(1);
    expect(me.pts).toBe(3);
    const gf = rows.reduce((n, r) => n + r.gf, 0);
    const ga = rows.reduce((n, r) => n + r.ga, 0);
    expect(gf).toBe(ga);
    for (let i = 1; i < rows.length; i++) expect(rows[i - 1].pts).toBeGreaterThanOrEqual(rows[i].pts);
  });

  it('closes a season: unplayed games settled, top two up, bottom two down', () => {
    const L = newLeague('2026-12-14', 2, 'salt');
    const end = finishSeason(L, 70, 'salt');
    expect(L.played).toBe(7);
    expect(end.w + end.l).toBe(7);
    expect(end.move).toBe(end.place < 2 || end.run === 3 ? 1 : end.place >= 6 ? -1 : 0);
    // a crew that wins every game goes up
    const W = newLeague('2026-12-14', 0, 'salt');
    for (let k = 0; k < 7; k++) recordRound(W, 9, 1, false, 70, 'salt');
    const e2 = finishSeason(W, 70, 'salt');
    expect(e2.place).toBe(0);
    expect(e2.move).toBe(1);
    expect(e2.prize).toBeGreaterThan(0);
    // and the top division can't promote
    const T = newLeague('2026-12-14', DIVS.length - 1, 'salt');
    for (let k = 0; k < 7; k++) recordRound(T, 9, 1, false, 70, 'salt');
    expect(finishSeason(T, 70, 'salt').move).toBe(0);
  });

  it('rolls over on a new week and carries the division', () => {
    const mon = new Date(2026, 11, 14, 10);
    const { L } = rollLeague(undefined, 70, 's', mon);
    expect(L.week).toBe('2026-12-14');
    for (let k = 0; k < 7; k++) recordRound(L, 9, 0, false, 70, 's');
    for (let k = 0; k < 2; k++) recordPlayoff(L, 5, 4, true, 70, 's');
    const same = rollLeague(L, 70, 's', new Date(2026, 11, 20, 23));
    expect(same.end).toBeUndefined();
    const next = rollLeague(L, 70, 's', new Date(2026, 11, 21, 8));
    expect(next.end?.place).toBe(0);
    expect(next.L.div).toBe(1);
    expect(next.L.week).toBe('2026-12-21');
    expect(next.L.done?.move).toBe(1);
    expect(next.L.n).toBe(1);
    expect(next.L.best).toEqual({ place: 0, div: 0 });
    expect(next.L.cups).toEqual([1, 0, 0, 0, 0]);
    expect(titles(next.L)).toBe(1);
    expect(next.end?.run).toBe(3);
    // (last week's belt, on somebody who's gone up since)
    expect(beltOf(next.L)).toEqual({ id: 'mine', div: 0 });
  });

  it('weeks start on Monday', () => {
    expect(weekKey(new Date(2026, 11, 20))).toBe('2026-12-14'); // Sunday
    expect(weekKey(new Date(2026, 11, 21))).toBe('2026-12-21'); // Monday
    expect(daysLeft(new Date(2026, 11, 21))).toBe(7);
    expect(daysLeft(new Date(2026, 11, 20))).toBe(1);
  });

  it('simulated scores look like box lacrosse and favour the better crew', () => {
    const r = mulberry(5);
    let tot = 0;
    let fav = 0;
    for (let i = 0; i < 2000; i++) {
      const x = simScore(r, 80, 68);
      expect(x.s[0]).not.toBe(x.s[1]);
      tot += x.s[0] + x.s[1];
      if (x.s[0] > x.s[1]) fav++;
    }
    expect(tot / 2000).toBeGreaterThan(9);
    expect(tot / 2000).toBeLessThan(18);
    expect(fav / 2000).toBeGreaterThan(0.6);
  });
});

describe('the playoffs', () => {
  const week = '2026-12-14';
  /** All seven played, winning this many of them. */
  const after = (wins: number, div = 0, salt = 'salt') => {
    const L = newLeague(week, div, salt);
    for (let k = 0; k < 7; k++) recordRound(L, k < wins ? 9 : 1, k < wins ? 1 : 9, false, 70, salt);
    return L;
  };
  const place = (L: League) => standings(L).findIndex((r) => r.i === 0);

  it('has nothing on until the table is settled, then first plays fourth and second plays third', () => {
    const L = newLeague(week, 0, 'salt');
    for (let k = 0; k < 6; k++) recordRound(L, 9, 1, false, 70, 'salt');
    expect(L.po).toBeUndefined();
    expect(myPlayoff(L)).toBeNull();
    recordRound(L, 9, 1, false, 70, 'salt');
    const q = standings(L).map((r) => r.i);
    expect(L.po!.semis).toEqual([{ a: q[0], b: q[3] }, { a: q[1], b: q[2] }]);
    expect(myPlayoff(L)!.final).toBe(false);
    expect(champOf(L)).toBeUndefined();
  });

  it('two wins and the belt is yours: the title counts there and then, once', () => {
    const L = after(7);
    recordPlayoff(L, 6, 5, false, 70, 'salt');
    // the other semi went on at the same time
    expect(L.po!.semis.every((g) => !!g.s)).toBe(true);
    expect(poRun(L)).toBe(2);
    const p = myPlayoff(L)!;
    expect(p.final).toBe(true);
    // (the better seed's at home)
    expect(p.g.a).toBe(0);
    expect(p.g.b).toBe(wonBy(L.po!.semis[1]));
    expect(titles(L)).toBe(0);
    recordPlayoff(L, 3, 2, true, 70, 'salt');
    expect(myPlayoff(L)).toBeNull();
    expect(champOf(L)).toBe('mine');
    expect(beltOf(L)).toEqual({ id: 'mine', div: 0 });
    expect(titles(L)).toBe(1);
    recordPlayoff(L, 9, 0, false, 70, 'salt');
    const end = finishSeason(L, 70, 'salt');
    expect(end.run).toBe(3);
    expect(titles(L)).toBe(1);
  });

  it('goes on without you when you are out of it', () => {
    const L = after(7);
    recordPlayoff(L, 2, 6, false, 70, 'salt');
    expect(poRun(L)).toBe(1);
    expect(myPlayoff(L)).toBeNull();
    expect(L.po!.final!.s).toBeTruthy();
    expect(champOf(L)).not.toBe('mine');
    expect(titles(L)).toBe(0);
    // and it's all over by the time you look if you never made the four
    const out = after(0);
    expect(place(out)).toBeGreaterThanOrEqual(CUT);
    expect(poRun(out)).toBe(0);
    expect(champOf(out)).toBeTruthy();
    expect(out.belt).toBeTruthy();
  });

  it('lets a crew that scraped in take it, and sends them up for it', () => {
    let found = 0;
    for (let i = 0; i < 40 && !found; i++) {
      const L = after(4, 0, 'w' + i);
      if (place(L) !== 2 && place(L) !== 3) continue;
      found++;
      recordPlayoff(L, 5, 4, false, 70, 'w' + i);
      recordPlayoff(L, 5, 4, false, 70, 'w' + i);
      const end = finishSeason(L, 70, 'w' + i);
      expect(end.place).toBeGreaterThan(1);
      expect(end.move).toBe(1);
    }
    expect(found).toBe(1);
  });

  it('settles what you never played, and puts whoever has the belt in with you next week', () => {
    let mine = 0;
    for (let i = 0; i < 150; i++) {
      const L = after(7, i % 5, 'x' + i);
      const { L: next, end } = rollLeague(L, 70, 'x' + i, new Date(2026, 11, 21, 8));
      expect(end!.champ).toBeTruthy();
      expect(next.belt).toBe(end!.champ);
      expect(next.po).toBeUndefined();
      expect(new Set(next.ids).size).toBe(8);
      if (end!.champ === 'mine') mine++;
      expect(next.ids).toContain(next.belt);
      expect(titles(next)).toBe(end!.run === 3 ? 1 : 0);
    }
    expect(mine).toBeGreaterThan(0);
    expect(mine).toBeLessThan(40);
  });

  it('somebody has the belt before anybody has won it, and seasons from before it catch up', () => {
    const L = after(5);
    expect(L.ids.slice(1)).toContain(L.belt);
    const old = JSON.parse(JSON.stringify(L)) as League;
    delete old.po;
    delete old.belt;
    const { L: now, end } = rollLeague(old, 70, 'salt', new Date(2026, 11, 18));
    expect(end).toBeUndefined();
    expect(now.belt).toBe(L.belt);
    expect(now.po).toEqual(L.po);
  });

  it('pays more for the final, and more the higher up you are', () => {
    for (let d = 0; d < DIVS.length; d++) {
      expect(poPay(d, true)).toBeGreaterThan(poPay(d, false));
      if (d) expect(poPay(d, true)).toBeGreaterThan(poPay(d - 1, true));
    }
  });
});

describe('bets and the daily streak', () => {
  it('pays more against harder settings and better crews', () => {
    expect(betOdds(3, 70, 70)).toBeGreaterThan(betOdds(0, 70, 70));
    expect(betOdds(1, 65, 80)).toBeGreaterThan(betOdds(1, 80, 65));
    for (const d of [0, 1, 2, 3]) for (const o of [50, 70, 99]) expect(betOdds(d, 70, o)).toBeGreaterThanOrEqual(0.3);
    expect(BETS[0]).toBe(0);
  });

  it('grows the streak day by day and resets after a gap', () => {
    const d1 = new Date(2026, 11, 19, 9);
    const d2 = new Date(2026, 11, 20, 22);
    const a = dailyStep('', 0, d1)!;
    expect(a.streak).toBe(1);
    const b = dailyStep('2026-12-19', 1, d2)!;
    expect(b.streak).toBe(2);
    expect(b.reward).toBeGreaterThan(a.reward);
    expect(dailyStep('2026-12-20', 2, d2)).toBeNull();
    expect(dailyStep('2026-12-17', 5, d2)!.streak).toBe(1);
    expect(dailyStep('2026-12-19', 30, d2)!.reward).toBe(300);
  });
});
