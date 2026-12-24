// Host -> guest state snapshots. The guest never runs the sim: it draws what
// the host sends, mirrored so each player always attacks left-to-right.
import { Ev, Input, S } from '../sim/types';

const r2 = (v: number) => Math.round(v * 100) / 100;
const HEAD = 23;
const BALL = 9;
const PER = 11;

export function pack(s: S): number[] {
  const b = s.ball;
  const a: number[] = [
    s.tick, s.phase, r2(s.pt), s.q, r2(s.clock), r2(s.sc), s.poss, s.score[0], s.score[1], s.ctrl[0], s.ctrl[1],
    r2(s.grit[0]), r2(s.grit[1]), r2(s.gritT[0]), r2(s.gritT[1]), r2(s.eight), s.crossed ? 1 : 0, r2(s.fo.wait), r2(s.fo.live),
    s.fo.early[0] ? 1 : 0, s.fo.early[1] ? 1 : 0, s.winner, s.lastScorer,
    r2(b.x), r2(b.y), r2(b.z), r2(b.vx), r2(b.vy), r2(b.vz), b.owner, b.mode, b.hot ? 1 : 0,
  ];
  for (const p of s.P) a.push(r2(p.x), r2(p.y), r2(p.vx), r2(p.vy), r2(p.face), p.st, r2(p.stT), r2(p.stam), r2(p.charge), r2(p.box), r2(p.run % 1000));
  a.push(r2(s.rat[0]), r2(s.rat[1]));
  let hot = 0;
  s.P.forEach((p, i) => p.hot && (hot |= 1 << i));
  a.push(hot);
  let lay = 0;
  // (who's laid out in a lane, and who's planted for a pick)
  s.P.forEach((p, i) => (lay |= (p.lay ? 1 << i : 0) | (p.set ? 4096 << i : 0)));
  // rage flags and both style chains share one number
  a.push(lay, s.gold ? 1 : 0, (s.rage[0] ? 1 : 0) | (s.rage[1] ? 2 : 0) | ((s.sty[0] & 255) << 2) | ((s.sty[1] & 255) << 10));
  // shootout tally
  const so = s.so;
  if (so) a.push(1, so.t, so.r[0].length, ...so.r[0], so.r[1].length, ...so.r[1]);
  else a.push(0);
  // the one-on-one: who's in, which side he means, when he shows it, where the goalie's gone, how far along
  const du = s.du;
  if (du) a.push(1, du.p, r2(du.y), r2(du.at), r2(du.rd), r2(du.t), r2(du.len));
  else a.push(0);
  return a;
}

const mid = (id: number) => (id < 0 ? id : (id + 6) % 12);
const mt = (t: number) => (t < 0 ? t : 1 - t);

