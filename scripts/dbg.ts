import { TEAMS } from '../src/data/teams';
import { createState, defaultCfg, step } from '../src/sim/sim';
import { PH, noInput } from '../src/sim/types';
import { shotProb, bestAim, goalieOf } from '../src/sim/util';
const cfg = defaultCfg(); cfg.human = [false, false]; cfg.lvl = [2, 2];
const s = createState(cfg, [TEAMS[4], TEAMS[5]], 501);
const inp: any = [noInput(), noInput()];
let k = 0;
while (s.phase !== PH.FINAL && k < 12) {
  const before = s.P.map(p => ({x: p.x, y: p.y, qs: p.qs}));
  step(s, inp);
  for (const e of s.ev) if (e.k === 'shot') {
    const p = s.P[e.p!]; const d = Math.hypot((p.team === 0 ? 88 : -88) - p.x, p.y);
    if (d > 40) { k++; const g = goalieOf(s, 1-p.team); console.log('far shot d', d.toFixed(0), 'pos', p.x.toFixed(0), p.y.toFixed(0), 'team', p.team, e.s, 'sc', s.sc.toFixed(1), 'est', shotProb(s, p, 0.85, bestAim(s,p)*2.1, true).toFixed(2), 'goalie', g.x.toFixed(0), g.y.toFixed(1), 'st', g.st, 'grit', s.gritT.map(v=>v.toFixed(0)).join()); }
  }
}
