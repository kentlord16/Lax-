// THE PHONE'S OWN SCOREBOARDS: Game Center on an iPhone, Play Games on an Android. What goes up on them and what each one's
// called over there (STORE.md has the same list, for whoever sets them up). Pure: shell.ts does the sending.
import type { BarrageSave } from './barrage';
import type { RapidSave } from './rapid';
import type { RunSave } from './run';
import type { SixSave } from './six';
import { TROPHIES } from './trophies';

export interface Board {
  id: string;
  /** What to call it over there. */
  name: string;
  /** Starts again every day. */
  daily?: boolean;
}
export const BOARDS = {
  today: { id: 'rapid_today', name: 'Rapid Fire: today’s sixty', daily: true },
  rapid: { id: 'rapid_best', name: 'Rapid Fire: best ever' },
  barrageDay: { id: 'barrage_today', name: 'Barrage: today’s shots', daily: true },
  barrage: { id: 'barrage_best', name: 'Barrage: best ever' },
  daily: { id: 'stay_today', name: 'Winner Stays: today’s run', daily: true },
  run: { id: 'stay_best', name: 'Winner Stays: longest run' },
  six: { id: 'six_best', name: 'Six Down: keepers on the trot' },
  rep: { id: 'rep', name: 'REP' },
} satisfies Record<string, Board>;
export type BoardId = keyof typeof BOARDS;

/** What a sticker's called over there. */
export const stickerId = (id: string) => 'sticker_' + id;

/** The part of a save that's anybody else's business. */
export interface Standing {
  rapid?: RapidSave;
  barrage?: BarrageSave;
  run?: RunSave;
  six?: SixSave;
  rep: number;
  trophies?: Record<string, number>;
}
export interface Post {
  id: string;
  v: number;
  /** What it's kept under once it's been sent: a day's board is a new one every day. */
  key: string;
}

/** Everything he's got to put up. `day` is today's key: yesterday's sixty is no good for today's board. */
export function standing(s: Standing, day: string): { scores: Post[]; stickers: string[] } {
  const scores: Post[] = [];
  const add = (b: Board, v?: number) => {
    if (v && v > 0) scores.push({ id: b.id, v: Math.floor(v), key: b.daily ? `${b.id} ${day}` : b.id });
  };
  if (s.rapid?.day === day) add(BOARDS.today, s.rapid.dbest);
  add(BOARDS.rapid, s.rapid?.best);
  if (s.barrage?.day === day) add(BOARDS.barrageDay, s.barrage.dbest);
  add(BOARDS.barrage, s.barrage?.best);
  if (s.run?.daily?.day === day) add(BOARDS.daily, s.run.daily.n);
  add(BOARDS.run, s.run?.best);
  add(BOARDS.six, s.six?.rowBest);
  add(BOARDS.rep, s.rep);
  return { scores, stickers: TROPHIES.filter((t) => s.trophies?.[t.id]).map((t) => stickerId(t.id)) };
}

/** Only what beats what's already up there. */
export const unsent = (now: ReturnType<typeof standing>, sent: Map<string, number>) => ({
  scores: now.scores.filter((p) => p.v > (sent.get(p.key) || 0)),
  stickers: now.stickers.filter((id) => !sent.has(id)),
});
