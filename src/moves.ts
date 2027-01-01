// The Playbook: every move in the game, each one with a script that does it. The same few seconds run two ways:
// a man worked by the script, so you can see how it's done and what his thumbs are up to, and then you.
// Pure: the sim and nothing else. Match runs it, ui/playbook.ts draws the thumbs and the chalk.
import { TEAMS } from './data/teams';
import { type Card, type Key, type Teacher, layOut } from './school';
import { awayFrom, leapOk, leapU } from './sim/air';
import { cfgForDifficulty, createState, setupFaceoff, step } from './sim/sim';
import { BM, DT, type Ev, HW, type Input, type Intent, LIFT, LIFT_REACH, type P, PH, PS, RAGE_AT, type S, SNAP, type TeamDef, noInput } from './sim/types';
import { blockLane } from './sim/util';

const ME = 0;
const MATE = 1;
const MAN = 6;
const PI = Math.PI;

export const CATS = ['ATTACK', 'DEFEND', 'GO OFF'] as const;

export interface Move {
  id: string;
  cat: 0 | 1 | 2;
  title: string;
  /** What it gets you. */
  why: string;
  /** What to do, on glass and on keys. */
  say: [string, string];
  key: Key;
  /** Buttons that work in this one. */
  on: string;
  air?: boolean;
  ring?: [number, number];
  /** id: [x, y, facing] for the men in it. */
  men: Record<number, [number, number, number]>;
  ball: number;
  /** Bars of GRIT to start with. */
  grit?: number;
  /** It starts with a face-off. */
  draw?: boolean;
  /** Seconds before it's laid out again. */
  len?: number;
  /** Everybody but the man you steer. */
  think?: (c: Coach, s: S, p: P, it: Intent) => void;
  /** The script's hands: what they do this tick. */
  thumb: (c: Coach, s: S, i: Input) => void;
  /** Slow it down here: this is the moment. */
  slow?: (c: Coach, s: S) => boolean;
  /** What to shout when it's done; with '!' in front it's another go, and why. */
  see: (c: Coach, s: S, evs: Ev[]) => string | null;
}

type At = { x: number; y: number };
const far = (a: At, b: At) => Math.hypot(a.x - b.x, a.y - b.y);
/** Point the stick (or a man) from here to there. */
const go = (i: { mx: number; my: number }, from: At, x: number, y: number, k = 1) => {
  const d = Math.hypot(x - from.x, y - from.y) || 1;
  i.mx = ((x - from.x) / d) * k;
  i.my = ((y - from.y) / d) * k;
};
const goalie: [number, number, number] = [85, 0, PI];
const ours: [number, number, number] = [-85, 0, 0];
/** Wind up and let it go in the green. */
const shoot = (s: S, i: Input) => {
  i.b = s.P[s.ctrl[0]].charge < 0.88;
};
/** Comes and gets whoever has it, and swings when he's close. */
const hunt = (c: Coach, s: S, p: P, it: Intent, k = 0.7, swing = 4.6) => {
  const b = s.P[ME];
  const d = far(b, p);
  const lead = Math.min(0.6, d / 34);
  go(it, p, b.x + b.vx * lead, b.y + b.vy * lead, k);
  it.spr = d > 14;
  if (d < swing && c.t > 0.8 && s.ball.owner === ME) it.check = true;
};