/** Apply a snapshot to a local state. `mirror` swaps ends and team indices (the guest's view). */
export function unpack(s: S, a: number[], mirror: boolean, blend: number) {
  s.tick = a[0];
  s.phase = a[1];
  s.pt = a[2];
  s.q = a[3];
  s.clock = a[4];
  s.sc = a[5];
  s.eight = a[15];
  s.crossed = !!a[16];
  s.fo.wait = a[17];
  s.fo.live = a[18];
  if (mirror) {
    s.poss = mt(a[6]);
    s.score = [a[8], a[7]];
    s.ctrl = [mid(a[10]), mid(a[9])];
    s.grit = [a[12], a[11]];
    s.gritT = [a[14], a[13]];
    s.fo.early = [!!a[20], !!a[19]];
    s.winner = mt(a[21]);
    s.lastScorer = mid(a[22]);
  } else {
    s.poss = a[6];
    s.score = [a[7], a[8]];
    s.ctrl = [a[9], a[10]];
    s.grit = [a[11], a[12]];
    s.gritT = [a[13], a[14]];
    s.fo.early = [!!a[19], !!a[20]];
    s.winner = a[21];
    s.lastScorer = a[22];
  }
  const sg = mirror ? -1 : 1;
  const b = s.ball;
  let o = HEAD;
  const bx = a[o] * sg;
  const by = a[o + 1];
  const far = Math.hypot(bx - b.x, by - b.y) > 7 || a[o + 7] !== b.mode;
  const kb = far ? 1 : blend;
  b.x += (bx - b.x) * kb;
  b.y += (by - b.y) * kb;
  b.z += (a[o + 2] - b.z) * kb;
  b.vx = a[o + 3] * sg;
  b.vy = a[o + 4];
  b.vz = a[o + 5];
  b.owner = mirror ? mid(a[o + 6]) : a[o + 6];
  b.mode = a[o + 7];
  b.hot = !!a[o + 8];
  o += BALL;
  for (let i = 0; i < 12; i++) {
    const p = s.P[mirror ? mid(i) : i];
    const x = a[o] * sg;
    const y = a[o + 1];
    const st = a[o + 5];
    const jump = Math.hypot(x - p.x, y - p.y) > 6 || st !== p.st;
    const kk = jump ? 1 : blend;
    p.x += (x - p.x) * kk;
    p.y += (y - p.y) * kk;
    p.vx = a[o + 2] * sg;
    p.vy = a[o + 3];
    p.face = mirror ? Math.PI - a[o + 4] : a[o + 4];
    p.st = st;
    p.stT = a[o + 6];
    p.stam = a[o + 7];
    p.charge = a[o + 8];
    p.box = a[o + 9];
    p.run = a[o + 10];
    o += PER;
  }
  if (a.length >= o + 2) s.rat = mirror ? [a[o + 1], a[o]] : [a[o], a[o + 1]];
  if (a.length >= o + 3) for (let i = 0; i < 12; i++) s.P[mirror ? mid(i) : i].hot = !!((a[o + 2] >> i) & 1);
  if (a.length >= o + 5) {
    for (let i = 0; i < 12; i++) {
      const p = s.P[mirror ? mid(i) : i];
      p.lay = !!((a[o + 3] >> i) & 1);
      p.set = !!((a[o + 3] >> (i + 12)) & 1);
    }
    s.gold = !!a[o + 4];
  }
  if (a.length >= o + 6) {
    const r = a[o + 5];
    s.rage = mirror ? [(r >> 1) & 1, r & 1] : [r & 1, (r >> 1) & 1];
    const y0 = (r >> 2) & 255;
    const y1 = (r >> 10) & 255;
    s.sty = mirror ? [y1, y0] : [y0, y1];
  }
  let k = o + 7;
  if (a.length >= k && a[o + 6] === 1) {
    const t = a[k++];
    const r: number[][] = [];
    for (let j = 0; j < 2; j++) {
      const n = a[k++];
      r.push(a.slice(k, k + n));
      k += n;
    }
    s.so = mirror ? { r: [r[1], r[0]], t: 1 - t } : { r: [r[0], r[1]], t };
  }
  s.du = a.length >= k + 7 && a[k] === 1 ? { p: mirror ? mid(a[k + 1]) : a[k + 1], y: a[k + 2], at: a[k + 3], rd: a[k + 4], t: a[k + 5], len: a[k + 6], held: 0 } : null;
}

export function mirrorEvents(evs: Ev[]): Ev[] {
  return evs.map((e) => ({
    ...e,
    t: e.t === undefined ? undefined : mt(e.t),
    p: e.p === undefined ? undefined : mid(e.p),
    p2: e.p2 === undefined ? undefined : mid(e.p2),
    x: e.x === undefined ? undefined : -e.x,
  }));
}

export function packInput(i: Input, mirror: boolean): number[] {
  return [r2(mirror ? -i.mx : i.mx), r2(i.my), (i.spr ? 1 : 0) | (i.a ? 2 : 0) | (i.b ? 4 : 0) | (i.c ? 8 : 0) | (i.g ? 16 : 0), Number.isFinite(i.ay) ? r2(i.ay!) : 9, Number.isFinite(i.az) ? r2(i.az!) : 9, i.to !== undefined && i.to >= 0 ? (mirror ? mid(i.to) : i.to) : -1];
}

export function unpackInput(a: number[], into: Input) {
  into.mx = +a[0] || 0;
  into.my = +a[1] || 0;
  const f = a[2] | 0;
  into.spr = !!(f & 1);
  into.a = !!(f & 2);
  into.b = !!(f & 4);
  into.c = !!(f & 8);
  into.g = !!(f & 16);
  const ay = +a[3];
  const az = +a[4];
  into.ay = ay >= -1 && ay <= 1 ? ay : NaN;
  into.az = az >= -1 && az <= 1 ? az : NaN;
  const to = a.length > 5 ? a[5] | 0 : -1;
  into.to = to >= 0 && to < 12 ? to : undefined;
}
