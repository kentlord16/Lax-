// Somebody playing RAPID FIRE: npx vite-node scripts/rapidbot.ts [goes] [skill 0..1 csv] [seed]
// How good a thumb scores what, and which chances are too easy or too hard.
import { TEAMS } from '../src/data/teams';
import { LOOKS, Rapid, medalsFor } from '../src/rapid';
import { cfgForDifficulty, createState, step } from '../src/sim/sim';
import { BM, DT, GOAL_X, PH, PS, noInput } from '../src/sim/types';
import { leapU } from '../src/sim/air';
import { perfectWin } from '../src/sim/traits';
import { goalieOf, nearestOpp, shotProb } from '../src/sim/util';

const N = +(process.argv[2] || 20);
const SK = (process.argv[3] || '0.15,0.45,0.75,1').split(',').map(Number);
const S0 = +(process.argv[4] || 1);
for (const sk of SK) {
  const sc: number[] = [];
  let goals = 0, shots = 0, n = 0, best = 0, secs = 0;
  const by: Record<string, [number, number, number]> = {};
  const why: Record<string, number> = {};
  for (let g = 0; g < N; g++) {
    const cfg = cfgForDifficulty(1, 60, true);
    const R = new Rapid(S0 + g * 131, [TEAMS[0], TEAMS[1]], 0, true);
    cfg.rapid = R;
    if (process.env.ONE) (R as unknown as { draw: () => unknown }).draw = () => LOOKS.find((l) => l.id === process.env.ONE);
    if (process.env.AT) R.n = +process.env.AT;
    const s = createState(cfg, [TEAMS[0], TEAMS[1]], 5);
    let rs = 77 + g;
    const rnd = () => ((rs = (rs * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    R.start(s);
    let wait = 0, side = 0, rel = 0.9, was = -1, held = 0;
    // a slow thumb sees it late, lets go early or late, and doesn't always pick the right corner
    const slow = 0.42 - 0.27 * sk;
    const wob = 0.26 - 0.2 * sk;
    for (let k = 0; k < 60 * 240 && !R.over; k++) {
      const i = noInput();
      const me = s.P[s.ctrl[0]];
      const b = s.ball;
      if (R.cuts !== was) {
        was = R.cuts;
        wait = slow + rnd() * 0.15;
        rel = -1;
        held = 0;
      }
      wait -= DT;
      if (R.live && wait <= 0 && s.phase === PH.PLAY) {
        const d = Math.hypot(GOAL_X - me.x, me.y);
        const opp = nearestOpp(s, me, 0);
        const run = (x: number, y: number) => {
          const l = Math.hypot(x - me.x, y - me.y) || 1;
          i.mx = (x - me.x) / l;
          i.my = (y - me.y) / l;
          i.spr = true;
        };
        const aim = () => {
          if (!side) side = rnd() < 0.55 + 0.45 * sk ? (goalieOf(s, 1).y > me.y * 0.12 ? -1 : 1) : rnd() < 0.5 ? 0.2 : -0.2;
          i.ay = side * (0.75 + 0.25 * rnd());
          i.az = rnd() < 0.3 + sk * 0.6 ? 0.9 : 0;
        };
        if (me.st === PS.LEAP) {
          i.b = leapU(me) < 0.5;
          aim();
        } else if (b.owner === me.id) {
          const [lo, hi] = perfectWin(me);
          const mate = s.P.find((q) => q.team === 0 && q !== me && !q.gk && q.st === PS.FREE && Math.hypot(GOAL_X - q.x, q.y) < 32 && nearestOpp(s, q, 0).d > 7);
          const from = R.look.id === 'far' ? 40 : 24;
          if (me.charge > 0 || (d < from && (opp.d > 4.5 || d < 13 || rnd() < 0.05))) {
            if (rel < 0) rel = (lo + hi) / 2 + (rnd() - 0.5) * 2 * wob;
            i.b = me.charge < rel;
            i.mx = 0.4;
            aim();
          } else if (mate && opp.d < 9 && opp.p && opp.p.x > me.x - 1 && rnd() < 0.05 + 0.15 * sk) {
            i.a = true;
            i.to = mate.id;
            rel = -1;
            side = 0;
          } else if (R.look.id === 'pick' && s.P.some((q) => q.team === 0 && q.set && q.x > me.x - 1.5)) {
            const q = s.P.find((q) => q.team === 0 && q.set)!;
            run(q.x + 1.5, q.y + Math.sign(q.y - me.y) * 3.3);
          } else {
            run(GOAL_X - 8, me.y * 0.4);
            if (opp.p && opp.p.x > me.x && opp.d < 8) i.my += me.y > opp.p.y ? 0.8 : -0.8;
            // (round him: a spin once he's close enough to bite)
            if (opp.p && opp.p.x > me.x && opp.d < 5.5 && rnd() < 0.02 + 0.12 * sk) {
              i.my = me.y > opp.p.y ? 1 : -1;
              i.mx = 0.55;
              i.c = true;
            }
            if (opp.p && opp.p.st === PS.CHECK && opp.d < 7 && rnd() < 0.05 + 0.4 * sk) i.c = true;
          }
        } else if (b.mode === BM.PASS && b.tgt === me.id) {
          held += DT;
          run(me.x + 4, me.y * 0.8);
          i.spr = false;
          if (held > slow * 0.4) {
            i.b = true;
            aim();
          }
        } else if (b.mode === BM.LOOSE) run(b.x + b.vx * 0.2, b.y + b.vy * 0.2);
        else if (b.owner >= 0 && b.owner < 5) run(me.x + 3, me.y * 0.7), (i.spr = false);
      } else {
        side = 0;
        rel = -1;
      }
      // (the picture stops for a beat at the start of each one)
      const look = R.look.id;
      const pg = me.charge > 0 || b.mode === BM.PASS ? shotProb(s, me, me.charge || 0.6, (i.ay || 0) * 2.9, b.mode === BM.PASS) : 0;
      const wasCh = me.charge;
      step(s, [i, noInput()]);
      if (process.env.LOG === '2' && k % 9 === 0 && R.live) console.log('  ', R.n, R.lt.toFixed(2), s.P.filter((p) => p.st !== 7).map((p) => `${p.id}${p === me ? '*' : ''}(${p.x.toFixed(0)},${p.y.toFixed(0)})${p.st || ''}`).join(' '), `b${s.ball.owner}m${s.ball.mode}`, `in ${i.mx.toFixed(1)},${i.my.toFixed(1)}${i.a ? ' A' : ''}${i.b ? ' B' : ''}${i.c ? ' C' : ''}`, s.ev.map((e) => e.k).join(' '));
      if (process.env.LOG) {
        const e = s.ev.find((e) => e.k === 'shot' && e.t === 0);
        if (e) console.log(look, R.lt.toFixed(2), `from ${(GOAL_X - me.x).toFixed(0)},${me.y.toFixed(0)}`, `charge ${wasCh.toFixed(2)}`, `opp ${nearestOpp(s, me, 0).d.toFixed(1)}`, `goalie ${goalieOf(s, 1).y.toFixed(1)} st${goalieOf(s, 1).st}`, `aim ${(i.ay || 0).toFixed(2)}`, `pg ${pg.toFixed(2)}`, e.s, 'out', s.ball.out);
      }
      secs += DT;
      const q = R.see(s);
      for (const e of q) {
        by[look] ??= [0, 0, 0];
        if (e.k === 'goal') (by[look][0]++, by[look][1]++, (by[look][2] += R.lt));
        if (e.k === 'miss') (by[look][1]++, (why[e.why] = (why[e.why] || 0) + 1));
      }
    }
    sc.push(R.score);
    goals += R.goals;
    shots += R.shots;
    n += R.n;
    best += R.best;
  }
  sc.sort((a, b) => a - b);
  console.log(`skill ${sk}: score ${sc[0]} · ${sc[Math.floor(N * 0.25)]} · ${sc[Math.floor(N / 2)]} · ${sc[Math.floor(N * 0.75)]} · ${sc[N - 1]}  medals ${(sc.reduce((a, v) => a + medalsFor(v), 0) / N).toFixed(1)}  goals ${(goals / N).toFixed(1)}/${(n / N).toFixed(1)} shots ${(shots / N).toFixed(1)} best run ${(best / N).toFixed(1)}  ${(secs / N).toFixed(0)}s`);
  console.log('   ' + LOOKS.map((l) => (by[l.id] ? `${l.id} ${Math.round((100 * by[l.id][0]) / by[l.id][1])}% (${by[l.id][1]}) ${(by[l.id][2] / Math.max(1, by[l.id][0])).toFixed(1)}s` : `${l.id} -`)).join('  '));
  console.log('   ' + Object.entries(why).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join('  '));
}
