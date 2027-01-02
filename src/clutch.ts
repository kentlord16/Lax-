// Clutch Moments: one situation, thirty seconds to a minute and a half, three stars.
// Pure data and a judge that watches the sim's events and says when the moment is won or lost.
import type { Stage } from './sim/sim';
import { GOAL_H, GOAL_HALF, type Ev, type S } from './sim/types';

/** score: your next goal wins it (a goal against, or the horn, loses). win: lead at the horn. hold: no goals against before the horn. */
export type Need = 'score' | 'win' | 'hold';

export type StarK = 'fast' | 'assist' | 'top' | 'btb' | 'hits' | 'ta' | 'saves' | 'margin' | 'fo' | 'noShots' | 'goals' | 'fake' | 'pp';

export interface Star {
  k: StarK;
  v?: number;
  d: string;
}

export interface Moment {
  id: string;
  name: string;
  /** The situation, one line. */
  brief: string;
  opp: string;
  arena: string;
  diff: number;
  /** How hard it really is, if that's not just what it says (`cfgForDifficulty` takes anything in between). You can't get to the
   *  next one without this one, so somebody who's good at it should be getting it about one time in four: the best crew in the
   *  city, one goal up, with everything All-Star has got, was one in twenty. */
  hard?: number;
  stage: Stage;
  need: Need;
  /** Stars two and three (star one is pulling it off). */
  stars: [Star, Star];
  three?: boolean;
  street?: boolean;
}

export interface Chapter {
  name: string;
  /** Stars needed overall to open it. */
  need: number;
  moments: Moment[];
}

const NEED_TEXT: Record<Need, string> = {
  score: 'Score before the horn',
  win: 'Be ahead at the horn',
  hold: 'Keep them off the board until the horn',
};
export const needText = (m: Moment) => (m.need === 'score' && m.stage.score[0] < m.stage.score[1] ? 'Score to tie it before the horn' : NEED_TEXT[m.need]);

const fast = (v: number): Star => ({ k: 'fast', v, d: `Do it inside ${v} seconds` });
const top: Star = { k: 'top', d: 'Finish in a top corner' };
const assist: Star = { k: 'assist', d: 'Finish off a pass' };
const hits = (v: number): Star => ({ k: 'hits', v, d: `Land ${v} hit${v > 1 ? 's' : ''}` });
const ta = (v: number): Star => ({ k: 'ta', v, d: `Force ${v > 1 ? v + ' takeaways' : 'a takeaway'}` });
const saves = (v: number): Star => ({ k: 'saves', v, d: `Your goalie makes ${v} saves` });
const margin = (v: number): Star => ({ k: 'margin', v, d: `Win by ${v}` });
const fo: Star = { k: 'fo', d: 'Win the face-off' };
const noShots: Star = { k: 'noShots', d: 'Allow no shots on goal' };
const goals = (v: number): Star => ({ k: 'goals', v, d: `Score ${v} goals` });
const fake: Star = { k: 'fake', d: 'Sell a pump fake first' };
const btb: Star = { k: 'btb', d: 'Score behind the back' };

