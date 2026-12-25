import { afterEach, describe, expect, it } from 'vitest';
import { BOARDS, standing, stickerId, unsent } from './boards';
import { noRapid } from './rapid';
import { newRunSave } from './run';
import { hasBoards, openBoards, sendScore, sendStickers, signIn } from './shell';
import { TROPHIES } from './trophies';

const DAY = '2026-12-25';
const full = () => ({
  rapid: { ...noRapid(), best: 9200, day: DAY, dbest: 7100 },
  run: { ...newRunSave(), best: 8, daily: { day: DAY, n: 4, done: true } },
  rep: 1234.6,
  trophies: { first: 1, hat: 2 },
});

describe('what goes up on the phone’s scoreboards', () => {
  it('has an id each, all different', () => {
    const ids = [...Object.values(BOARDS).map((b) => b.id), ...TROPHIES.map((t) => stickerId(t.id))];
    expect(new Set(ids).size).toBe(ids.length);
    // (letters, figures and a line: both shops take those)
    for (const id of ids) expect(id).toMatch(/^[a-z0-9_]+$/);
  });
  it('puts up everything he’s done, in whole numbers', () => {
    const s = standing(full(), DAY);
    expect(Object.fromEntries(s.scores.map((p) => [p.id, p.v]))).toEqual({ rapid_today: 7100, rapid_best: 9200, stay_today: 4, stay_best: 8, rep: 1234 });
    expect(s.stickers).toEqual(['sticker_first', 'sticker_hat']);
  });
  it('leaves yesterday’s off today’s', () => {
    const ids = standing(full(), '2026-12-26').scores.map((p) => p.id);
    expect(ids).toEqual(['rapid_best', 'stay_best', 'rep']);
  });
  it('has nothing to say for somebody new', () => {
    expect(standing({ rep: 0 }, DAY)).toEqual({ scores: [], stickers: [] });
  });
  it('sends what’s better and nothing twice, and a new day starts from nothing', () => {
    const sent = new Map<string, number>();
    const mark = (u: ReturnType<typeof unsent>) => (u.scores.forEach((p) => sent.set(p.key, p.v)), u.stickers.forEach((id) => sent.set(id, 1)));
    const a = unsent(standing(full(), DAY), sent);
    expect(a.scores.length).toBe(5);
    mark(a);
    expect(unsent(standing(full(), DAY), sent)).toEqual({ scores: [], stickers: [] });
    const better = full();
    better.rapid.best = 9300;
    expect(unsent(standing(better, DAY), sent).scores.map((p) => p.id)).toEqual(['rapid_best']);
    const next = full();
    next.rapid.day = '2026-12-26';
    next.rapid.dbest = 300;
    expect(unsent(standing(next, '2026-12-26'), sent).scores.map((p) => [p.id, p.v])).toEqual([['rapid_today', 300]]);
  });
});

describe('handing them to the phone', () => {
  const g = globalThis as any;
  afterEach(() => delete g.Capacitor);
  const phone = (Plugins: Record<string, unknown>) => (g.Capacitor = { isNativePlatform: () => true, Plugins });

  it('does nothing in a browser', async () => {
    expect(hasBoards()).toBe(false);
    expect(await sendScore('rep', 5)).toBe(false);
    expect(await sendStickers(['sticker_first'])).toBe(false);
    openBoards('scores');
  });
  it('talks to Game Center', async () => {
    const log: unknown[] = [];
    phone({
      GameCenter: {
        signIn: async () => ({ signedIn: true }),
        addListener: async () => {},
        submitScore: async (o: unknown) => void log.push(o),
        reportAchievements: async (o: unknown) => void log.push(o),
        show: async (o: unknown) => void log.push(o),
      },
    });
    expect(hasBoards()).toBe(true);
    let on = false;
    await signIn((ok) => (on = ok));
    expect(on).toBe(true);
    expect(await sendScore('rep', 5)).toBe(true);
    expect(await sendStickers(['sticker_first'])).toBe(true);
    openBoards('scores', 'rapid_today');
    openBoards('stickers');
    expect(log).toEqual([{ leaderboard: 'rep', value: 5 }, { ids: ['sticker_first'] }, { leaderboard: 'rapid_today' }, { view: 'achievements' }]);
  });
  it('takes no for an answer', async () => {
    phone({ GameCenter: { signIn: async () => ({ signedIn: false }), submitScore: () => Promise.reject(new Error('not signed in')) } });
    let on = true;
    await signIn((ok) => (on = ok));
    expect(on).toBe(false);
    expect(await sendScore('rep', 5)).toBe(false);
  });
  it('talks to Play Games, where Google picks the ids', async () => {
    const log: unknown[] = [];
    phone({
      CapacitorGameConnect: {
        signIn: async () => ({ player_name: 'x', player_id: 'y' }),
        submitScore: async (o: unknown) => void log.push(o),
        unlockAchievement: async (o: unknown) => void log.push(o),
      },
    });
    // (nothing filled in for this one yet: skipped, not sent under a name Google's never heard of)
    expect(await sendScore('rep', 5, {})).toBe(false);
    expect(await sendScore('rep', 5, { rep: 'CgkIabc' })).toBe(true);
    expect(await sendStickers(['sticker_first', 'sticker_hat'], { sticker_hat: 'CgkIdef' })).toBe(true);
    expect(log).toEqual([{ leaderboardID: 'CgkIabc', totalScoreAmount: 5 }, { achievementID: 'CgkIdef' }]);
  });
});