export const MOVES: Move[] = [
  {
    id: 'fake',
    cat: 0,
    title: 'PUMP FAKE',
    why: 'He bites. Half the net opens up.',
    say: ['Tap SHOOT and the goalie bites. Then hold it and go the other way.', 'Tap K and the goalie bites. Then hold it and go the other way.'],
    key: 'b',
    on: 'b',
    men: { [ME]: [60, -5, 0], 11: goalie },
    ball: ME,
    thumb: (c, s, i) => {
      if (!c.n) {
        i.my = c.t > 0.5 ? 0.7 : 0;
        i.b = c.t > 0.8 && c.t < 0.87;
      } else if (c.since > 0.16) {
        i.my = -0.85;
        if (c.since > 0.26) shoot(s, i);
      }
    },
    slow: (c) => c.n === 1 && c.since < 0.3,
    see: (c, s, evs) => {
      for (const e of evs) {
        if (e.k === 'fake') c.step(1, 'He went for it. Now the other corner.');
        if (e.k === 'goal') return c.n ? 'SOLD IT' : '!Good goal. Now tap SHOOT first and make him bite.';
      }
      if (s.P[ME].x > 82 || s.P[ME].x < 34) return '!Closer in. He only bites when he believes it.';
      return null;
    },
  },
  {
    id: 'qs',
    cat: 0,
    title: 'QUICK-STICK',
    why: 'In and out before the goalie can move.',
    say: ['PASS, then hold SHOOT while it is still in the air.', 'Press J, then hold K while it is still in the air.'],
    key: 'b',
    on: 'ab',
    men: { [ME]: [50, -17, 0.4], [MATE]: [66, 12, -2.4], [MAN]: [57, -12, PI], 11: goalie },
    ball: ME,
    think: (_c, s, p, it) => {
      if (p.id === MAN && far(p, s.P[ME]) > 5 && s.ball.owner === ME) go(it, p, s.P[ME].x, s.P[ME].y, 0.35);
    },
    thumb: (c, s, i) => {
      const b = s.ball;
      if (b.owner === ME) {
        go(i, s.P[ME], s.P[MATE].x, s.P[MATE].y, c.t > 0.45 ? 0.6 : 0);
        i.a = c.t > 0.85;
      } else if (b.mode === BM.PASS || b.owner === MATE) {
        i.b = b.life > 0.06;
        i.my = -0.6;
      }
    },
    slow: (_c, s) => s.ball.mode === BM.PASS && s.ball.fromTeam === 0,
    see: (c, s, evs) => {
      for (const e of evs) {
        if (e.k === 'pass' && e.p === ME) c.step(1, c.touch ? 'Hold SHOOT. Now, before it lands.' : 'Hold K. Now, before it lands.');
        if (e.k === 'shot' && e.s?.includes('qs')) c.step(2);
        if (e.k === 'goal') return c.n === 2 ? 'IN AND OUT' : '!It went in. Now have SHOOT down before he catches it.';
      }
      if (s.ball.owner >= 6) return '!They got it. Point at your open man first.';
      return null;
    },
  },
  {
    id: 'call',
    cat: 0,
    title: 'CALL FOR IT',
    why: 'Get open, get it, one-time it.',
    say: ['He has it, you are open. Hold SHOOT: it comes to you and goes straight in.', 'He has it, you are open. Hold K: it comes to you and goes straight in.'],
    key: 'b',
    on: 'ab',
    men: { [ME]: [64, -13, 0.6], [MATE]: [46, 12, -0.5], [MAN]: [53, 7, PI], 11: goalie },
    ball: MATE,
    think: (_c, s, p, it) => {
      if (p.id === MATE) it.my = 0.12;
      else if (p.id === MAN && s.ball.owner === MATE && far(p, s.P[MATE]) > 5) go(it, p, s.P[MATE].x, s.P[MATE].y, 0.4);
    },
    thumb: (c, _s, i) => {
      i.b = c.t > 0.9 && c.n < 2;
      i.my = c.n ? 0.6 : 0;
    },
    slow: (_c, s) => s.ball.mode === BM.PASS && s.ball.fromTeam === 0,
    see: (c, s, evs) => {
      for (const e of evs) {
        if (e.k === 'call') c.step(1, 'Here it comes. Keep it held.');
        if (e.k === 'shot' && e.s?.includes('qs')) c.step(2);
        if (e.k === 'goal') return c.n === 2 ? 'ASKED AND ANSWERED' : '!That works. Now hold SHOOT the whole way.';
      }
      if (s.ball.owner >= 6) return '!They got it. Again.';
      return null;
    },
  },
  {
    id: 'snap',
    cat: 0,
    title: 'THE SNAP',
    why: 'Hit it as it lands. He never sees it.',
    say: ['PASS. A ring closes on your man: tap SHOOT the moment it goes green.', 'Press J. A ring closes on your man: tap K the moment it goes green.'],
    key: 'b',
    on: 'ab',
    men: { [ME]: [44, -20, 0.6], [MATE]: [68, 12, -2.5], [MAN]: [51, -15, PI], 11: goalie },
    ball: ME,
    think: (_c, s, p, it) => {
      if (p.id === MAN && far(p, s.P[ME]) > 5 && s.ball.owner === ME) go(it, p, s.P[ME].x, s.P[ME].y, 0.35);
    },
    thumb: (c, s, i) => {
      const b = s.ball;
      if (b.owner === ME) i.a = c.t > 0.85;
      else if (b.mode === BM.PASS) {
        i.b = b.eta - b.life < SNAP * 0.6;
        i.my = -0.6;
      }
    },
    slow: (_c, s) => s.ball.mode === BM.PASS && s.ball.fromTeam === 0,
    see: (c, s, evs) => {
      for (const e of evs) {
        if (e.k === 'pass' && e.p === ME) c.step(1, 'Wait for the ring…');
        if (e.k === 'shot' && c.n === 1) {
          if (!e.s?.includes(' snap')) return e.s?.includes('qs') ? '!Too soon. Wait till it’s green.' : '!Too late. Hit it as it lands.';
          c.step(2);
        }
        if (e.k === 'goal') return c.n === 2 ? 'SNAPPED IT' : '!Good goal. Now PASS, and snap the next one.';
      }
      if (s.ball.owner >= 6) return '!They got it. Again.';
      return null;
    },
  },
  {
    id: 'dive',
    cat: 0,
    title: 'THE DIVE',
    why: 'Up and over the crease, and around him.',
    say: ['Run at the net. Hold SHOOT at the ring, aim where he is not, let go.', 'Run at the net. Hold K at the ring, aim where he is not, let go.'],
    key: 'b',
    on: 'b',
    air: true,
    ring: [73, -5],
    men: { [ME]: [44, -16, 0.3], 11: goalie },
    ball: ME,
    thumb: (_c, s, i) => {
      const me = s.P[ME];
      if (me.st === PS.LEAP) {
        i.b = leapU(me) < 0.56;
        i.my = Math.sign(awayFrom(s, me)) * 0.9;
        i.mx = 0.3;
        return;
      }
      go(i, me, 77, -3.5);
      i.spr = true;
      i.b = leapOk(s, me) && me.x > 71.5;
    },
    slow: (c, s) => !c.n && leapOk(s, s.P[ME], 9),
    see: (c, s, evs) => {
      for (const e of evs) {
        if (e.k === 'leap') c.step(1, 'Where is he going? Aim the other way. Let go!');
        if (e.k === 'goal') return c.n ? 'YOU CAN FLY' : '!Good goal. Now get to the ring first, then hold SHOOT.';
      }
      if (!c.n && s.P[ME].st === PS.FREE && s.P[ME].x > 81) return '!Straight at the net, and hold SHOOT at the ring.';
      if (c.n && s.P[ME].st === PS.DOWN && s.ball.mode !== BM.SHOT && s.phase === PH.PLAY) return '!Let go before you land.';
      return null;
    },
  },
  {
    id: 'oop',
    cat: 0,
    title: 'ALLEY-OOP',
    why: 'He goes up and gets it. Bring the house down.',
    say: ['PASS as he gets to the crease, then hold SHOOT. He goes up for it.', 'Press J as he gets to the crease, then hold K. He goes up for it.'],
    key: 'a',
    on: 'ab',
    air: true,
    men: { [ME]: [54, -18, 0.6], [MATE]: [36, 15, -0.2], 11: goalie },
    ball: ME,
    think: (_c, s, p, it) => {
      // off he goes to the front of the net, and there he waits if it never comes
      if (p.id === MATE && far(p, { x: 88, y: 0 }) > 12.5) go(it, p, 88, 0, s.ball.owner === ME ? 0.95 : 1);
    },
    thumb: (_c, s, i) => {
      const b = s.ball;
      const m = s.P[MATE];
      if (b.owner === ME) {
        const d = far(m, { x: 88, y: 0 });
        if (d < 26) go(i, s.P[ME], m.x, m.y, 0.35);
        i.a = d < 20.5;
      } else if (m.st === PS.LEAP) {
        i.b = b.owner !== MATE || leapU(m) < 0.5;
        i.my = Math.sign(awayFrom(s, m)) * 0.9;
      } else {
        go(i, m, 88, 0);
        i.b = b.life > 0.05;
      }
    },
    slow: (_c, s) => (s.ball.mode === BM.PASS && s.ball.fromTeam === 0) || (s.ball.owner === ME && Math.abs(far(s.P[MATE], { x: 88, y: 0 }) - 20) < 3),
    see: (c, s, evs) => {
      for (const e of evs) {
        if (e.k === 'pass' && e.p === ME) c.step(1, 'Run him at the net and hold SHOOT.');
        if (e.k === 'leap') c.step(e.v ? 3 : 2);
        if (e.k === 'goal') return e.s?.includes('oop') ? 'BRING THE HOUSE DOWN' : c.n === 2 ? '!He had it already. Hold SHOOT while it is in the air.' : '!It counts. Now have SHOOT down before it gets to him.';
      }
      if (!c.n && far(s.P[MATE], { x: 88, y: 0 }) < 13) return '!Sooner. Hit him on the way in.';
      if (s.ball.owner >= 6 || (c.n && s.ball.mode === BM.LOOSE)) return '!Off his stick. Again.';
      return null;
    },
  },
  {
    id: 'btb',
    cat: 0,
    title: 'BEHIND THE BACK',
    why: 'Running away from it, and the goalie never sees it.',
    say: ['Run AWAY from the net and give SHOOT a quick flick.', 'Run AWAY from the net and give K a quick flick.'],
    key: 'b',
    on: 'b',
    men: { [ME]: [73, -9, 2.8], [MAN]: [79, -15, PI], 11: goalie },
    ball: ME,
    think: (_c, s, p, it) => {
      if (p.id === MAN && s.ball.owner === ME && far(p, s.P[ME]) > 5.5) go(it, p, s.P[ME].x, s.P[ME].y, 0.75);
    },
    thumb: (c, s, i) => {
      if (c.n) return;
      i.mx = c.t > 0.3 ? -0.97 : 0;
      i.my = c.t > 0.3 ? 0.25 : 0;
      i.spr = c.t > 0.3;
      i.b = c.t > 0.85 && s.P[ME].charge < 0.4;
    },
    slow: (c, s) => !c.n && s.P[ME].charge > 0,
    see: (c, s, evs) => {
      for (const e of evs) {
        if (e.k === 'shot') c.step(e.s?.includes('btb') ? 1 : 2);
        if (e.k === 'goal') return c.n === 1 ? 'NEVER EVEN LOOKED' : '!Away from the net, at a run, and only a flick.';
      }
      if (s.P[ME].x < 48) return '!Too far out. Flick it sooner.';
      return null;
    },
  },
  {
    id: 'ankles',
    cat: 0,
    title: 'ANKLE BREAKER',
    why: 'He swings, you are gone, he is on the floor.',
    say: ['Let him come. DODGE the moment he swings.', 'Let him come. Press L the moment he swings.'],
    key: 'c',
    on: 'c',
    men: { [ME]: [14, 5, 0], [MAN]: [42, -8, PI], 11: goalie },
    ball: ME,
    think: (c, s, p, it) => {
      if (p.id === MAN && !(p.x < s.P[ME].x - 3)) hunt(c, s, p, it, far(p, s.P[ME]) > 12 ? 0.85 : 0.6);
    },
    thumb: (c, s, i) => {
      i.mx = c.t > 0.3 ? 0.85 : 0;
      i.c = s.P[MAN].st === PS.CHECK;
      if (c.n) i.spr = true;
    },
    slow: (c, s) => !c.n && s.P[MAN].x > s.P[ME].x - 1 && far(s.P[ME], s.P[MAN]) < 6.4,
    see: (c, s, evs) => {
      for (const e of evs) {
        if (e.k === 'ankles') return 'BROKE HIS ANKLES';
        if (e.k === 'dodge' && e.p === ME) c.step(1);
        if (e.k === 'strip' || e.k === 'hit') return '!He got you. A beat sooner.';
      }
      if (c.n && c.since > 0.7) return '!Too early. Wait till his stick moves.';
      if (s.P[ME].x > s.P[MAN].x + 5 || s.P[ME].x < -30) return '!Run right at him.';
      return null;
    },
  },
  {
    id: 'screen',
    cat: 0,
    title: 'USE THE PICK',
    why: 'He runs into a wall. You walk in.',
    say: ['Hold it a second. A teammate stands in his way: run off his shoulder.', 'Hold it a second. A teammate stands in his way: run off his shoulder.'],
    key: 'stick',
    on: 'b',
    men: { [ME]: [47, -13, 0.2], [MATE]: [70, 7, 2.8], [MAN]: [52.5, -11, 2.9], 11: goalie },
    ball: ME,
    think: (c, s, p, it) => {
      const me = s.P[ME];
      const man = s.P[MAN];
      if (p.id === MAN && !(c.n === 2 && c.since < 0.5)) {
        // stays between you and the net, a stick away
        const d = far(me, { x: 88, y: 0 }) || 1;
        const k = Math.min(1, 5.4 / d);
        const x = me.x + (88 - me.x) * k;
        const y = me.y - me.y * k;
        go(it, p, x, y, Math.min(1, far(p, { x, y }) / 2.5));
        it.spr = far(p, { x, y }) > 6;
      }
      if (p.id === MATE) {
        const at = { x: man.x + 0.3, y: man.y + 3.6 };
        if (p.set) {
          if (c.n > 1 && c.since > 0.5) p.set = false;
        } else if (c.n < 2) {
          go(it, p, at.x, at.y, Math.min(1, far(p, at) / 5));
          if (far(p, at) < 0.9) {
            p.set = true;
            c.step(1, 'There he is. Go! Right off his shoulder.');
          }
        } else if (c.n > 1) go(it, p, 78, 8, 0.8);
      }
    },
    thumb: (c, s, i) => {
      const me = s.P[ME];
      const m = s.P[MATE];
      if (c.n && c.since > (c.n > 1 ? -1 : 0.35) && me.x < 54) go(i, me, 54.5, Math.min(m.y, -7) + 3.6);
      else if (me.x >= 54) {
        go(i, me, 84, 4);
        if (c.n === 2 && me.x > 57) {
          i.my = -0.8;
          shoot(s, i);
        }
      }
    },
    slow: (c, s) => c.n === 1 && far(s.P[ME], s.P[MATE]) < 6.5,
    see: (c, s, evs) => {
      for (const e of evs) {
        if (e.k === 'pick' && e.p === MATE && s.P[ME].x > 49) c.step(2, 'He is stuck. In you go!');
        if (e.k === 'strip' || (e.k === 'hit' && e.p2 === ME)) return '!Closer to your teammate. Brush right past him.';
        if (e.k === 'goal') return c.n === 2 ? 'WIDE OPEN' : '!It counts. Now run your man into the pick first.';
      }
      if (c.n < 2 && s.P[ME].x > s.P[MATE].x + 9) return '!Go past your teammate, close enough to touch him.';
      return null;
    },
  },
  {
    id: 'spin',
    cat: 0,
    title: 'WALL SPIN',
    why: 'He has you pinned. No he does not.',
    say: ['Run along the boards. As he pins you, DODGE and roll off them.', 'Run along the boards. As he pins you, press L and roll off them.'],
    key: 'c',
    on: 'c',
    men: { [ME]: [0, -38, 0], [MAN]: [40, -24, PI], 11: goalie },
    ball: ME,
    think: (c, s, p, it) => {
      if (p.id === MAN && p.x > s.P[ME].x - 2) hunt(c, s, p, it, far(p, s.P[ME]) > 12 ? 0.9 : 0.55, 3.9);
    },
    thumb: (c, s, i) => {
      i.mx = c.t > 0.3 ? 0.97 : 0;
      i.my = c.t > 0.3 && !c.n ? -0.2 : 0;
      i.spr = c.n > 0;
      i.c = far(s.P[ME], s.P[MAN]) < 5.4;
    },
    slow: (c, s) => !c.n && s.P[ME].y < -HW + 5.4 && far(s.P[ME], s.P[MAN]) < 6.6,
    see: (c, s, evs) => {
      const me = s.P[ME];
      for (const e of evs) {
        if (e.k === 'dodge' && e.p === ME) {
          if (e.s !== 'wall') return '!Get tight to the boards first, on the run.';
          c.step(1, 'Off the wall. Go!');
        }
        if (e.k === 'strip' || e.k === 'hit') return '!Pinned. Spin a beat sooner.';
      }
      if (c.n && me.x > s.P[MAN].x + 3 && c.since > 0.35) return 'OFF THE WALL';
      if (me.x > 74 || (!c.n && me.x > s.P[MAN].x + 5)) return '!Let him pin you first.';
      return null;
    },
  },
  {
    id: 'hit',
    cat: 1,
    title: 'BIG HIT',
    why: 'Ball out, crowd up. Into the boards hurts more.',
    say: ['Run at the man with the ball and tap HIT.', 'Run at the man with the ball and press L.'],
    key: 'c',
    on: 'c',
    men: { [ME]: [-34, 0, 0], [MAN]: [14, -34, PI], 5: ours },
    ball: MAN,
    think: (_c, s, p, it) => {
      if (p.id === MAN && s.ball.owner === MAN) go(it, p, -70, -37, 0.8);
    },
    thumb: (_c, s, i) => {
      const me = s.P[ME];
      const m = s.P[MAN];
      if (s.ball.owner !== MAN) return;
      const lead = Math.min(0.9, far(me, m) / 38);
      go(i, me, m.x + m.vx * lead, m.y + m.vy * lead);
      i.spr = far(me, m) > 9;
      i.c = far(me, m) < 8;
    },
    slow: (c, s) => c.watch && s.ball.owner === MAN && far(s.P[ME], s.P[MAN]) < 9.5,
    see: (_c, s, evs) => {
      for (const e of evs) if (e.k === 'hit' && e.p === ME) return e.s === 'boards' ? 'THROUGH THE BOARDS' : 'FLATTENED';
      if (s.P[MAN].x < -62) return '!He got by you. Cut him off.';
      return null;
    },
  },
  {
    id: 'poke',
    cat: 1,
    title: 'STICK CHECK',
    why: 'Quick and safe. A man winding up cannot protect it.',
    say: ['Get close. CHECK as he winds up to shoot.', 'Get close. Press K as he winds up to shoot.'],
    key: 'b',
    on: 'b',
    men: { [ME]: [-68, 9, -0.4], [MAN]: [-48, -5, PI], 5: ours },
    ball: MAN,
    think: (c, s, p, it) => {
      if (p.id !== MAN || s.ball.owner !== MAN) return;
      if (c.t < 1.1) it.mx = -0.3;
      else if (p.charge < 1) it.charge = true;
      else {
        it.shoot = true;
        it.aimY = 0.8;
      }
    },
    thumb: (_c, s, i) => {
      const me = s.P[ME];
      const m = s.P[MAN];
      if (s.ball.owner !== MAN) return;
      if (far(me, m) > 3.6) go(i, me, m.x, m.y, 0.85);
      i.b = m.charge > 0.12 && far(me, m) < 4.7;
    },
    slow: (_c, s) => s.P[MAN].charge > 0.05 && far(s.P[ME], s.P[MAN]) < 8,
    see: (_c, s, evs) => {
      for (const e of evs) {
        if (e.k === 'strip' && e.p === ME) return 'PICKED HIS POCKET';
        if (e.k === 'shot' && e.t === 1) return '!He got it off. Swing while he winds up.';
      }
      return s.P[ME].x > -30 ? '!Get to him.' : null;
    },
  },
  {
    id: 'lift',
    cat: 1,
    title: 'LIFT HIS STICK',
    why: 'He lets go, and there is nothing in it.',
    say: ['Get right up to him. CHECK as the ring around him goes green.', 'Get right up to him. Press K as the ring around him goes green.'],
    key: 'b',
    on: 'b',
    men: { [ME]: [-70, 10, -0.6], [MAN]: [-52, -6, PI], 5: ours },
    ball: MAN,
    think: (c, s, p, it) => {
      if (p.id !== MAN || s.ball.owner !== MAN) return;
      p.aiCharge = c.t < 1.15 ? 0 : 0.98;
      if (c.t < 1.15) it.mx = -0.25;
      else if (p.charge < 0.98) it.charge = true;
      else {
        it.shoot = true;
        it.aimY = -0.8;
      }
    },
    thumb: (_c, s, i) => {
      const me = s.P[ME];
      const m = s.P[MAN];
      if (s.ball.owner !== MAN) return;
      if (far(me, m) > 4) go(i, me, m.x - 1, m.y + 1, 0.9);
      i.b = m.charge > 0.98 - ((LIFT * 0.6) / 0.8) && far(me, m) < LIFT_REACH;
    },
    slow: (_c, s) => s.P[MAN].charge > 0.3 && far(s.P[ME], s.P[MAN]) < 9,
    see: (_c, s, evs) => {
      for (const e of evs) {
        if (e.k === 'lift' && e.p === ME) return 'NOTHING IN IT';
        if (e.k === 'strip' && e.p === ME) return '!That works too, but he saw it coming. Wait for green.';
        if (e.k === 'shot' && e.t === 1) return '!Too late. CHECK as it goes green.';
      }
      return s.P[ME].x > -30 ? '!Get to him.' : null;
    },
  },
  {
    id: 'pick',
    cat: 1,
    title: 'PICK IT OFF',
    why: 'Their pass, your ball, and nobody back.',
    say: ['Get in the lane. CHECK as the pass goes by.', 'Get in the lane. Press K as the pass goes by.'],
    key: 'b',
    on: 'b',
    len: 14,
    men: { [ME]: [-50, 1, 0], [MAN]: [-36, -10.5, 1.5], [MAN + 1]: [-36, 10.5, -1.5], 5: ours },
    ball: MAN,
    think: (c, s, p, it) => {
      // the two of them play catch until you break it up
      if (s.ball.owner !== p.id || p.team === 0 || c.since < 1.25) return;
      it.pass = true;
      it.passTo = p.id === MAN ? MAN + 1 : MAN;
    },
    thumb: (c, s, i) => {
      const me = s.P[ME];
      const b = s.ball;
      if (c.t < 0.4 || b.owner === ME) return;
      const d = Math.hypot(me.x + 37.5, me.y);
      if (d > 0.8) go(i, me, -37.5, 0, Math.min(0.8, d / 3));
      i.b = b.mode === BM.PASS && b.fromTeam === 1 && d < 3 && b.life > 0.03;
    },
    slow: (_c, s) => s.ball.mode === BM.PASS && s.ball.fromTeam === 1 && far(s.ball, s.P[ME]) < 14,
    see: (c, s, evs) => {
      for (const e of evs) {
        if (e.k === 'catch' && e.p !== undefined && e.p >= 6) c.step(c.n + 1);
        if (e.k === 'intercept' && e.p === ME) return 'THAT IS YOURS NOW';
        if (e.k === 'block' && e.p === ME) return 'NOT ON YOUR FLOOR';
      }
      return s.ball.mode === BM.LOOSE && c.t > 2 ? '!Dropped it. Again.' : null;
    },
  },
  {
    id: 'lay',
    cat: 1,
    title: 'LAY OUT',
    why: 'Put your body in front of it.',
    say: ['Get between him and the net. HIT as he winds up.', 'Get between him and the net. Press L as he winds up.'],
    key: 'c',
    on: 'c',
    men: { [ME]: [-72, 6, 0], [MAN]: [-50, -7, PI], 5: ours },
    ball: MAN,
    think: (c, s, p, it) => {
      if (p.id !== MAN || s.ball.owner !== MAN || c.t < 1.2) return;
      if (p.charge < 0.98) it.charge = true;
      else {
        it.shoot = true;
        it.aimY = 0.5;
        it.aimZ = -0.7;
      }
    },
    thumb: (_c, s, i) => {
      const me = s.P[ME];
      if (me.st !== PS.FREE || s.ball.owner !== MAN) return;
      const d = Math.hypot(me.x + 62.5, me.y + 4.6);
      if (d > 0.7) go(i, me, -62.5, -4.6, Math.min(0.8, d / 3));
      i.c = s.P[MAN].charge > 0.5 && !!blockLane(s, me);
    },
    slow: (_c, s) => !!blockLane(s, s.P[ME]),
    see: (_c, _s, evs) => {
      for (const e of evs) {
        if (e.k === 'block' && e.p === ME) return 'NOTHING GETS THROUGH';
        if (e.k === 'hit' && e.p === ME) return '!That will do it too. But wait till he winds up, then HIT.';
        if (e.k === 'goal' || e.k === 'save') return '!Down sooner. The second he winds up.';
      }
      return null;
    },
  },
  {
    id: 'read',
    cat: 1,
    title: 'READ HIM',
    why: 'He is in alone and you are the goalie. Rob him.',
    say: ['Wait for him to lean. Push the stick the same way.', 'Wait for him to lean. Hold A or D the same way.'],
    key: 'stick',
    on: '',
    air: true,
    men: { [ME]: [-52, 22, PI], [MAN]: [-40, -9, PI], 5: ours },
    ball: MAN,
    think: (c, s, p, it) => {
      if (p.id !== MAN || s.ball.owner !== MAN || p.st !== PS.FREE) return;
      // a different side most times
      p.aiAim = [0.85, -0.85, -0.85, 0.85, -0.85, 0.85, 0.85][c.go % 7];
      p.aiCharge = 0.74;
      go(it, p, -76, p.aiAim * 3);
      it.spr = true;
      it.leap = leapOk(s, p) && far(p, { x: -88, y: 0 }) < 17;
    },
    thumb: (_c, s, i) => {
      if (s.du && s.du.t > s.du.at + 0.04) i.my = s.du.y;
    },
    see: (c, s, evs) => {
      for (const e of evs) {
        if (e.k === 'read' && s.du) c.step(s.du.t < s.du.at ? 2 : 1);
        if (e.k === 'save') return 'ROBBED HIM';
        if (e.k === 'goal') return c.n === 2 ? '!Too soon: he saw you go. Wait till he leans.' : c.n ? '!Other way. Watch his stick.' : '!You never moved. Push the stick when he leans.';
        if (e.k === 'shot' && e.t === 1) c.at = c.t;
      }
      if (s.ball.mode === BM.LOOSE && s.P[MAN].st !== PS.LEAP && c.t > 2) return 'HE MISSED. THAT COUNTS';
      return null;
    },
  },
  {
    id: 'draw',
    cat: 1,
    title: 'WIN THE DRAW',
    why: 'First touch, first shot.',
    say: ['Tap any button the moment the whistle blows. Stick back sends it to a teammate.', 'Press any key the moment the whistle blows. Back sends it to a teammate.'],
    key: 'b',
    on: 'abc',
    draw: true,
    men: { [ME]: [-2.6, 0, 0], [MATE]: [-14, -17, 0], 2: [-14, 17, 0], [MAN]: [2.6, 0, PI], [MAN + 1]: [14, 17, PI], [MAN + 2]: [14, -17, PI], 5: ours, 11: goalie },
    ball: ME,
    think: (_c, _s, p, it) => {
      if (p.id > MAN && p.id < 11) it.mx = -0.3;
    },
    thumb: (_c, s, i) => {
      if (s.phase !== PH.FACEOFF) return;
      i.mx = s.fo.wait < 0.7 ? -1 : 0;
      i.b = s.fo.wait <= 0 && s.fo.live > 0.05;
    },
    see: (c, _s, evs) => {
      for (const e of evs) {
        if (e.k === 'foEarly' && e.t === 0) c.line = 'Too soon! Wait for the whistle.';
        if (e.k === 'fo') return e.t === 0 ? 'FIRST TO IT' : c.line.startsWith('Too') ? '!Going early costs you. Wait for the whistle.' : '!He was quicker. The moment it blows.';
      }
      return null;
    },
  },
  {
    id: 'grit',
    cat: 2,
    title: 'GRIT',
    why: 'Faster, heavier, harder. All of you, for ten seconds.',
    say: ['The bar is full. Tap GRIT and go through them.', 'The bar is full. Press E and go through them.'],
    key: 'g',
    on: 'bcg',
    grit: 1,
    men: { [ME]: [26, -6, 0], [MAN]: [48, -2, PI], [MAN + 1]: [58, 10, PI], 11: goalie },
    ball: ME,
    think: (c, s, p, it) => {
      if (p.team === 1 && p.x > s.P[ME].x - 2) hunt(c, s, p, it, 0.6, 4.2);
    },
    thumb: (c, s, i) => {
      const me = s.P[ME];
      i.g = c.t > 0.8 && !c.n;
      if (!c.n || s.ball.owner !== ME) return;
      if (me.x < 60) {
        go(i, me, 66, me.x < 44 ? -20 : -9);
        i.spr = true;
      } else {
        i.my = 0.7;
        shoot(s, i);
      }
    },
    slow: (c) => c.n === 1 && c.since < 0.25,
    see: (c, s, evs) => {
      for (const e of evs) {
        if (e.k === 'grit' && e.t === 0) c.step(1, 'Ten seconds. Go and score.');
        if (e.k === 'goal') return c.n ? 'NOBODY COULD STOP THAT' : '!Your bar was full. Tap GRIT first.';
        if (e.k === 'strip' || (e.k === 'hit' && e.p2 === ME)) return c.n ? '!They got you. Keep moving.' : '!Tap GRIT before they get to you.';
      }
      return s.ball.owner >= 6 ? '!Lost it. Again.' : null;
    },
  },
  {
    id: 'rage',
    cat: 2,
    title: 'RAMPAGE',
    why: 'Sit on a full bar and it fills again, in red.',
    say: ['Two bars full. Tap GRIT: a goal on a RAMPAGE empties theirs.', 'Two bars full. Press E: a goal on a RAMPAGE empties theirs.'],
    key: 'g',
    on: 'bcg',
    grit: RAGE_AT,
    men: { [ME]: [22, 4, 0], [MAN]: [42, 4, PI], [MAN + 1]: [52, -8, PI], [MAN + 2]: [60, 6, PI], 11: goalie },
    ball: ME,
    think: (c, s, p, it) => {
      if (p.team === 1 && p.x > s.P[ME].x - 2) hunt(c, s, p, it, 0.55, 4);
    },
    thumb: (c, s, i) => {
      const me = s.P[ME];
      i.g = c.t > 0.8 && !c.n;
      if (!c.n || s.ball.owner !== ME) return;
      if (me.x < 58) {
        go(i, me, 66, me.x < 50 ? 21 : 9);
        i.spr = true;
      } else {
        i.my = -0.7;
        shoot(s, i);
      }
    },
    slow: (c) => c.n === 1 && c.since < 0.25,
    see: (c, s, evs) => {
      for (const e of evs) {
        if (e.k === 'grit' && e.t === 0) c.step(1, 'Nearly check-proof. Go and take their bar.');
        if (e.k === 'goal') return c.n ? 'AND THEIRS IS EMPTY' : '!Two full bars and you kept them? Tap GRIT first.';
        if (e.k === 'strip' || (e.k === 'hit' && e.p2 === ME)) return c.n ? '!Even a RAMPAGE needs its feet. Again.' : '!Tap GRIT before they get to you.';
      }
      return s.ball.owner >= 6 ? '!Lost it. Again.' : null;
    },
  },
  {
    id: 'show',
    cat: 2,
    title: 'SHOWTIME',
    why: 'Three different moves, one trip, one goal.',
    say: ['Break his ankles, pump fake, then dive and score. Any three will do.', 'Break his ankles, pump fake, then dive and score. Any three will do.'],
    key: 'c',
    on: 'bc',
    air: true,
    len: 16,
    men: { [ME]: [16, 3, 0], [MAN]: [40, -4, PI], 11: goalie },
    ball: ME,
    think: (c, s, p, it) => {
      if (p.id === MAN && p.x > s.P[ME].x - 2) hunt(c, s, p, it, far(p, s.P[ME]) > 12 ? 0.85 : 0.6);
    },
    thumb: (c, s, i) => {
      const me = s.P[ME];
      if (me.st === PS.LEAP) {
        i.b = leapU(me) < 0.56;
        i.my = Math.sign(awayFrom(s, me)) * 0.9;
      } else if (!c.n) {
        i.mx = c.t > 0.3 ? 0.85 : 0;
        i.c = s.P[MAN].st === PS.CHECK;
      } else if (c.n === 1) {
        // in to where he'll believe it
        go(i, me, 66, 5, 1);
        i.spr = me.x < 58;
        i.b = me.x > 62 && c.t % 0.4 < 0.07;
      } else {
        go(i, me, 78, 3);
        i.spr = true;
        i.b = leapOk(s, me) && me.x > 71.5;
      }
    },
    slow: (c, s) => (!c.n && s.P[MAN].x > s.P[ME].x - 1 && far(s.P[ME], s.P[MAN]) < 6.4) || (c.n > 1 && s.P[ME].st === PS.FREE && leapOk(s, s.P[ME])),
    see: (c, s, evs) => {
      for (const e of evs) {
        if (e.k === 'style' && e.t === 0) c.step(e.v ?? 1, e.v === 1 ? 'One. Now something else.' : e.v === 2 ? 'Two. One more, and score.' : 'Finish it!');
        if (e.k === 'strip' || (e.k === 'hit' && e.p2 === ME)) return '!He got you. A beat sooner.';
        if (e.k === 'goal') return c.n >= 3 ? 'IT IS SHOWTIME' : `!That was ${c.n || 'none'}. Three different moves, then the goal.`;
      }
      if (s.P[ME].st === PS.DOWN && s.ball.mode !== BM.SHOT && s.phase === PH.PLAY) return '!Let go before you land.';
      return null;
    },
  },
];

