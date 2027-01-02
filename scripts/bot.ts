// Dev tool: a scripted "human" (drives the real Input path) against the CPU at each difficulty.
// Run: npx vite-node scripts/bot.ts [games] [myTeam] [oppTeam]     PLAN=<defense>,<offense> (-1, 0 or 1) in front: with that plan on
import { TEAMS, starterCrew } from '../src/data/teams';
import { cfgForDifficulty, createState, step } from '../src/sim/sim';
import { BM, PH, noInput } from '../src/sim/types';

const N = +(process.argv[2] || 6);
const A = process.argv[3] === undefined ? -1 : +process.argv[3];
const B = +(process.argv[4] || 0);
const [d, o] = (process.env.PLAN || '0,0').split(',').map(Number);
for (let diff = 0; diff < 4; diff++) {
  let gf = 0, ga = 0, w = 0, shots = 0, strips = 0, lost = 0, fo = 0, foN = 0, grit = 0, pens = 0;
  for (let i = 0; i < N; i++) {
    const cfg = cfgForDifficulty(diff, 120, false);
    const me = A < 0 ? starterCrew(42) : TEAMS[A];
    const s = createState(cfg, [me, TEAMS[B]], 900 + i);
    s.tac[0] = { d, o };
    const inp: any = [noInput(), noInput()];
    let hold = 0, n = 0, r = 12345 + i;
    const rnd = () => ((r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 4294967296);
    while (s.phase !== PH.FINAL && n++ < 300000) {
      const I = noInput();
      const c = s.P[s.ctrl[0]];
      const b = s.ball;
      if (s.phase === PH.FACEOFF) {
        I.b = s.fo.wait <= 0 && s.fo.live > 0.28;
      } else if (b.owner === c.id) {
        const dx = 88 - c.x, dy = (c.y > 0 ? 6 : -6) - c.y;
        const d = Math.hypot(88 - c.x, c.y);
        const l = Math.hypot(dx, dy) || 1;
        I.mx = dx / l; I.my = dy / l; I.spr = d > 30;
        if (hold > 0) { hold--; I.b = hold > 0; I.my = c.y > 0 ? -1 : 1; }
        else if (d < 24 && c.x < 86) { hold = 46; I.b = true; }
        else if (rnd() < 0.006) I.a = true;
        if (rnd() < 0.01) I.c = true;
        if (s.grit[0] >= 1) I.g = true;
      } else if (b.mode === BM.PASS && b.tgt === c.id) {
        I.b = c.x > 50;
      } else {
        const tx = b.x - c.x, ty = b.y - c.y; const l = Math.hypot(tx, ty) || 1;
        I.mx = tx / l; I.my = ty / l; I.spr = l > 12;
        if (l < 4.5 && rnd() < 0.08) I.b = true;
        else if (l < 7 && rnd() < 0.02) I.c = true;
        else if (l > 25 && rnd() < 0.03) I.a = true;
      }
      inp[0] = I;
      step(s, inp);
      for (const e of s.ev) {
        if (e.k === 'strip') e.p! < 6 ? strips++ : lost++;
        if (e.k === 'fo') { foN++; if (e.t === 0) fo++; }
        if (e.k === 'grit' && e.t === 0) grit++;
        if (e.k === 'penalty' && e.t === 0) pens++;
      }
    }
    gf += s.score[0]; ga += s.score[1]; shots += s.ts[0].shots; if (s.winner === 0) w++;
  }
  console.log(`diff ${diff}: W ${w}/${N}  GF ${(gf / N).toFixed(1)} GA ${(ga / N).toFixed(1)} shots ${(shots / N).toFixed(0)} strips ${(strips / N).toFixed(1)} stripped ${(lost / N).toFixed(1)} FO ${fo}/${foN} grit ${(grit / N).toFixed(1)} pens ${(pens / N).toFixed(1)}`);
}
