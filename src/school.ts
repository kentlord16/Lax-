// The first minute: six short drills on a live floor, one control each. Everyone but you and the
// men in the drill sits on the bench; the script moves them, watches the sim's events and says what's next.
// Pure: no drawing, no sound (Match draws the card and the ring).
import { leapOk } from './sim/air';
import { setOwner } from './sim/sim';
import { BM, DT, type Ev, HW, type Input, type Intent, type P, PH, PS, type S } from './sim/types';

export type Key = 'stick' | 'a' | 'b' | 'c' | 'g';

export interface Card {
  /** Which drill, of how many. */
  n: number;
  of: number;
  title: string;
  line: string;
  /** The control to light up. */
  key: Key | null;
  /** Somewhere to run to. */
  ring?: [number, number];
  /** Leave the goal picture out: this one's about the release and nothing else. */
  blind?: boolean;
  /** Nothing on the glass but the ring: the screen round it says the rest. */
  bare?: boolean;
}

/** Whoever is running the floor when it's a lesson and not a game (Match asks it all of this). */
export interface Teacher {
  readonly card: Card;
  /** Buttons that do anything right now, and whether men can leave their feet. */
  readonly on: string;
  readonly air: boolean;
  readonly over: boolean;
  /** How many times the floor has been laid out: when it changes, everybody has moved. */
  readonly cuts: number;
  set(s: S): void;
  /** After each tick. What to shout, if anything ('!' in front when it's another go). */
  see(s: S): string | null;
  slow(s: S): boolean;
  think(s: S, p: P, it: Intent): void;
  /** You're defending in this one: CHECK and HIT, not SHOOT and DODGE. */
  readonly hits?: boolean;
  /** The script's own hands, while it shows you how it's done. */
  thumb?(s: S): Input | null;
  /** It's only showing you: no noise, no shouting, no controls on the glass. */
  readonly hush?: boolean;
  /** Show the ring that closes on a man with a pass coming (the first minute's got enough to look at without it). */
  readonly rings?: boolean;
}

/** Put these men on the floor and everybody else on the bench. */
export function layOut(s: S, men: Record<number, [number, number, number]>, ball: number, ctrl = 0) {
  for (const p of s.P) {
    const at = men[p.id];
    p.vx = p.vy = 0;
    p.charge = p.aiCharge = 0;
    p.stT = 0;
    p.stam = 1;
    p.cdCheck = p.cdHit = p.cdDodge = 0;
    if (at) {
      p.st = PS.FREE;
      p.box = 0;
      [p.x, p.y, p.face] = at;
    } else {
      // the rest of them watch from the bench
      p.st = PS.BOX;
      p.box = 1e9;
      p.x = (p.team ? 12 : -12) + (p.team ? 1 : -1) * (p.id % 6) * 4;
      p.y = -HW - 3.5;
      p.face = PI / 2;
    }
  }
  const b = s.ball;
  b.owner = -1;
  b.mode = BM.LOOSE;
  b.vx = b.vy = b.vz = 0;
  b.assist = -1;
  setOwner(s, ball);
  // in his stick already, for whoever looks before the next tick
  b.x = s.P[ball].x + Math.cos(s.P[ball].face) * 1.1;
  b.y = s.P[ball].y + Math.sin(s.P[ball].face) * 1.1;
  // (whoever has it, you're this one)
  s.ctrl[0] = ctrl;
  s.poss = ball < 6 ? 0 : 1;
  s.crossed = true;
  s.phase = PH.PLAY;
  s.ev.length = 0;
}

interface Drill {
  title: string;
  /** What to do, on glass and on keys. */
  say: [string, string];
  key: Key;
  /** Buttons that work in this one. */
  on: string;
  ring?: [number, number];
  /** You can leave your feet in this one. */
  air?: boolean;
  /** id: [x, y, facing] for the men in it. */
  men: Record<number, [number, number, number]>;
  ball: number;
  /** Moves a man the script runs (not yours). */
  think?: (c: School, s: S, p: P, it: Intent) => void;
  /** What to shout when it's done; with '!' in front it's another go. */
  see: (c: School, s: S, evs: Ev[]) => string | null;
}

const ME = 0;
const MATE = 1;
const MAN = 6;
const PI = Math.PI;
/** Close enough to swing at you: the moment to dodge. */
const SWING = 6.4;