/** Everybody's the same in the Playbook, so what you saw is what you get. */
const EVEN = { spd: 80, sht: 80, pow: 80, stk: 80, def: 84, tgh: 82, gk: 80 };

export class Coach implements Teacher {
  /** Which move. */
  i = 0;
  cuts = 0;
  /** Seconds into this go, and how many goes there have been. */
  t = 0;
  go = 0;
  /** How far into the move he's got, and when he got there. */
  n = 0;
  at = 0;
  line = '';
  /** The script is doing it; otherwise you are. */
  watch = true;
  /** What the script's thumbs are up to. */
  inp = noInput();
  readonly over = false;
  readonly rings = true;
  readonly touch: boolean;
  /** You did it. */
  nail: (m: Move) => void = () => {};
  private teams: [TeamDef, TeamDef];
  private wait = 0;
  private said = '';
  private bad = 0;

  constructor(touch: boolean, teams: [TeamDef, TeamDef], i = 0) {
    this.touch = touch;
    this.teams = teams;
    this.i = i;
  }

  get m() {
    return MOVES[this.i];
  }

  get air() {
    return this.wait <= 0 && !!this.m.air;
  }

  readonly sure = true;

  get on() {
    return this.wait > 0 ? '' : this.m.on;
  }

  get hits() {
    return this.m.cat === 1 && this.m.id !== 'draw';
  }

