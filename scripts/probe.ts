// Dev tool: CPU v CPU games with event stats. Run: npx vite-node scripts/probe.ts [games] [teamA] [teamB] [lvl]
import { TEAMS } from '../src/data/teams';
import { createState, defaultCfg, step } from '../src/sim/sim';
import { PH, noInput } from '../src/sim/types';

const N = +(process.argv[2] || 10);
const A = +(process.argv[3] || 4);
const B = +(process.argv[4] || 5);
const LV = +(process.argv[5] || 2);
const tot: Record<string, number> = {};
const scHist = new Array(7).fill(0);
let qs = 0, shots = 0, goals = 0, qsGoals = 0, possN = 0, possT = 0, lastPossTick = 0, lastPoss = -1;
const distHist = new Array(6).fill(0);
for (let i = 0; i < N; i++) {
  const cfg = defaultCfg();
  cfg.human = [false, false];
  cfg.lvl = [LV, LV];
  const s = createState(cfg, [TEAMS[A], TEAMS[B]], 500 + i);
  const inp: any = [noInput(), noInput()];
  let n = 0;
  let lastShotQs = false;
  while (s.phase !== PH.FINAL && n++ < 200000) {
    step(s, inp);
    if (s.poss !== lastPoss) {
      if (lastPoss >= 0) { possN++; possT += (s.tick - lastPossTick) / 60; }
      lastPoss = s.poss; lastPossTick = s.tick;
    }
    for (const e of s.ev) {
      tot[e.k] = (tot[e.k] || 0) + 1;
      if (e.k === 'shot') {
        shots++;
        scHist[Math.min(6, Math.floor((30 - s.sc) / 5))]++;
        lastShotQs = !!e.s?.includes('qs');
        if (lastShotQs) qs++;
        const p = s.P[e.p!];
        const d = Math.hypot((p.team === 0 ? 88 : -88) - p.x, p.y);
        distHist[Math.min(5, Math.floor(d / 8))]++;
      }
      if (e.k === 'goal') { goals++; if (lastShotQs) qsGoals++; }
    }
  }
}
for (const k in tot) tot[k] = +(tot[k] / N).toFixed(1);
console.log(JSON.stringify(tot));
console.log('shots/g', shots / N, 'goals/g', goals / N, 'sh%', (goals / shots).toFixed(3), 'qs share', (qs / shots).toFixed(2), 'qs sh%', (qsGoals / Math.max(1, qs)).toFixed(2));
console.log('shot time into clock (5s bins):', scHist.map((v) => (v / shots).toFixed(2)).join(' '));
console.log('shot distance (8ft bins):', distHist.map((v) => (v / shots).toFixed(2)).join(' '));
console.log('avg possession', (possT / possN).toFixed(1), 's, poss/game', possN / N);
