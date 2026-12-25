// Somebody in net for BARRAGE: npx vite-node scripts/barragebot.ts [goes] [skill 0..1 csv] [seed]
// How good a pair of eyes gets how far, and what it is that beats them.
import { TEAMS } from '../src/data/teams';
import { Barrage, REST, type Shot, medalsFor, ringAt } from '../src/barrage';
import { cfgForDifficulty, createState } from '../src/sim/sim';
import { DT } from '../src/sim/types';

/** A thumb: sees a ring late, goes for where it is give or take, and has to finish with one before the next. */
export class Eyes {
  private to: [number, number] = [...REST];
  private on = -1;
  private seen = 0;
  private off: [number, number] = [0, 0];
  private free = 0;
  private lied = false;
  private burnt = false;
  constructor(
    readonly sk: number,
    private rnd: () => number,
  ) {}
  private bell() {
    return (this.rnd() + this.rnd() + this.rnd() - 1.5) * 0.82;
  }
  see(R: Barrage): [number, number] | null {
    const t = R.t;
    const rt = 0.47 - 0.19 * this.sk;
    const err = 2.1 - 1.4 * this.sk;
    const l = R.rings.filter((q) => !q.hot);
    const q: Shot | undefined = l[0];
    if (!q) return R.rings.length ? null : this.on < 0 ? null : t - this.free > 0.25 ? null : this.to;
    const lied = !!q.lie && t < q.lieT!;
    if (q.id !== this.on || lied !== this.lied) {
      // (a pair's second half's been seen out of the corner of his eye)
      const fresh = q.id !== this.on;
      this.seen = Math.max(t, (fresh ? q.tell : t) + 0) + (fresh && t - q.tell > 0.15 ? 0.3 * rt + 0.08 : rt) * (0.85 + 0.3 * this.rnd());
      this.on = q.id;
      this.lied = lied;
      this.off = [this.bell() * err, this.bell() * err];
      this.burnt = this.rnd() < 0.3 - 0.27 * this.sk;
      this.free = t;
    }
    if (t < this.seen) return this.to;
    // anybody good waits to see if it's a lie
    if (lied && this.rnd() < this.sk * 0.2) return this.to;
    const at = ringAt(q, q.bend ? t - rt * 0.45 : t);
    const want: [number, number] = [at[0] + this.off[0], at[1] + this.off[1]];
    const d = Math.hypot(want[0] - this.to[0], want[1] - this.to[1]);
    const k = Math.min(1, ((30 + 16 * this.sk) * DT) / Math.max(1e-4, d));
    this.to = [this.to[0] + (want[0] - this.to[0]) * k, this.to[1] + (want[1] - this.to[1]) * k];
    this.free = t;
    return this.to;
  }
  /** Doesn't always know a hot one when he sees it. */
  touch(R: Barrage, aim: [number, number] | null) {
    const h = R.rings.find((q) => q.hot && q.at - R.t < 0.4);
    if (h && !R.rings.some((q) => !q.hot) && this.sk < 0.9 && (h.id * 7919) % 100 < (0.34 - 0.32 * this.sk) * 100) return [h.y, h.z] as [number, number];
    return aim;
  }
}

if (!process.env.LIB) {
  const N = +(process.argv[2] || 30);
  const SK = (process.argv[3] || '0,0.25,0.5,0.75,1').split(',').map(Number);
  const S0 = +(process.argv[4] || 1);
  for (const sk of SK) {
    const sc: number[] = [];
    const wv: number[] = [];
    let secs = 0;
    const by: Record<string, [number, number]> = {};
    const how: Record<string, number> = {};
    let row = 0;
    for (let g = 0; g < N; g++) {
      const cfg = cfgForDifficulty(1, 60, true);
      const R = new Barrage(S0 + g * 131, [TEAMS[0], TEAMS[1]], true);
      const s = createState(cfg, [TEAMS[0], TEAMS[1]], 5);
      let rs = 77 + g * 13 + S0;
      const rnd = () => ((rs = (rs * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
      for (let i = 0; i < 9; i++) rnd();
      R.start(s);
      const E = new Eyes(sk, rnd);
      let k = 0;
      for (; k < 60 * 900 && !R.over; k++) {
        for (const n of R.step(s, E.touch(R, E.see(R)))) {
          if (n.k === 'save' || n.k === 'goal' || n.k === 'boom') {
            const id = n.q.hot ? 'hot' : n.q.two ? 'two' + n.q.two : n.q.k;
            const e = (by[id] ??= [0, 0]);
            e[0]++;
            if (n.k !== 'save') e[1]++;
            else how[n.how] = (how[n.how] || 0) + 1;
          }
        }
      }
      sc.push(R.score);
      wv.push(R.n);
      row = Math.max(row, R.best);
      secs += k * DT;
    }
    const o = [...sc].sort((a, b) => a - b);
    const w = [...wv].sort((a, b) => a - b);
    const q = (l: number[], k: number) => l[Math.min(l.length - 1, Math.floor(l.length * k))];
    console.log(`skill ${sk}: score ${q(o, 0.1)} / ${q(o, 0.5)} / ${q(o, 0.9)}  best ${o[o.length - 1]}  wave ${q(w, 0.1)}/${q(w, 0.5)}/${q(w, 0.9)}  ${(secs / N).toFixed(0)} s  medals ${(sc.reduce((a, v) => a + medalsFor(v), 0) / N).toFixed(1)}  row ${row}`);
    console.log('   gets by him: ' + Object.entries(by).sort((a, b) => b[1][1] / b[1][0] - a[1][1] / a[1][0]).map(([k, [n, x]]) => `${k} ${((x / n) * 100).toFixed(0)}% (${n})`).join('  '));
    console.log('   ' + Object.entries(how).map(([k, v]) => `${k} ${v}`).join('  '));
  }
}
