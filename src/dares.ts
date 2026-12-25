// Dares: every so often somebody in the stands bets you can't. One small thing to do, half a minute or so
// to do it, cash and GRIT if you pull it off, nothing lost if you don't. Pure: it watches the sim's events.
import { DT, GOAL_H, GOAL_HALF, type Ev, PH, type S } from './sim/types';
import { ballTeam } from './sim/util';

export interface Dare {
  id: string;
  /** What to do. */
  text: string;
  /** Said out loud when it's called. */
  say: string;
  pay: number;
  secs: number;
  need: number;
  /** Only called when it makes sense. */
  when?: (s: S, d: Dares) => boolean;
  /** How much this event counts toward it (-1 loses it on the spot). */
  hit: (e: Ev, s: S, d: Dares) => number;
  /** Running the clock out is winning it. */
  hold?: boolean;
}

// (running just the one man, it's him they're daring: what the other five get up to doesn't count)
const mine = (e: Ev, s: S) => e.p !== undefined && (s.cfg.one !== undefined ? e.p === s.cfg.one : s.P[e.p]?.team === 0);
const goalBy0 = (e: Ev) => e.k === 'goal' && e.t === 0;
const myGoal = (e: Ev, s: S) => goalBy0(e) && (s.cfg.one === undefined || e.p === s.cfg.one);
/** Mine to finish or mine to set up. */
const inOn = (e: Ev, s: S) => goalBy0(e) && (s.cfg.one === undefined || e.p === s.cfg.one || e.p2 === s.cfg.one);

export const DARES: Dare[] = [
  { id: 'ankles', text: 'BREAK AN ANKLE', say: "Bet you can't shake him!", pay: 25, secs: 40, need: 1, hit: (e, s) => (e.k === 'ankles' && mine(e, s) ? 1 : 0) },
  { id: 'hits', text: 'FLATTEN TWO', say: 'Somebody hit somebody!', pay: 25, secs: 40, need: 2, hit: (e, s) => (e.k === 'hit' && mine(e, s) ? 1 : 0) },
  { id: 'take', text: 'TAKE IT OFF THEM', say: 'Go and get it back!', pay: 20, secs: 30, need: 1, when: (s) => ballTeam(s) === 1, hit: (e, s) => ((e.k === 'strip' || e.k === 'lift' || e.k === 'intercept') && mine(e, s) ? 1 : 0) },
  { id: 'green', text: 'SCORE ON THE GREEN', say: "Let's see that release!", pay: 35, secs: 50, need: 1, hit: (e, s, d) => (myGoal(e, s) && d.shot.includes('perfect') ? 1 : 0) },
  { id: 'qs', text: 'SCORE A ONE-TIMER', say: "One touch. Bet you can't!", pay: 50, secs: 60, need: 1, hit: (e, s, d) => (myGoal(e, s) && d.shot.includes('qs') ? 1 : 0) },
  { id: 'snap', text: 'SNAP ONE IN', say: 'Hit it as it lands!', pay: 65, secs: 70, need: 1, when: (_s, d) => d.won > 0, hit: (e, s, d) => (myGoal(e, s) && d.shot.includes('snap') ? 1 : 0) },
  { id: 'feed', text: 'SCORE OFF A PASS', say: 'Share the ball!', pay: 30, secs: 50, need: 1, hit: (e, s) => (inOn(e, s) && (e.p2 ?? -1) >= 0 ? 1 : 0) },
  { id: 'top', text: 'PICK A CORNER', say: "Top shelf or it doesn't count!", pay: 35, secs: 50, need: 1, hit: (e, s) => (myGoal(e, s) && Math.abs(s.ball.y) > GOAL_HALF * 0.55 && (s.ball.z > GOAL_H * 0.55 || s.ball.z < 1.4) ? 1 : 0) },
  { id: 'fake', text: 'SELL A FAKE, THEN SCORE', say: 'Make the goalie bite!', pay: 45, secs: 60, need: 1, hit: (e, s, d) => (myGoal(e, s) && d.fake > 0 ? 1 : 0) },
  { id: 'air', text: 'SCORE IN MID-AIR', say: "Bet you can't fly!", pay: 60, secs: 60, need: 1, hit: (e, s) => (myGoal(e, s) && !!e.s?.includes('air') ? 1 : 0) },
  { id: 'oop', text: 'FINISH AN ALLEY-OOP', say: 'Throw it up there! Somebody go and get it!', pay: 90, secs: 70, need: 1, when: (_s, d) => d.won > 0, hit: (e, s) => (inOn(e, s) && !!e.s?.includes('oop') ? 1 : 0) },
  { id: 'rob', text: 'ROB A SHOOTER', say: 'Read him! Rob him!', pay: 45, secs: 60, need: 1, when: (s) => s.cfg.one === undefined, hit: (e, _s, d) => (e.k === 'save' && e.t === 0 && d.against.includes('read') ? 1 : 0) },
  { id: 'lift', text: 'LIFT A SHOOTER', say: 'Get a stick on him!', pay: 45, secs: 60, need: 1, hit: (e, s) => (e.k === 'lift' && mine(e, s) ? 1 : 0) },
  { id: 'spin', text: 'SPIN OFF THE WALL', say: 'Use the boards!', pay: 25, secs: 40, need: 1, hit: (e, s) => (e.k === 'dodge' && e.s === 'wall' && mine(e, s) ? 1 : 0) },
  { id: 'stop', text: 'KEEP THEM OUT', say: "They don't think you can stop them!", pay: 25, secs: 40, need: 1, hold: true, when: (s) => s.clock > 45, hit: (e) => (e.k === 'goal' && e.t === 1 ? -1 : 0) },
  { id: 'answer', text: 'ANSWER BACK', say: 'You going to take that?', pay: 40, secs: 35, need: 1, when: (_s, d) => d.last === 1, hit: (e) => (goalBy0(e) ? 1 : 0) },
  { id: 'draw', text: 'WIN TWO FACE-OFFS', say: 'Own the draw!', pay: 25, secs: 60, need: 2, when: (s) => !s.cfg.three, hit: (e) => (e.k === 'fo' && e.t === 0 ? 1 : 0) },
];