  get hush() {
    return this.watch;
  }

  get since() {
    return this.t - this.at;
  }

  /** On to the next bit of it. */
  step(n: number, line = '') {
    if (n === this.n) return;
    this.n = n;
    this.at = this.t;
    if (line) this.line = line;
  }

  get card(): Card {
    const m = this.m;
    const idle = this.wait > 0;
    return { n: this.i, of: 0, title: m.title, line: this.line, key: idle ? null : m.key, ring: idle || this.n ? undefined : m.ring, bare: this.watch };
  }

  slow(s: S) {
    return this.wait <= 0 && !!this.m.slow?.(this, s);
  }

  /** Lay it out again from nothing, so the script goes the same way every time. */
  set(s: S) {
    const m = this.m;
    this.cuts++;
    this.t = this.n = this.at = this.wait = 0;
    this.line = this.said || m.say[this.touch ? 0 : 1];
    this.said = '';
    Object.assign(s, createState(s.cfg, this.teams, 11 + this.i * 37 + (this.watch ? this.bad : this.go) * 101));
    for (const p of s.P) {
      p.a = { ...EVEN };
      p.tr = '';
    }
    layOut(s, m.men, m.ball, ME);
    if (m.draw) {
      setupFaceoff(s);
      s.fo.wait = 1.5 + ((this.go * 0.37) % 1);
      s.fo.ai = [9, 0.42];
      s.ev.length = 0;
    }
    s.grit[0] = m.grit ?? 0;
    s.grit[1] = m.id === 'rage' ? 0.9 : 0;
  }

