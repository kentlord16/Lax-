// Dev tool: the scripted "human" from bot.ts plays every Clutch Moment.
// Run: npx vite-node scripts/clutchbot.ts [tries] [myTeam index, -1 = starter crew]
import { MOMENTS, judge } from '../src/clutch';
import { TEAMS, starterCrew } from '../src/data/teams';
import { cfgForDifficulty, createState, stageMoment, step } from '../src/sim/sim';
import { BM, PH, noInput } from '../src/sim/types';

const N = +(process.argv[2] || 12);
const A = process.argv[3] === undefined ? -1 : +process.argv[3];
for (const m of MOMENTS) {
  let w = 0, st = 0;
  for (let i = 0; i < N; i++) {
    const cfg = cfgForDifficulty(m.hard ?? m.diff, 120, !!m.street || !!m.three);
    if (m.three) cfg.three = true;
    const me = A < 0 ? starterCrew(42 + i) : TEAMS[A];
    const s = createState(cfg, [me, TEAMS.find((t) => t.id === m.opp)!], 900 + i * 7);
    stageMoment(s, m.stage);
    const j = judge(m);
    const inp: any = [noInput(), noInput()];
    let hold = 0, n = 0, r = 12345 + i, v = null;
    const rnd = () => ((r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 4294967296);
    while (!v && n++ < 60 * 300) {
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
      v = j.see(s, s.ev);
    }
    if (v?.won) w++;
    st += v ? v.stars.filter(Boolean).length : 0;
  }
  console.log(m.id.padEnd(7), `D${m.diff} win ${Math.round((w / N) * 100)}%  stars/try ${(st / N).toFixed(2)}`);
}