export type DareNews = { k: 'new' | 'up' | 'won' | 'lost'; d: Dare };

export class Dares {
  /** The one on now, seconds left, and how far along. */
  on: Dare | null = null;
  left = 0;
  n = 0;
  won = 0;
  cash = 0;
  /** Last shot of yours and of theirs, how long since a sold fake, and who scored last. */
  shot = '';
  against = '';
  fake = 0;
  last = -1;
  private wait: number;
  private count = 0;
  private used = new Set<string>();
  private readonly max: number;
  private readonly rnd: () => number;

  constructor(max: number, first = 22, rnd: () => number = Math.random) {
    this.max = max;
    this.wait = first;
    this.rnd = rnd;
  }

  /** After each tick of live play. */
  see(s: S): DareNews | null {
    if (this.fake > 0) this.fake -= DT;
    for (const e of s.ev) {
      if (e.k === 'shot') {
        if (e.t === 0) this.shot = e.s || '';
        else this.against = e.s || '';
      }
      if (e.k === 'fake' && (s.cfg.one === undefined ? e.t === 0 : e.p === s.cfg.one)) this.fake = 6;
      if (e.k === 'turnover' || ((e.k === 'strip' || e.k === 'lift') && !mine(e, s))) this.fake = 0;
      if (e.k === 'goal') this.last = e.t!;
    }
    const d = this.on;
    if (d) {
      let up = false;
      for (const e of s.ev) {
        const k = d.hit(e, s, this);
        if (k < 0) return this.close('lost');
        if (k > 0) {
          this.n += k;
          up = true;
        }
      }
      if (this.n >= d.need) return this.close('won');
      if (s.phase === PH.PLAY) this.left -= DT;
      if (this.left <= 0) return this.close(d.hold ? 'won' : 'lost');
      if (s.phase >= PH.QEND && s.q >= 4) return this.close('lost');
      return up ? { k: 'up', d } : null;
    }
    if (this.count >= this.max || s.phase !== PH.PLAY || s.ps || s.q > 4) return null;
    this.wait -= DT;
    if (this.wait > 0) return null;
    // called with time to do it, and never mid-shot at either end
    if (s.clock < 25 && s.q >= 4) return null;
    if (Math.abs(s.ball.x) > 60) return null;
    const pool = DARES.filter((x) => !this.used.has(x.id) && (!x.when || x.when(s, this)));
    if (!pool.length) return null;
    const pick = this.last === 1 && !this.used.has('answer') ? pool.find((x) => x.id === 'answer') || pool[0] : pool[Math.floor(this.rnd() * pool.length)];
    this.used.add(pick.id);
    this.count++;
    this.on = pick;
    this.left = pick.secs;
    this.n = 0;
    return { k: 'new', d: pick };
  }

  private close(k: 'won' | 'lost'): DareNews {
    const d = this.on!;
    this.on = null;
    this.wait = 28 + this.rnd() * 16;
    if (k === 'won') {
      this.won++;
      this.cash += d.pay;
    }
    return { k, d };
  }
}