export const CHAPTERS: Chapter[] = [
  {
    name: 'CLOSING TIME',
    need: 0,
    moments: [
      { id: 'tie', name: 'TIE IT UP', brief: 'Down one, forty seconds left, your ball.', opp: 'rats', arena: 'lot', diff: 0, need: 'score', stage: { q: 4, clock: 40, score: [3, 4], ball: 0 }, stars: [fast(20), top] },
      { id: 'manup', name: 'MAN UP', brief: 'Tied, they have a man in the box. Make it count.', opp: 'dogs', arena: 'lot', diff: 0, need: 'score', stage: { q: 4, clock: 35, score: [5, 5], ball: 0, box: [0, 1], boxT: 40 }, stars: [assist, fast(15)] },
      { id: 'kill', name: 'KILL IT OFF', brief: "Up one, a man short, and it’s their ball.", opp: 'wreck', arena: 'docks', diff: 0, need: 'hold', stage: { q: 4, clock: 30, score: [6, 5], ball: 1, box: [1, 0], boxT: 40 }, stars: [hits(2), ta(1)] },
      { id: 'draw', name: 'DRAW FOR IT', brief: 'Tied up, thirty seconds, one face-off.', opp: 'ghosts', arena: 'frost', diff: 0, need: 'score', stage: { q: 4, clock: 30, score: [7, 7], ball: -1 }, stars: [fo, fast(12)] },
      { id: 'ice', name: 'ICE IN THE VEINS', brief: 'Down one, no time left. They hacked you: penalty shot.', opp: 'bulls', arena: 'subway', diff: 1, need: 'score', stage: { q: 4, clock: 2, score: [4, 5], ball: 2 }, stars: [top, fake] },
      { id: 'door', name: 'SHUT THE DOOR', brief: 'Up one with a minute to go. They want it back.', opp: 'vipers', arena: 'roof', diff: 1, need: 'win', stage: { q: 4, clock: 60, score: [4, 3], ball: 1 }, stars: [margin(2), hits(3)] },
    ],
  },
  {
    name: 'STREET LEGEND',
    need: 8,
    moments: [
      { id: 'gold', name: 'GOLD RUSH', brief: '3 ON 3, down one, and the gold ball is live.', opp: 'bulls', arena: 'subway', diff: 0, three: true, street: true, need: 'win', stage: { q: 4, clock: 45, score: [3, 4], ball: 0, gold: true }, stars: [fast(20), margin(2)] },
      { id: 'show', name: 'SHOWTIME', brief: 'The crowd wants something special. Give it to them.', opp: 'ghosts', arena: 'frost', diff: 0, need: 'score', stage: { q: 2, clock: 30, score: [2, 2], ball: 0 }, stars: [btb, fast(12)] },
      { id: 'five3', name: 'FIVE ON THREE', brief: 'Two men in the box, up one. Survive.', opp: 'barn', arena: 'barn', diff: 1, need: 'hold', stage: { q: 4, clock: 25, score: [8, 7], ball: 1, box: [2, 0], boxT: 30 }, stars: [saves(2), ta(1)] },
      { id: 'clock', name: 'BEAT THE CLOCK', brief: 'Tied. Ten on the shot clock. Get one off.', opp: 'vipers', arena: 'docks', diff: 1, need: 'score', stage: { q: 4, clock: 40, score: [6, 6], ball: 0, sc: 10 }, stars: [fast(9), top] },
      { id: 'next', name: 'NEXT GOAL WINS', brief: 'A minute left, dead even, face-off at center.', opp: 'kings', arena: 'roof', diff: 1, need: 'score', stage: { q: 4, clock: 60, score: [5, 5], ball: -1 }, stars: [fo, assist] },
      { id: 'back', name: 'THE COMEBACK', brief: 'Down one with two minutes left. Win it, not tie it.', opp: 'bulls', arena: 'subway', diff: 0, need: 'win', stage: { q: 4, clock: 120, score: [5, 6], ball: 0 }, stars: [goals(3), hits(2)] },
    ],
  },
  {
    name: 'THE SYNDICATE',
    need: 20,
    moments: [
      { id: 'ledger', name: 'THE LEDGER', brief: 'Down one to the best crew in the city. Fifty seconds.', opp: 'synd', arena: 'barn', diff: 2, hard: 1.5, need: 'score', stage: { q: 4, clock: 50, score: [6, 7], ball: 0 }, stars: [fast(18), top] },
      { id: 'mercy', name: 'NO MERCY', brief: 'Up one, a man down, their ball. They never miss.', opp: 'synd', arena: 'barn', diff: 2, hard: 1.5, need: 'hold', stage: { q: 4, clock: 40, score: [5, 4], ball: 1, box: [1, 0], boxT: 45 }, stars: [noShots, hits(2)] },
      { id: 'last', name: 'LAST DRAW', brief: 'Tied at nine. Eighteen seconds. Win the draw and go.', opp: 'synd', arena: 'barn', diff: 2, hard: 1.75, need: 'score', stage: { q: 4, clock: 18, score: [9, 9], ball: -1, grit: [1, 0] }, stars: [fo, fast(8)] },
      { id: 'spot', name: 'ONE SHOT', brief: 'Penalty shot, down one, no time left. Their goalie is a wall.', opp: 'synd', arena: 'barn', diff: 2, need: 'score', stage: { q: 4, clock: 1, score: [3, 4], ball: 2 }, stars: [top, fake] },
      { id: 'drill', name: 'TWO MINUTE DRILL', brief: 'Down one. Two minutes. Win it.', opp: 'synd', arena: 'barn', diff: 2, hard: 1, need: 'win', stage: { q: 4, clock: 120, score: [5, 6], ball: 0, grit: [2, 0] }, stars: [goals(3), hits(3)] },
      { id: 'crown', name: 'THE CROWN', brief: 'Tied at seven. Ninety seconds. Take the crown from them.', opp: 'synd', arena: 'barn', diff: 2, hard: 1.5, need: 'win', stage: { q: 4, clock: 90, score: [7, 7], ball: -1, grit: [1, 0] }, stars: [fo, margin(2)] },
    ],
  },
];

