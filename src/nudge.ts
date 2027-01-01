// A shout from the game when nobody's playing it: what's worth saying, and when. Never at night, never twice in a day, and
// it goes quiet by itself. Pure: ui/nudges.ts keeps it up to date and shell.ts hands it to the phone.

import type { Place } from './links';

export interface Nudge {
  id: number;
  at: number;
  title: string;
  body: string;
  /** What it's about: tapping it goes straight there. */
  go?: Place;
}

export interface NudgeFrom {
  now: number;
  /** Crates waiting, and how long till the next one (ms). */
  crates: number;
  crate: number;
  /** Days in a row, and whether today's already one of them. */
  streak: number;
  today: boolean;
  /** Your crew, and whoever has your number. */
  crew: string;
  foe?: string;
  /** TODAY'S THREE, for anybody who's got all three: how many stamps are on the card. */
  card?: number;
  /** Somebody's sent you six, and they've not had any back. */
  owe?: string;
  /** The Street Pass: when the month's up (its first moment), what the next one's called, and this one's hat if it's still to be
   *  had: how many tiers off. */
  month?: { at: number; cal: string; name: string; loot: string; hat?: { name: string; tiers: number } };
  /** There's a league playoff waiting on them: which, against who, and any time on the last day of the week. */
  po?: { final: boolean; foe: string; last: number };
}

const H = 3600e3;
const DAY = 24 * H;
/** Nothing before this in the morning, or after that at night. */
export const FROM = 9.5;
export const TILL = 20.5;

/** The same day, at this time (hours). */
const at = (t: number, h: number) => {
  const d = new Date(t);
  d.setHours(Math.floor(h), Math.round((h % 1) * 60), 0, 0);
  return d.getTime();
};
const hour = (t: number) => {
  const d = new Date(t);
  return d.getHours() + d.getMinutes() / 60;
};
/** Then, or the first civil moment after it. */
export const civil = (t: number) => (hour(t) < FROM ? at(t, FROM) : hour(t) > TILL ? at(t + DAY, FROM) : t);

export function planNudges(q: NudgeFrom): Nudge[] {
  const out: Nudge[] = [];
  const add = (t: number, title: string, body: string, go?: Place) => {
    if (t < q.now + 5 * 60e3) return;
    const day = new Date(t).toDateString();
    // (whoever asked first gets the day)
    if (out.some((n) => new Date(n.at).toDateString() === day)) return;
    out.push({ id: 100 + out.length, at: t, title, body, go });
  };
  // the week's nearly up and there's a playoff to play
  if (q.po) add(at(q.po.last, 16), q.po.final ? 'THE FINAL’S TONIGHT' : 'THE SEMI’S TONIGHT', `${q.po.foe} are waiting. Leave it past midnight and it’s played without you.`, 'league');
  if (q.month) {
    const { cal, name, loot, hat } = q.month;
    // everything's changed overnight
    add(at(q.month.at, 12.5), `IT’S ${cal}: ${name}`, `A new look on every floor, a new hat on the pass. Watch for the ${loot.toLowerCase()}.`, 'pass');
    // so near, and it won't be back for a year
    if (hat && hat.tiers <= 8) add(at(q.month.at - 3 * DAY + 2 * H, 17), `3 DAYS LEFT: ${hat.name}`, `${hat.tiers === 1 ? 'One tier' : `${hat.tiers} tiers`} to go. After that it’s gone till next year.`, 'pass');
  }
  // a friend's stood about waiting
  if (q.owe) add(civil(at(q.now + (hour(q.now) < 15 ? 0 : DAY), 19)), `${q.owe} IS WAITING ON YOU`, 'They took their turn. Now they want to see your six.', 'duel');
  // three new ones in the morning, and the last of them's a legend bag
  if (q.card === 6) add(at(q.now + DAY, 12.5), 'ONE STAMP OFF A LEGEND BAG', 'Three new ones today. Do them all and it’s yours.', 'today');
  // a run of days on the line
  if (q.streak >= 2) add(at(q.now + (q.today ? DAY : 0), 18.5), `DAY ${q.streak + 1}`, 'One game keeps the streak alive. Rapid Fire takes a minute.', 'rapid');
  // the crate's in
  if (q.crates < 2) add(civil(q.now + q.crate), 'THE DROP’S IN', 'There’s a crate on the floor with your name on it.');
  // somebody else in net
  if (q.card !== undefined) add(at(q.now + DAY, 12.5), 'THERE’S A NEW GOALIE IN', 'Six shots, six bottles, and he’s got habits. Today’s three are waiting.', 'today');
  // a new one for everybody
  add(at(q.now + 2 * DAY, 17.5), 'NEW DAILY RUN', 'Same crews for everybody, one try each. How long can you stay on?', 'stays');
  add(at(q.now + 4 * DAY, 18), q.foe ? `${q.foe.toUpperCase()} ARE ON YOUR FLOOR` : 'SOMEBODY’S ON YOUR FLOOR', q.foe ? 'They’re saying you won’t come back for it.' : `${q.crew} want it back.`, 'circuit');
  add(at(q.now + 9 * DAY, 18), 'THE LIGHTS ARE STILL ON', `${q.crew} are down one. You.`);
  return out.sort((a, b) => a.at - b.at);
}