  /** Straight to this one, shown or played. */
  pick(s: S, i: number, watch: boolean) {
    this.i = i;
    this.watch = watch;
    this.go = this.bad = 0;
    this.said = '';
    this.set(s);
  }

  thumb(s: S): Input | null {
    if (!this.watch) return null;
    const i = (this.inp = noInput());
    if (this.wait <= 0) this.m.thumb(this, s, i);
    return i;
  }

  think(s: S, p: P, it: Intent) {
    if (this.wait <= 0) this.m.think?.(this, s, p, it);
  }

  see(s: S): string | null {
    const m = this.m;
    // no clocks in here, and nothing fills up that isn't what this one's about
    s.sc = 30;
    s.eight = 8;
    s.crossed = true;
    s.clock = s.cfg.qLen;
    s.rat[0] = s.rat[1] = 0;
    if (!m.grit) s.grit[0] = s.grit[1] = 0;
    this.t += DT;
    if (this.wait > 0) {
      this.wait -= DT;
      if (this.wait <= 0) {
        this.go++;
        this.set(s);
      }
      return null;
    }
    let r = m.see(this, s, s.ev);
    // nobody gets left wandering
    if (!r && this.t > (m.len ?? 11)) r = '!' + m.say[this.touch ? 0 : 1];
    if (!r) return null;
    const bad = r[0] === '!';
    this.wait = bad ? 1 : s.phase === PH.GOAL ? 2.1 : 1.5;
    if (bad) {
      this.bad++;
      this.said = this.watch ? '' : r.slice(1);
      if (!this.watch) this.line = this.said;
    } else if (!this.watch) this.nail(m);
    return this.watch ? null : r;
  }
}