const DRILLS: Drill[] = [
  {
    title: 'RUN',
    say: ['Drag your left thumb. Get to the ring.', 'W A S D or the arrows. Get to the ring.'],
    key: 'stick',
    on: '',
    ring: [14, -11],
    men: { [ME]: [-16, 7, 0] },
    ball: ME,
    see: (_c, s) => {
      const p = s.P[ME];
      return Math.hypot(p.x - 14, p.y + 11) < 5.5 ? 'THERE YOU GO' : null;
    },
  },
  {
    title: 'SHOOT',
    say: ['Hold SHOOT. Let go when it turns green.', 'Hold K. Let go when it turns green.'],
    key: 'b',
    on: 'b',
    men: { [ME]: [58, -5, 0], 11: [85, 0, PI] },
    ball: ME,
    see: (c, s, evs) => {
      for (const e of evs) {
        if (e.k === 'fake') c.line = 'That was a tap. Hold it down, then let go.';
        if (e.k === 'shot') c.green = !!e.s?.includes('perfect');
        if (e.k === 'goal') return c.green ? 'RIGHT IN THE GREEN' : 'GOAL! GREEN GOES IN MORE OFTEN';
      }
      if (s.P[ME].x > 80 || s.P[ME].x < 20) return '!Closer. Then hold SHOOT.';
      return null;
    },
  },
  {
    title: 'PASS',
    say: ['Point at your open man. Tap PASS.', 'Point at your open man. Press J.'],
    key: 'a',
    on: 'ab',
    men: { [ME]: [44, -15, 0.3], [MATE]: [62, 12, PI], [MAN]: [52, -11, PI], 11: [85, 0, PI] },
    ball: ME,
    think: (_c, s, p, it) => {
      // the open man waits for it; the other one keeps you honest
      if (p.id === MATE) return;
      const b = s.P[ME];
      const d = Math.hypot(b.x - p.x, b.y - p.y) || 1;
      if (d > 5 && s.ball.owner === ME) {
        it.mx = ((b.x - p.x) / d) * 0.35;
        it.my = ((b.y - p.y) / d) * 0.35;
      }
    },
    see: (c, s, evs) => {
      for (const e of evs) {
        if (e.k === 'catch' && e.p === MATE) {
          c.title = 'FINISH IT';
          c.line = c.touch ? 'Hold SHOOT and slide your thumb to a green corner.' : 'Hold K and steer to a green corner.';
          c.key = 'b';
        }
        if (e.k === 'goal') return c.title === 'FINISH IT' ? 'TIC. TAC. GOAL.' : 'KEPT IT. THAT WORKS TOO';
      }
      if (s.ball.owner >= 6) return '!Try that pass again.';
      return null;
    },
  },
  {
    title: 'DODGE',
    say: ['Here he comes. Tap DODGE as he swings.', 'Here he comes. Press L as he swings.'],
    key: 'c',
    on: 'c',
    // in from the side, so your own man never hides him
    men: { [ME]: [14, 5, 0], [MAN]: [42, -8, PI], 11: [85, 0, PI] },
    ball: ME,
    think: (c, s, p, it) => {
      const b = s.P[ME];
      if (p.x < b.x - 3) return; // beaten
      // heads for where you're going to be, not where you are
      const far = Math.hypot(b.x - p.x, b.y - p.y);
      const lead = Math.min(0.6, far / 34);
      const dx = b.x + b.vx * lead - p.x;
      const dy = b.y + b.vy * lead - p.y;
      const d = Math.hypot(dx, dy) || 1;
      const k = far > 12 ? 0.85 : 0.6;
      it.mx = (dx / d) * k;
      it.my = (dy / d) * k;
      it.spr = far > 12;
      if (far < 4.6 && c.t > 0.8) it.check = true;
    },
    see: (c, s, evs) => {
      for (const e of evs) {
        if (e.k === 'ankles') return 'BROKE HIS ANKLES';
        if (e.k === 'dodge' && e.p === ME) c.dodged = c.t;
        if (e.k === 'strip' || e.k === 'hit') return '!He got you. Dodge a beat sooner.';
      }
      const me = s.P[ME];
      const man = s.P[MAN];
      if (me.x > man.x + 5 && c.dodged > 0) return 'GONE';
      if (me.x > man.x + 5 || me.x < -30) return '!Run at him, then dodge.';
      return null;
    },
  },
  {
    title: 'HIT',
    say: ['He has your ball. Run at him and tap HIT.', 'He has your ball. Run at him and press L.'],
    key: 'c',
    on: 'bc',
    men: { [ME]: [-24, 3, 0], [MAN + 1]: [16, -3, PI], 5: [-85, 0, 0] },
    ball: MAN + 1,
    think: (_c, s, p, it) => {
      if (p.id !== MAN + 1) return;
      const me = s.P[ME];
      it.mx = -0.6;
      // drifts a little toward you, so running at him works
      it.my = Math.max(-0.35, Math.min(0.35, (me.y - p.y) * 0.05));
    },
    see: (_c, s, evs) => {
      for (const e of evs) {
        if (e.k === 'hit' && e.p === ME) return 'FLATTENED';
        if (e.k === 'strip' && e.p === ME) return 'CLEAN STRIP';
      }
      if (s.P[MAN + 1].x < -66) return '!He got by you. Again.';
      return null;
    },
  },
  {
    title: 'DIVE',
    say: ['Run at the net. Hold SHOOT as you cross the ring and you take off.', 'Run at the net. Hold K as you cross the ring and you take off.'],
    key: 'b',
    on: 'b',
    ring: [73, -5],
    air: true,
    men: { [ME]: [38, -15, 0.3], 11: [85, 0, PI] },
    ball: ME,
    see: (c, s, evs) => {
      for (const e of evs) {
        if (e.k === 'leap') {
          c.flew = true;
          c.line = 'Aim where the goalie is not. Let go!';
        }
        if (e.k === 'goal') return c.flew ? 'YOU CAN FLY' : '!Good goal. Now run through the ring with SHOOT held.';
      }
      const me = s.P[ME];
      if (!c.flew && me.st === PS.FREE && me.x > 81) return '!Straight at the net. Hold SHOOT at the ring.';
      // stood there with it wound up, waiting to take off
      if (!c.flew && me.charge > 0.4 && Math.hypot(me.vx, me.vy) < 5) c.line = 'Don’t stop. Run at the net and you take off.';
      return null;
    },
  },
];