export const MOMENTS: Moment[] = CHAPTERS.flatMap((c) => c.moments);

/** What a finished moment reports. */
export interface Verdict {
  won: boolean;
  /** Star one (pulled it off), two, three. */
  stars: [boolean, boolean, boolean];
  /** Why it ended, for the results card. */
  why: string;
  /** Seconds it took. */
  took: number;
}

/** Watches one attempt. `see(s, evs)` after each sim step; non-null once it's decided. */
export function judge(m: Moment) {
  const t0 = m.stage.clock;
  const st = { assist: false, top: false, btb: false, fo: -1, fakes: 0, decided: null as Verdict | null };
  const star = (s: S, k: Star): boolean => {
    switch (k.k) {
      case 'fast':
        return t0 - s.clock <= (k.v ?? 0);
      case 'assist':
        return st.assist;
      case 'top':
        return st.top;
      case 'btb':
        return st.btb;
      case 'hits':
        return s.ts[0].hits >= (k.v ?? 1);
      case 'ta':
        return s.ts[0].ta >= (k.v ?? 1);
      case 'saves':
        return s.ts[0].saves >= (k.v ?? 1);
      case 'margin':
        return s.score[0] - s.score[1] >= (k.v ?? 1);
      case 'fo':
        return st.fo === 0;
      case 'noShots':
        return s.ts[1].sog === 0;
      case 'goals':
        return s.score[0] - m.stage.score[0] >= (k.v ?? 1);
      case 'fake':
        return st.fakes > 0;
      case 'pp':
        return false;
    }
  };
  const end = (s: S, won: boolean, why: string): Verdict => {
    st.decided = { won, stars: [won, won && star(s, m.stars[0]), won && star(s, m.stars[1])], why, took: Math.max(0, t0 - s.clock) };
    return st.decided;
  };
  return {
    see(s: S, evs: Ev[]): Verdict | null {
      if (st.decided) return st.decided;
      for (const e of evs) {
        if (e.k === 'fo' && st.fo < 0) st.fo = e.t ?? -1;
        else if (e.k === 'fake' && e.p !== undefined && s.P[e.p]?.team === 0) st.fakes++;
        else if (e.k === 'psEnd' && m.stage.ball === 2 && m.need === 'score') return end(s, false, e.s === 'save' ? 'SAVED' : e.s === 'miss' ? 'MISSED' : 'NO SHOT');
        else if (e.k === 'goal') {
          if (e.t === 0) {
            st.assist = (e.p2 ?? -1) >= 0;
            st.btb = !!e.s?.includes('btb');
            st.top = Math.abs(s.ball.y) > GOAL_HALF * 0.55 && s.ball.z > GOAL_H * 0.55;
            if (m.need === 'score') return end(s, true, 'SCORED');
          } else if (m.need === 'score' || m.need === 'hold') return end(s, false, 'THEY SCORED');
        } else if (e.k === 'horn' || e.k === 'overtime' || e.k === 'final') {
          if (m.need === 'score') return end(s, false, 'OUT OF TIME');
          if (m.need === 'hold') return end(s, true, 'HELD ON');
          return end(s, s.score[0] > s.score[1], s.score[0] > s.score[1] ? 'WON IT' : s.score[0] === s.score[1] ? 'ONLY A TIE' : 'OUT OF TIME');
        }
      }
      return null;
    },
    get verdict() {
      return st.decided;
    },
  };
}

/** Total stars from the best results kept per moment. */
export const starCount = (best: Record<string, number> | undefined) => Object.values(best || {}).reduce((n, v) => n + v, 0);

/** Pay for stars gained over the best before: $40 a star, and pass XP. */
export function clutchPay(prev: number, now: number) {
  const gain = Math.max(0, now - prev);
  return { cash: gain * 40, xp: 10 + gain * 15, gain };
}
