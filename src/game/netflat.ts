// BARRAGE on something with no 3D: the same view out through the net, with a paintbrush. Everything's where NetFront says it is.
import type { Barrage } from '../barrage';
import { HOURS } from '../run';
import { CREASE_R, GOAL_DEPTH, GOAL_H, GOAL_HALF, GOAL_X, HL, HW, PS } from '../sim/types';
import { type NetFront, TALL } from './netfront';

type G2 = CanvasRenderingContext2D;
interface Kit {
  c1: string;
  c2: string;
}

export function flatNet(g: G2, W: number, H: number, F: NetFront, R: Barrage, kits: readonly Kit[]) {
  const V = F.view;
  const hr = HOURS[Math.min(HOURS.length - 1, Math.max(0, R.n - 1))];
  /** The far end of it, and which side of him you're on. */
  const far = HL * V.way;
  const front = V.way < 0;
  const back = V.toGlass(0, 0, far)[1];
  // sky, seats, boards, floor
  const sky = g.createLinearGradient(0, 0, 0, back);
  sky.addColorStop(0, '#12141c');
  sky.addColorStop(1, hr.c);
  g.fillStyle = '#12141c';
  g.fillRect(0, 0, W, H);
  g.globalAlpha = 0.5;
  g.fillStyle = sky;
  g.fillRect(0, 0, W, back);
  g.globalAlpha = 1;
  const flr = g.createLinearGradient(0, back, 0, H);
  flr.addColorStop(0, '#41454f');
  flr.addColorStop(1, '#6a6e79');
  g.fillStyle = flr;
  g.fillRect(0, back, W, H - back);
  const line = (pts: [number, number, number][], w: number, col: string, fill = false) => {
    g.beginPath();
    pts.forEach(([x, y, z], i) => {
      const [a, b] = V.toGlass(y, z, x);
      if (i) g.lineTo(a, b);
      else g.moveTo(a, b);
    });
    if (fill) {
      g.fillStyle = col;
      return g.fill();
    }
    g.lineWidth = w;
    g.strokeStyle = col;
    g.stroke();
  };
  for (const sd of [-1, 1]) line([[-90 * V.way, sd * HW, 0], [far, sd * HW, 0], [far, sd * HW, 3.6], [-90 * V.way, sd * HW, 3.6]], 0, '#262932', true);
  line([[far, -HW, 0], [far, HW, 0], [far, HW, 3.6], [far, -HW, 3.6]], 0, '#2c303a', true);
  const ring = Array.from({ length: 25 }, (_, i): [number, number, number] => {
    const a = (i / 24 - 0.5) * Math.PI;
    return [-GOAL_X + Math.cos(a) * CREASE_R, Math.sin(a) * CREASE_R, 0];
  });
  line(ring, 5, '#ffe14a');

  // them, the far ones first
  const man = (x: number, y: number, z: number, kit: Kit, st: number, wind: number, ball: boolean, clear = 1) => {
    const [a, b, k] = V.toGlass(y, z, x);
    if (k <= 0) return;
    g.save();
    g.translate(a, b);
    g.scale(k, k);
    g.globalAlpha = 0.35 * clear;
    g.fillStyle = '#000';
    g.beginPath();
    g.ellipse(0, 0, 1.7, 0.4, 0, 0, 7);
    g.fill();
    g.globalAlpha = clear;
    if (st === PS.DOWN) g.scale(1, 0.4);
    if (st === PS.LEAP) g.translate(0, -1.8);
    g.fillStyle = '#e9e4da';
    g.fillRect(-0.8, -2, 0.55, 2);
    g.fillRect(0.25, -2, 0.55, 2);
    g.fillStyle = kit.c2;
    g.fillRect(-0.95, -3, 1.9, 1.3);
    g.fillStyle = kit.c1;
    g.beginPath();
    g.moveTo(-1.35, -5.3);
    g.lineTo(1.35, -5.3);
    g.lineTo(1, -2.7);
    g.lineTo(-1, -2.7);
    g.fill();
    g.beginPath();
    g.arc(0, -6.1, 0.78, 0, 7);
    g.fill();
    // his stick, back over his shoulder as he winds up
    g.rotate(0.35 + wind * 0.9);
    g.strokeStyle = '#d8dbe2';
    g.lineWidth = 0.2;
    g.beginPath();
    g.moveTo(0.6, -3.6);
    g.lineTo(1.4, -7.4);
    g.stroke();
    g.fillStyle = ball ? '#fff' : 'rgba(255,255,255,0.45)';
    g.beginPath();
    g.arc(1.5, -7.9, 0.55, 0, 7);
    g.fill();
    g.restore();
  };
  // (from out front they're all stood behind you)
  if (!front) for (const m of [...R.men].sort((p, q) => q.x - p.x)) man(m.x, m.y, 0, kits[1], m.st, m.charge, m.ball);

  const balls = (near: boolean) => {
    for (const q of F.fly) {
      if (q.at[0] < -GOAL_X + 3 !== near) continue;
      const [a, b, k] = V.toGlass(q.at[2], q.at[1], q.at[0]);
      if (k <= 0) continue;
      const r = Math.max(2.5, 0.34 * k);
      const col = q.hot ? '#ff5a1e' : q.gold ? '#ffd23f' : '#ffffff';
      g.strokeStyle = col;
      g.globalAlpha = 0.4;
      g.lineWidth = r;
      g.lineCap = 'round';
      const l = q.tail[q.tail.length - 1];
      if (l) {
        const [c, d] = V.toGlass(l[2], l[1], l[0]);
        g.beginPath();
        g.moveTo(a, b);
        g.lineTo(c, d);
        g.stroke();
      }
      g.lineCap = 'butt';
      g.globalAlpha = 1;
      g.fillStyle = col;
      g.beginPath();
      g.arc(a, b, r, 0, 7);
      g.fill();
    }
  };
  if (!front) {
    balls(false);
    man(-GOAL_X + 1, F.body, 0, kits[0], PS.FREE, 0, false, 0.5);
    balls(true);
  }

  // the cage: its mouth, the bottom of the back of it, and what's strung between
  const [m, d] = [GOAL_HALF, -GOAL_X - GOAL_DEPTH];
  g.lineJoin = 'round';
  g.globalAlpha = 0.45;
  for (let i = 0; i <= 12; i++) {
    const y = -m + (i / 12) * m * 2;
    line([[-GOAL_X, y, GOAL_H], [d, y * 0.94, 0]], 1.4, '#e8ecf5');
    if (i < 8) line([[-GOAL_X + ((d + GOAL_X) * i) / 8, -m, GOAL_H * (1 - i / 8)], [-GOAL_X + ((d + GOAL_X) * i) / 8, m, GOAL_H * (1 - i / 8)]], 1.4, '#e8ecf5');
  }
  g.globalAlpha = 1;
  const [w, c] = [V.toGlass(0, GOAL_H, -GOAL_X)[2] * 0.2, '#ff4326'];
  line([[-GOAL_X, -m, 0], [-GOAL_X, -m, GOAL_H], [-GOAL_X, m, GOAL_H], [-GOAL_X, m, 0]], w, c);
  line([[-GOAL_X, -m, GOAL_H], [d, -m * 0.94, 0], [d, m * 0.94, 0], [-GOAL_X, m, GOAL_H]], w * 0.7, c);

  F.bottles.forEach((b, i) => {
    if (!b.on) return;
    const [x, y, k] = V.toGlass(F.bar[i], GOAL_H + 0.15, -GOAL_X);
    const h = k * TALL;
    g.fillStyle = '#f2f6f4';
    g.fillRect(x - h * 0.16, y - h * 0.74, h * 0.32, h * 0.74);
    g.fillStyle = '#9be82b';
    g.fillRect(x - h * 0.16, y - h * 0.5, h * 0.32, h * 0.14);
    g.fillRect(x - h * 0.13, y - h * 0.86, h * 0.26, h * 0.14);
    g.fillRect(x - h * 0.05, y - h, h * 0.1, h * 0.15);
  });
  if (front) {
    balls(true);
    man(-GOAL_X + 1, F.body, 0, kits[0], PS.FREE, 0, false);
    balls(false);
  }
}
