// Dev tool: a scripted "human" plays WINNER STAYS runs, to see how long they last.
// Run: npx tsx scripts/runbot.ts [runs] [seed] [draft: smart|none] [skill 0..1]
import { TEAMS, starterCrew } from '../src/data/teams';
import { bankGame, cfgForRun, draftFor, foeFor, newRun, takePerk } from '../src/run';
import { createState, step } from '../src/sim/sim';
import { BM, PH, noInput } from '../src/sim/types';

const N = +(process.argv[2] || 10);
const S0 = +(process.argv[3] || 1);
const smart = process.argv[4] !== 'none';
const skill = +(process.argv[5] ?? 1);
const lens: number[] = [];
let secs = 0;
let games = 0;
const fell: Record<number, number> = {};
for (let k = 0; k < N; k++) {
  const run = newRun(S0 * 1000 + k);
  for (;;) {
    const foe = foeFor(run);
    const s = createState(cfgForRun(run, foe), [starterCrew(42), TEAMS.find((t) => t.id === foe.team)!], run.seed + foe.game * 97);
    const inp: any = [noInput(), noInput()];
    let hold = 0, n = 0, r = 12345 + k + foe.game;
    const rnd = () => ((r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 4294967296);
    while (s.phase !== PH.FINAL && n++ < 60000) {
      const I = noInput();
      const c = s.P[s.ctrl[0]];
      const b = s.ball;
      if (s.phase === PH.FACEOFF) I.b = s.fo.wait <= 0 && s.fo.live > 0.28;
      else if (b.owner === c.id) {
        const dx = 88 - c.x, dy = (c.y > 0 ? 6 : -6) - c.y;
        const d = Math.hypot(88 - c.x, c.y);
        const l = Math.hypot(dx, dy) || 1;
        I.mx = dx / l; I.my = dy / l; I.spr = d > 30;
        if (hold > 0) { hold--; I.b = hold > 0; I.my = c.y > 0 ? -1 : 1; if (c.charge > 0.8 + (rnd() - 0.5) * (1 - skill)) { hold = 0; I.b = false; } }
        else if (d < 24 && c.x < 86) { hold = 60; I.b = true; }
        else if (rnd() < 0.006) I.a = true;
        if (rnd() < 0.01 * skill) I.c = true;
        if (s.grit[0] >= 1 && rnd() < skill) I.g = true;
      } else if (b.mode === BM.PASS && b.tgt === c.id) I.b = c.x > 50;
      else {
        const tx = b.x - c.x, ty = b.y - c.y; const l = Math.hypot(tx, ty) || 1;
        I.mx = tx / l; I.my = ty / l; I.spr = l > 12;
        if (l < 4.5 && rnd() < 0.08 * skill) I.b = true;
        else if (l < 7 && rnd() < 0.02) I.c = true;
        else if (l > 25 && rnd() < 0.03) I.a = true;
      }
      inp[0] = I;
      step(s, inp);
    }
    games++;
    secs += n / 60;
    const res = bankGame(run, s.score[0], s.score[1]);
    if (res === 'down') { fell[foe.game] = (fell[foe.game] || 0) + 1; break; }
    if (run.n >= 30) break;
    if (run.draft && smart) {
      const o = draftFor(run, 5);
      takePerk(run, o.sort((a, b) => b.rar - a.rar)[0].id);
    }
  }
  lens.push(run.n);
}
lens.sort((a, b) => a - b);
console.log(`${smart ? 'draft' : 'no draft'} skill ${skill}: median ${lens[lens.length >> 1]} mean ${(lens.reduce((a, b) => a + b, 0) / N).toFixed(1)} max ${lens[N - 1]}  game ${(secs / games).toFixed(0)}s  out at ${JSON.stringify(fell)}`);