/** The same move as somebody would chalk it on the wall: where everybody starts, who runs where, and where the ball goes. */
export interface Chalk {
  men: { id: number; x: number; y: number }[];
  runs: { id: number; p: [number, number][] }[];
  balls: { shot: boolean; a: [number, number]; b: [number, number] }[];
  /** Where it happened: a swerve, a crunch or a leap. */
  marks: { k: 'swerve' | 'crunch' | 'leap' | 'grit'; x: number; y: number }[];
}

const drawn = new Map<string, Chalk>();

/** Let the script play it once with nobody looking, and write down what happened. */
export function chalk(i: number): Chalk {
  const m = MOVES[i];
  const had = drawn.get(m.id);
  if (had) return had;
  const c = new Coach(true, [TEAMS[0], TEAMS[1]], i);
  const cfg = cfgForDifficulty(0, 60, true);
  cfg.autoSwitch = false;
  cfg.drill = c;
  const s = createState(cfg, [TEAMS[0], TEAMS[1]], 1);
  c.set(s);
  const ids = Object.keys(m.men).map(Number);
  const out: Chalk = { men: ids.map((id) => ({ id, x: s.P[id].x, y: s.P[id].y })), runs: ids.map((id) => ({ id, p: [[s.P[id].x, s.P[id].y]] })), balls: [], marks: [] };
  let from: [number, number] | null = null;
  const mark = (k: Chalk['marks'][number]['k'], p?: number) => p !== undefined && out.marks.push({ k, x: s.P[p].x, y: s.P[p].y });
  const cuts = c.cuts;
  let after = 0;
  for (let n = 0; n < 60 * 14 && after < 24; n++) {
    step(s, [c.thumb(s)!, noInput()]);
    for (const e of s.ev) {
      if (e.k === 'pass' && e.p !== undefined) from = [s.P[e.p].x, s.P[e.p].y];
      if ((e.k === 'catch' || e.k === 'intercept') && from) {
        out.balls.push({ shot: false, a: from, b: [s.ball.x, s.ball.y] });
        from = null;
      }
      if (e.k === 'shot' && e.p !== undefined) {
        const p = s.P[e.p];
        from = null;
        // (blocked or gloved, it only gets as far as whoever stopped it)
        out.balls.push({ shot: true, a: [p.x, p.y], b: [(p.team ? -1 : 1) * 88, s.ball.ty] });
      }
      if (e.k === 'block' && e.p !== undefined && out.balls.length) out.balls[out.balls.length - 1].b = [s.P[e.p].x, s.P[e.p].y];
      if (e.k === 'dodge') mark('swerve', e.p);
      if (e.k === 'leap') mark('leap', e.p);
      if (e.k === 'grit') mark('grit', e.p);
      if (e.k === 'hit' || e.k === 'strip' || e.k === 'block' || e.k === 'ankles' || e.k === 'pick') mark('crunch', e.k === 'block' ? e.p : e.p2);
    }
    c.see(s);
    if (c.cuts !== cuts) break;
    // a beat of what comes of it, then the chalk goes down
    if (c.on === '' && m.on !== '') after++;
    if (s.phase === PH.GOAL || s.phase === PH.WHISTLE) break;
    if (n % 4 === 0)
      for (const r of out.runs) {
        const p = s.P[r.id];
        const q = r.p[r.p.length - 1];
        if (p.id % 6 !== 5 && p.st !== PS.BOX && Math.hypot(p.x - q[0], p.y - q[1]) > 1.2) r.p.push([p.x, p.y]);
      }
  }
  drawn.set(m.id, out);
  return out;
}