export const DRILL_N = DRILLS.length;

export class School implements Teacher {
  i = 0;
  cuts = 0;
  /** Seconds into this drill. */
  t = 0;
  title = '';
  line = '';
  key: Key | null = null;
  green = false;
  dodged = 0;
  flew = false;
  /** What was just said, and how long till the next thing. */
  said = '';
  private wait = 0;
  private redo = false;
  private tries = 0;
  over = false;
  readonly touch: boolean;
  private readonly list: Drill[];

  /** `want` says which of them (all six, if it's not there). */
  constructor(touch: boolean, want: (title: string) => boolean = () => true) {
    this.touch = touch;
    this.list = DRILLS.filter((d) => want(d.title));
  }

  private get d() {
    return this.list[this.i];
  }

  /** The sim asks: can he leave his feet? */
  get air() {
    return this.wait <= 0 && !!this.d.air;
  }

  /** Buttons that do anything right now. */
  get on() {
    return this.wait > 0 ? '' : this.d.on;
  }

  get hits() {
    return this.d.title === 'HIT';
  }

  get card(): Card {
    const d = this.d;
    return { n: this.i, of: this.list.length, title: this.title, line: this.line, key: this.wait > 0 ? null : this.key, ring: this.wait > 0 || this.flew ? undefined : d.ring, blind: d.title === 'SHOOT' };
  }

  /** The dodge drill slows right down as he winds up, till you go; the dive does once you're close enough to jump. */
  slow(s: S): boolean {
    if (this.air) return !this.flew && leapOk(s, s.P[ME], 9);
    if (this.d.title !== 'DODGE' || this.wait > 0 || this.dodged > 0) return false;
    const a = s.P[ME];
    const b = s.P[MAN];
    return b.x > a.x - 1 && Math.hypot(a.x - b.x, a.y - b.y) < SWING;
  }

  /** Lay the floor out for the current drill. */
  set(s: S, keep = '') {
    const d = this.d;
    this.t = 0;
    this.wait = 0;
    this.redo = false;
    this.green = false;
    this.dodged = 0;
    this.flew = false;
    this.title = d.title;
    this.line = keep || d.say[this.touch ? 0 : 1];
    this.key = d.key;
    this.cuts++;
    layOut(s, d.men, d.ball, ME);
  }

  /** After each tick. Returns what to shout, if anything ('!' in front when it's another go). */
  see(s: S): string | null {
    // no clocks in school
    s.sc = 30;
    s.eight = 8;
    s.crossed = true;
    s.grit[0] = s.grit[1] = 0;
    s.rat[0] = s.rat[1] = 0;
    if (this.over) return null;
    this.t += DT;
    if (this.wait > 0) {
      this.wait -= DT;
      if (this.wait <= 0) {
        if (this.redo) this.set(s, this.said);
        else if (this.i + 1 < this.list.length) {
          this.i++;
          this.tries = 0;
          this.set(s);
        } else this.over = true;
      }
      return null;
    }
    const d = this.d;
    let r = d.see(this, s, s.ev);
    // stuck for a while: lay it out again rather than leave anybody wandering
    if (!r && this.t > 30) r = '!' + d.say[this.touch ? 0 : 1];
    if (!r) return null;
    this.redo = r[0] === '!';
    // nobody gets stuck in school: a few goes at it and we move on
    if (this.redo && ++this.tries >= 3) {
      this.redo = false;
      r = 'GOOD ENOUGH';
    }
    this.said = this.redo ? r.slice(1) : r;
    // a goal gets its moment
    this.wait = this.redo ? 0.9 : s.phase === PH.GOAL ? 2.2 : 1.15;
    return r;
  }

  /** The sim asks this for everyone who isn't you (goalies look after themselves). */
  think(s: S, p: P, it: Intent) {
    if (this.wait <= 0) this.d.think?.(this, s, p, it);
  }
}
