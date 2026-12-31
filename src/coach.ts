// WHAT TO WORK ON: one thing out of the game just played, and the move in the Playbook that sorts it out.
// Pure: the numbers go in, a note comes out (or nothing: there isn't always something to say).
import type { TStat } from './sim/types';

export interface Seen {
  won: boolean;
  /** Yours, then theirs. */
  score: [number, number];
  ts: [TStat, TStat];
  /** What you did yourself, by the man you were steering: how many of each. */
  did: Record<string, number>;
  /** How long it went on, in seconds. */
  secs: number;
  /** It was a shootout: there's him, and there's you in net, and that's all there is to talk about. */
  so?: boolean;
}
export interface Note {
  /** The move, by its id in the Playbook. */
  move: string;
  head: string;
  say: string;
}

type Rule = (q: Seen) => { k: number; head: string; say: string } | null;

/** Each looks for its own trouble, and says how bad it is (0..1 and a bit). */
const RULES: Record<string, Rule> = {
  fake: ({ ts: [me], score, did, so }) => {
    const n = me.sog - score[0];
    if (me.sog < (so ? 3 : 7) || score[0] / me.sog > 0.52 || (did.fake || 0) > 1) return null;
    return { k: 0.5 + (n / me.sog) * 0.6, head: `THEIR GOALIE STOPPED ${n}`, say: 'He goes early if you make him. Fake it first, then shoot where he isn’t.' };
  },
  qs: ({ ts: [me], score, did }) =>
    me.sog >= 6 && score[0] / me.sog < 0.6 && !did.qs ? { k: 0.42, head: 'HE SAW THEM ALL COMING', say: 'Shoot it straight out of the air and he can’t get set.' } : null,
  snap: ({ did }) => ((did.qs || 0) >= 3 && !did.snap ? { k: 0.45, head: 'YOU’RE JUMPING THE GUN', say: 'On a one-timer, wait for the ring to go green and hit it as it lands.' } : null),
  dive: ({ did, score }) => (!did.leap ? { k: score[0] < 5 ? 0.46 : 0.3, head: 'YOU NEVER LEFT YOUR FEET', say: 'Come at the net at a run, close in, and throw yourself over the crease.' } : null),
  draw: ({ ts: [me, them] }) => {
    const n = me.fo + them.fo;
    return n >= 4 && me.fo / n < 0.4 ? { k: 0.95 - me.fo / n, head: `${me.fo} OF ${n} FACE-OFFS`, say: 'That’s the ball gone before you’ve started. There’s a knack to it.' } : null;
  },
  ankles: ({ ts: [, them], secs }) => {
    const per = them.ta / Math.max(1, secs / 90);
    return per > 1.6 ? { k: 0.4 + per * 0.13, head: `THEY TOOK IT OFF YOU ${them.ta} TIMES`, say: 'Don’t run into him. Wait till he steps in, then leave him there.' } : null;
  },
  poke: ({ ts: [me], did, score }) =>
    me.ta < 3 && score[1] >= 4 && (did.strip || 0) < 2 ? { k: 0.62, head: me.ta ? `YOU TOOK IT OFF THEM ${me.ta === 1 ? 'ONCE' : 'TWICE'}` : 'YOU NEVER TOOK IT OFF THEM', say: 'Get to his stick side and poke it loose.' } : null,
  hit: ({ ts: [me], score, did }) => (me.hits < 4 && score[1] >= 4 && !did.hit ? { k: 0.56, head: 'TOO EASY ON THEM', say: 'Put one of them on the floor. It fills your GRIT, too.' } : null),
  read: ({ score, did, so }) => (score[1] >= (so ? 2 : 6) && !did.read ? { k: 0.44 + score[1] * 0.015, head: `THEY PUT ${score[1]} PAST YOU`, say: 'You can steal one a game yourself: guess where he’s going.' } : null),
  lift: ({ ts: [, them], score, did }) =>
    score[1] >= 5 && them.shots >= 9 && !did.lift ? { k: 0.5 + score[1] * 0.01, head: `${score[1]} WENT IN`, say: 'Watch for the ring round his feet. CHECK as it goes green and he never gets it away.' } : null,
  lay: ({ ts: [, them], did }) => (them.shots >= 13 && !did.layout ? { k: 0.48, head: `THEY GOT ${them.shots} SHOTS AWAY`, say: 'Get in the lane and go down in front of one.' } : null),
  grit: ({ did }) => (did.gritReady && !did.grit ? { k: 0.66, head: 'YOU NEVER WENT OFF', say: 'That button lights up when it’s full. Press it, and everything’s harder for them.' } : null),
  oop: ({ won, did, score }) => (won && score[0] - score[1] >= 4 && !did.oop ? { k: 0.4, head: 'TIME TO SHOW OFF', say: 'Throw one over the crease for somebody to dive on to.' } : null),
  btb: ({ won, did, score }) => (won && score[0] - score[1] >= 3 && !did.btb ? { k: 0.36, head: 'GOT ANY STYLE?', say: 'Same goal, round the back. The crowd likes it, and so does your GRIT.' } : null),
};

/** What there is to be said about a shootout. */
const ALONE = ['fake', 'dive', 'read'];

/** The worst of it that you haven't already got the measure of. `was` is what it said last time: never twice running. */
export function noteFor(q: Seen, done: Record<string, unknown> = {}, was?: string): Note | null {
  let best: (Note & { k: number }) | null = null;
  for (const [move, f] of Object.entries(RULES)) {
    if (done[move] || move === was || (q.so && !ALONE.includes(move))) continue;
    const r = f(q);
    // a win wants a new trick more than it wants telling off
    const k = r ? r.k * (q.won && !['dive', 'oop', 'btb', 'qs', 'snap', 'fake'].includes(move) ? 0.7 : 1) : 0;
    if (r && k > (best?.k ?? 0)) best = { move, head: r.head, say: r.say, k };
  }
  return best && { move: best.move, head: best.head, say: best.say };
}
