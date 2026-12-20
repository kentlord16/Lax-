import { describe, expect, it } from 'vitest';
import { mulberry } from './data/teams';
import { BETS, DIVS, TIERS, betOdds, dailyStep, daysLeft, finishSeason, myGame, newLeague, rankOf, recordRound, repDelta, rollLeague, simScore, standings, titles, weekKey } from './league';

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
    expect(end.move).toBe(end.place < 2 ? 1 : end.place >= 6 ? -1 : 0);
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
