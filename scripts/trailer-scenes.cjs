// What's in the film, shot by shot (trailer.cjs films it, and store-shots.cjs takes its stills off the same floor). Lengths are in beats, at 96 to the minute, so the cuts
// land on the music; the whole thing has to come in under 30 seconds. Everything's the game itself, running.

const CSS = `
#trailer { position: fixed; inset: 0; z-index: 99999; pointer-events: none; overflow: hidden; }
.tsay { position: absolute; left: 0; right: 0; bottom: 34px; text-align: center; }
.tsay div { font: italic 74px/0.98 Anton, sans-serif; letter-spacing: 0.01em; text-transform: uppercase; color: #fff; white-space: nowrap; }
.tsay span { display: inline-block; margin: 0 0.09em; -webkit-text-stroke: 13px #0c0d10; paint-order: stroke fill; filter: drop-shadow(0 6px 0 rgba(12,13,16,0.55)); animation: tsayin 0.2s cubic-bezier(0.2, 1.3, 0.35, 1) both; }
.tsay span.hot { color: #ffe14a; }
.tsay.up { bottom: auto; top: 26px; }
.tsay.left { text-align: left; left: 44px; }
.tsay.right { text-align: right; right: 44px; }
.tsay.big div { font-size: 132px; }
.tsay.big span { -webkit-text-stroke-width: 20px; }
.tsay.small div { font-size: 52px; }
.tsay.small span { -webkit-text-stroke-width: 10px; }
.tsay.tiny div { font-size: 41px; }
.tsay.tiny span { -webkit-text-stroke-width: 9px; }
.tsay.mid { bottom: 70px; left: 4%; }
.yoplate { visibility: hidden; }
.tsay.still div { font-size: 9.4vw; }
.tsay.still span { -webkit-text-stroke-width: 1.6vw; }
.tsay.slim div { font-size: 7.1vw; }
.tsay.slim span { -webkit-text-stroke-width: 1.3vw; }
.tsay.low { bottom: 15px; }
.tsay.one div { font-size: 6.1vw; }
.tsay.one span { -webkit-text-stroke-width: 1.15vw; }
.tsay.side { right: 5.5%; bottom: 25.5%; }
.tend { position: absolute; inset: 0; display: flex; align-items: center; justify-content: flex-end; padding-right: 9%; text-align: center; background: linear-gradient(90deg, rgba(8, 6, 18, 0) 26%, rgba(8, 6, 18, 0.74) 64%); }
.tend .logo { transform: rotate(-4deg) scale(1.35); }
@keyframes tsayin { from { opacity: 0; transform: translateY(0.12em) scale(1.7) rotate(-3deg); } 60% { opacity: 1; } }
`;

const game = (p, o) => p.evaluate((o) => window.__game(o).then(() => true), o);

/** What the camera does, each frame: a function of the game, how far through the shot we are (t), where it was (c) and
 *  whatever it wants to remember (S). */
const cam = (p, f) => p.evaluate((f) => window.__shoot(new Function('m', 't', 'c', 'S', f)), f);
const say = (p, t, text, cls = '') => p.evaluate(([t, text, cls]) => window.__at(t, () => window.__say(text, cls)), [t, text, cls]);
const hud = (p, on) => p.evaluate((on) => window.__hud(on), on);

/** Past the title, to the menus. */
const home = async (p, until) => {
  await p.evaluate(() => document.querySelector('.title').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
  await until(() => !!document.querySelector('.tiles'), null, 200);
};

/** Somebody good at RAPID FIRE: `__bot()` puts him on the ball. */
const BOT = () => void (window.__bot = () => {
  const m = window.__m;
  let side = 0;
  let was = -1;
  let wait = 0;
  m.toSim = () => {
    const R = m.o.rapid.run;
    const s = m.s;
    const I = { mx: 0, my: 0, a: false, b: false, c: false, g: false, spr: false, ay: NaN, az: NaN, to: -1 };
    if (!R.live || m.me < 0) return I;
    if (R.cuts !== was) (was = R.cuts), (side = 0), (wait = 0.12);
    wait -= 1 / 60;
    if (wait > 0) return I;
    const me = s.P[s.ctrl[0]];
    const B = s.ball;
    const d = Math.hypot(88 - me.x, me.y);
    let od = 99;
    let o = null;
    for (const q of s.P)
      if (q.team && !q.gk && q.st !== 7) {
        const z = Math.hypot(q.x - me.x, q.y - me.y);
        if (z < od) (od = z), (o = q);
      }
    const run = (x, y) => {
      const l = Math.hypot(x - me.x, y - me.y) || 1;
      I.mx = (x - me.x) / l;
      I.my = (y - me.y) / l;
      I.spr = true;
    };
    const aim = () => {
      if (!side) side = s.P[11].y > me.y * 0.12 ? -1 : 1;
      I.ay = side * 0.95;
      I.az = 0.9;
    };
    if (me.st === 9) (I.b = me.stT > 0.4), aim();
    else if (B.owner === me.id) {
      if (me.charge > 0 || (d < (R.look.id === 'far' ? 40 : 24) && (od > 4.5 || d < 13))) (I.b = me.charge < 0.87), (I.mx = 0.4), aim();
      else {
        run(80, me.y * 0.4);
        if (o && o.x > me.x && od < 8) I.my += me.y > o.y ? 0.8 : -0.8;
      }
    } else if (B.mode === 2 && B.tgt === me.id) run(me.x + 4, me.y * 0.8), (I.spr = false), (I.b = true), aim();
    else if (B.mode === 1) run(B.x + B.vx * 0.2, B.y + B.vy * 0.2);
    else if (B.owner >= 0 && B.owner < 5) run(me.x + 3, me.y * 0.7), (I.spr = false);
    return I;
  };
});

const SCENES = {
  // ---------------------------------------------------------------- the first few seconds
  hit: {
    beats: 3,
    crowd: 0.5,
    crowd2: 1,
    async setup(p) {
      await game(p, { arena: 'lot', foe: 2, sky: 'storm', auto: false, lvl: [1, 0], bias: [0.62, 0], seed: 3 });
      await p.evaluate(() => {
        const m = window.__m;
        const s = m.s;
        // he's coming up the middle with his head down, and you're coming across
        window.__stage({ phase: 1, poss: 1, crossed: true, sc: 24, clock: 58, q: 2, score: [3, 3], ctrl: 1, ball: 7 }, {
          7: [26, 2.5, -17, 0], 1: [11.5, -18, 0, 23], 6: [50, 22, -12, 0], 8: [58, -20, -12, 0], 9: [44, -26, -12, 0], 10: [66, 6, -10, 0], 11: [85, 0],
          0: [48, 14, -12, -2], 2: [56, -13, -12, 0], 3: [39, -21, -12, 0], 4: [61, 12, -10, 0], 5: [-85, 0],
        });
        const v = s.P[7];
        m.ctl.read = () => {
          const h = s.P[1];
          const on = v.st !== 1;
          if (on) Object.assign(v, { vx: -17, vy: 0, cdDodge: 9 });
          const d = Math.hypot(v.x - h.x, v.y - h.y);
          return { mx: on ? 1 : 0.2, my: 0, a: false, b: false, c: on && d < 7.4, g: false, spr: on, ay: NaN, az: NaN, to: -1 };
        };
      });
      await hud(p, false);
      await cam(p, `
        const v = m.s.P[7];
        const y = v.st === 1 ? 1 + (v.y - 1) * 0.75 : 0;
        return { e: [-2.6 + t * 1.2, 2.1 + t * 0.4, 5.5 - t], c: [13.5, 4.5, y], f: 0.72, at: [v.x, 4, v.y], lag: 0.2 };
      `);
      await say(p, 0.7, '*HIT.*', 'big left');
    },
  },
  dodge: {
    beats: 3,
    crowd: 1,
    async setup(p) {
      await game(p, { arena: 'roof', foe: 1, auto: false, lvl: [2, 0], seed: 5 });
      await p.evaluate(() => {
        const m = window.__m;
        const s = m.s;
        window.__stage({ phase: 1, poss: 0, crossed: true, sc: 23, clock: 41, q: 4, score: [6, 6], ctrl: 1, ball: 1 }, {
          1: [33, -9, 21, 1], 0: [47, 30, 10, 0], 2: [10, 30, 14, 0], 3: [66, -33, 6, 0], 4: [16, -24, 14, 0], 5: [-85, 0],
          6: [57, -8, -9, 0], 7: [22, 36, 6, 0], 8: [4, 30, 10, 0], 9: [92, -36, 0, 0], 10: [94, 32, 0, 0], 11: [85, 0],
        });
        const o = s.P[6];
        let k = 0;
        m.ctl.read = () => {
          const h = s.P[s.ctrl[0]];
          const d = Math.hypot(o.x - h.x, o.y - h.y);
          if (!k) Object.assign(o, { vx: -9, vy: 0 });
          // he reaches for it...
          if (!k && d < 6.4) Object.assign(o, { st: 3, stT: 0.3, resolved: true, face: Math.atan2(h.y - o.y, h.x - o.x) }), (k = 1);
          // ...and it's not there
          const c = k >= 1 && k < 5 && d < 4.8;
          if (c || k > 1) k++;
          const cut = k > 1 && k < 28;
          return { mx: cut ? -0.6 : 0, my: cut ? -0.8 : -1, a: false, b: false, c, g: false, spr: true, ay: NaN, az: NaN, to: -1 };
        };
      });
      await hud(p, false);
      await cam(p, `
        const h = m.s.P[1], o = m.s.P[6];
        const k = Math.max(0.5, Math.min(0.86, 0.5 + (t - 0.6) * 0.8));
        const x = h.x * (1 - k) + o.x * k, y = h.y * (1 - k) + o.y * k;
        const a = 0.5 - t * 0.12, d = 22 - t * 3;
        return { e: [x + Math.cos(a) * d, 2.8 + t * 0.2, y + Math.sin(a) * d], c: [x, 3.9 - t * 0.3, y], f: 0.62, at: [o.x, 3.5, o.y], lag: 0.16 };
      `);
      await say(p, 0.66, '*DODGE.*', 'big left');
    },
  },
  // over the crease with a thumb on it, the way you'd do it
  score: {
    beats: 5,
    crowd: 0.8,
    crowd2: 1,
    async setup(p) {
      await game(p, { arena: 'docks', foe: 7, sky: 'rain', auto: false });
      await p.evaluate(() => {
        const m = window.__m;
        const s = m.s;
        window.__stage({ phase: 1, poss: 0, crossed: true, sc: 22, clock: 48, q: 4, score: [5, 5], ctrl: 2, ball: 2 }, {
          2: [64, -12, 21, 9], 0: [44, 15, 14, -2], 1: [38, -22, 16, 3], 3: [47, 24, 9, -2], 4: [30, 2, 15, 0], 5: [-85, 0],
          6: [66, -20, 9, 5], 7: [55, -19, 18, 7], 8: [50, 2, 9, 0], 9: [49, 12, 9, 0], 10: [52, -9, 17, 1], 11: [85, -1.6],
        });
        const ev = m.events.bind(m);
        m.events = (e) => {
          for (const x of e) if (x.k === 'shot' && x.t === 0) (s.ball.out = 0), (s.P[11].saveK = 0);
          return ev(e);
        };
        let want = 0;
        m.ctl.read = () => {
          const r = { mx: 0.45, my: -1, a: false, b: false, c: false, g: false, spr: true, ay: NaN, az: NaN, to: -1 };
          const c = s.P[s.ctrl[0]];
          if (c.st === 9) {
            r.b = 1 - c.stT / 0.74 < 0.62;
            if (Math.abs(s.P[11].y) > 0.9) want = -Math.sign(s.P[11].y);
            r.mx = want;
            r.my = want ? -0.3 : -1;
          } else r.b = Math.hypot(88 - c.x, c.y) < 17 && s.ball.owner === c.id;
          return r;
        };
      });
      await hud(p, false);
      await cam(p, `
        const h = m.s.P[2];
        if (m.s.phase === 2 && !(S.in >= 0)) S.in = t;
        const g = S.in >= 0 ? t - S.in : -1;
        if (g > 0.68) {
          // (he's got up off the floor in the meantime)
          if (!S.k) window.__skip(760);
          const a = (S.a ??= h.face) + (g - 1) * 0.16, d = 17 - (g - 0.68) * 1.6;
          const cut = !S.k;
          S.k = 1;
          return { e: [h.x + Math.cos(a) * d, 2.9, h.y + Math.sin(a) * d], c: [h.x, 4.9, h.y], f: 0.6, at: [h.x, 5, h.y], lag: 0.2, cut };
        }
        // across the crease from him, so he flies at the lens
        const u = Math.min(1, t / 1.6);
        return { e: [78.6, 2.7, 13.5 - u * 1.2], c: [Math.max(80, h.x * 0.5 + 41), 3.9 + u * 0.3, h.y * 0.6 - 1], f: 0.74, at: [h.x, 5, h.y], lag: 0.25 };
      `);
      await say(p, 1.75, '*SCORE.*', 'big left');
    },
  },

  // ---------------------------------------------------------------- how it's played
  play: {
    beats: 4,
    crowd: 0.6,
    crowd2: 1,
    async setup(p) {
      await game(p, { arena: 'barn', foe: 4, auto: false });
      await p.evaluate(() => {
        const m = window.__m;
        const s = m.s;
        const C = m.ctl;
        window.__stage({ phase: 1, poss: 0, crossed: true, sc: 21, clock: 37, q: 4, score: [6, 6], ctrl: 1, ball: 1 }, {
          1: [46, -14, 16, 2], 2: [69, 17, 8, -4], 0: [40, 20, 9, 0], 3: [54, 28, 4, 0], 4: [31, 1, 12, 0], 5: [-85, 0],
          6: [58, -11, 3, 0], 7: [66, 0, 0, -3], 8: [45, 17, 8, 0], 9: [58, 25, 3, 0], 10: [42, -3, 11, -3], 11: [85, -1.2],
        });
        const ev = m.events.bind(m);
        m.events = (e) => {
          for (const x of e) if (x.k === 'shot' && x.t === 0) (s.ball.out = 0), (s.P[11].saveK = 0);
          return ev(e);
        };
        // (the words go where the little map is)
        m.r.radar = () => {};
        // two thumbs on the glass
        C.touchUsed = true;
        const press = (id, on) => {
          const b = C.btns.find((q) => q.id === id);
          if (on && !b.down) b.at = performance.now();
          b.down = on;
        };
        const thumb = (x, y) => {
          const k = C.stick;
          const R = 58 * C.ui;
          if (!k.on) Object.assign(k, { on: true, id: 99, ox: 118 * C.ui, oy: C.H - 104 * C.ui, x: 118 * C.ui, y: C.H - 104 * C.ui, at: performance.now(), far: 0 });
          k.x += (k.ox + x * R - k.x) * 0.3;
          k.y += (k.oy + y * R - k.y) * 0.3;
        };
        let passed = 0;
        const read = C.read.bind(C);
        C.read = (...a) => {
          const r = read(...a);
          // (to the man at the far post)
          if (r.a) r.to = 2;
          return r;
        };
        window.__drive = (t) => {
          const c = s.P[s.ctrl[0]];
          const has = s.ball.owner === c.id;
          if (s.phase !== 1) return press('b', false), press('a', false), thumb(0, 0);
          if (!passed) {
            thumb(t > 0.28 ? 0.62 : 0.9, t > 0.28 ? 0.78 : -0.35);
            if (t > 0.5) press('a', true), (passed = t);
            return;
          }
          if (t > passed + 0.09) press('a', false);
          thumb(0.5, -0.8);
          // wind up while it's still on its way, let go in the green
          press('b', !(has && c.charge > 0.86) && t > passed + 0.3);
        };
      });
      await say(p, 0.1, 'TWO THUMBS.|*NO BRAKES.*', 'small up left');
    },
  },

  // ---------------------------------------------------------------- only for the stills
  // the month's own picture (open it with ?month=oct): your man in its hat with his stick in the air, the big thing beside him,
  // and what falls out of people falling all round him
  event: {
    still: true,
    beats: 3,
    async setup(p, until) {
      await home(p, until);
      await p.evaluate(() => window.__skip(1500));
      await p.evaluate(async () => {
        const [{ MONTHS }, { shower }, ui] = await Promise.all(['/src/season.ts', '/src/game/bits.ts', '/src/ui/game.ts'].map((f) => import(f)));
        const M = MONTHS.find((x) => x.id === new URLSearchParams(location.search).get('month')) || MONTHS[11];
        // where, and what he does about it (whatever leaves that month's hat to be seen)
        const [where, celly, when] = { jan: ['frost', 'mix', 1], feb: ['roof', 'shush', 1], mar: ['barn', 'mix', 1], apr: ['lot', 'axe', 0.8], may: ['lot', 'axe', 0.8], jun: ['docks', 'axe', 0.8], jul: ['roof', 'axe', 0.8], aug: ['docks', 'axe', 0.8], sep: ['lot', 'axe', 0.8], oct: ['docks', 'mix', 1], nov: ['barn', 'axe', 0.8], dec: ['lot', 'axe', 0.8] }[M.id];
        const d = window.__dev;
        const floor = d.ARENAS.find((x) => x.id === where);
        const crew = d.save.crew;
        const who = M.n % 5;
        d.save.celly = celly;
        crew.roster[who].look.top = M.hat;
        ui.standOn(crew, who, 'home', where === 'docks' ? d.under(floor, 'clear') : floor, 0, { k: 'event' });
        const m = window.__m;
        for (let i = 0; i < 200 && !m.r.gl?.monthly; i++) window.__skip(50), await window.__wait(20);
        window.__skip(900);
        await window.__wait(300);
        const gl = m.r.gl;
        const h = m.s.P[who];
        // (stood where he's stood: `r` to his left as you look at him, `f` towards you, `z` up)
        const A = 0.3;
        const at = (r, f) => [h.x + Math.cos(A) * f + Math.sin(A) * r, h.y + Math.sin(A) * f - Math.cos(A) * r];
        const fix = (o, k, v) => Object.defineProperty(o, k, { configurable: true, get: () => v, set() {} });
        window.__frame = () => {
          const wide = innerWidth / innerHeight;
          const tall = wide < 0.8;
          const [hx, hy] = at(tall ? 4 : wide < 1.4 ? 5.6 : 7.4, tall ? -8 : -4.5);
          const [ex, ey] = at(tall ? 0.6 : 1.4, tall ? 16 : wide < 1.4 ? 15.5 : 13.5);
          const [cx, cy] = at(tall ? 1 : wide < 1.4 ? 2.2 : 3.4, 0);
          fix(gl.monthly, 'home', { x: hx, y: hy, f: 0.12, k: 1 });
          fix(gl, 'camOverride', { e: [ex, 2.7, ey], c: [cx, tall ? 4.6 : 6.2, cy] });
          fix(gl, 'focus', [h.x, 5, h.y]);
          fix(gl, 'lens', tall ? 1.1 : 0.9);
          const [a, b] = at(tall ? 2.4 : 11.6, tall ? 4.4 : 1);
          if (m.loot) Object.assign(m.loot.list[6], { x: a, y: b });
        };
        window.__frame();
        const fall = [[-5.4, -1, 9.4], [3.4, -2, 11.6], [-2.6, 0, 12.4], [12.4, -6, 11], [-7.4, -3, 5], [-3.8, 3, 0], [11.6, 1, 0], [-6.8, -1, 0], [0.6, -7, 15], [15, -8, 6], [-10.5, -7, 11], [-5, 3.4, 4.6], [8.6, -9, 15.4], [-11.6, -4, 0]];
        m.loot = { n: 0, step: () => [], sweep: () => 0, burst() {}, spill() {}, list: fall.map(([r, f, z], i) => ({ x: at(r, f)[0], y: at(r, f)[1], z, vx: 0, vy: 0, vz: 0, f: i * 2.4, w: 0, t: 1, who: -1, up: 0 })) };
        for (const [t, r, f, n] of [[0.1, -5, -3, 40], [0.3, 9, -5, 40], [0.45, 2, -8, 40]]) window.__at(t, () => shower(m.fx, M, ...at(r, f), n));
        m.s.lastScorer = who;
        window.__at(1.12 - when, () => m.show());
        document.getElementById('ui').style.visibility = 'hidden';
        document.getElementById('rotate').style.display = 'none';
        document.getElementById('game').style.visibility = 'hidden';
      });
    },
  },
  // it's on its way, he's wound up for it, and the ring's just gone green
  snap: {
    still: true,
    touch: true,
    beats: 3,
    async setup(p) {
      await game(p, { arena: 'barn', foe: 4, auto: false });
      await p.evaluate(() => {
        const m = window.__m;
        const s = m.s;
        const C = m.ctl;
        window.__stage({ phase: 1, poss: 0, crossed: true, sc: 14, clock: 31, q: 4, score: [6, 6], ctrl: 1, ball: 1 }, {
          1: [66, -21, 9, 4], 2: [75, 12, 3, -1], 0: [55, 27, 9, 0], 3: [47, -4, 8, 0], 4: [34, 8, 10, 0], 5: [-85, 0],
          6: [71, -16, 2, 2], 7: [80, 1.5, -4, 4], 8: [63, 25, 6, 0], 9: [58, -4, 3, 0], 10: [44, 9, 8, -3], 11: [85, -2.4],
        });
        // (they're all a stride late)
        const late = { 7: [70, -6, 5, 10], 8: [48, 31, 5, -2], 9: [56, -9, 6, 3], 10: [32, -20, 6, 0] };
        window.__late = (t) => {
          for (const [i, [x, y, vx, vy]] of Object.entries(late)) if (s.phase === 1) Object.assign(s.P[i], { x: x + vx * t, y: y + vy * t, vx, vy, face: Math.atan2(vy, vx) });
        };
        C.touchUsed = true;
        // (the words go where the stick would be)
        Object.assign(C.stick, { on: true, id: 99, ox: -900, oy: 0, x: -900, y: 0, at: 0, far: 0 });
        const read = C.read.bind(C);
        let passed = 0;
        C.read = (...a) => {
          const r = read(...a);
          r.mx = 0.1;
          r.my = -0.4;
          r.b = false;
          r.a = !passed && s.tick > 0 && s.ball.owner === 1;
          if (r.a) (r.to = 2), (passed = s.tick);
          return r;
        };
        window.__drive = (t) => {
          window.__late(t);
        };
      });
    },
  },
  // your phone's going
  call: {
    still: true,
    touch: true,
    beats: 3,
    save: {
      ones: 4,
      ring: {
        trust: { rats: 26, dogs: 16, wreck: 9, ghosts: 8, bulls: 4, vipers: 3, shift: 1 }, got: { rats: 4, dogs: 3, wreck: 2, ghosts: 2, bulls: 1, vipers: 1 }, n: 40, d: '', t: 0, gp: 21, w: 14, clean: 8,
        calls: [
          { n: 37, crew: 'kings', foe: 'barn', arena: 4, diff: 2, ask: 'pts', need: 3, want: 6, pay: 210 },
          { n: 38, crew: 'bulls', foe: 'vipers', arena: 1, diff: 1, ask: 'hit', need: 4, want: 5, pay: 150 },
          { n: 39, crew: 'dogs', foe: 'rats', arena: 0, diff: 1, ask: 'goal', need: 2, want: 5, pay: 140 },
        ],
      },
    },
    async setup(p, until) {
      await home(p, until);
      await p.evaluate(async () => {
        const r = await import('/src/ui/ringer.ts');
        r.ringerScreen();
      });
      await until(() => !!document.querySelector('.rgx') && !!window.__m, null, 60);
      await p.evaluate(() => {
        window.__skip(2400);
        document.querySelector('.rgbar span').textContent = '9:41 PM';
      });
    },
  },

  // ---------------------------------------------------------------- what there is to it
  mouth: {
    touch: true,
    beats: 3,
    crowd: 0.35,
    save: { rivals: { bulls: { n: 'x', w: 1, l: 4, k: 6, m: -2, r: -3 } } },
    async setup(p, until) {
      await p.evaluate(() => {
        const d = window.__dev;
        d.play({ kind: 'quick', teams: [d.save.crew, d.TEAMS[4]], arena: d.ARENAS[0], diff: 1, qLen: 90, street: true });
      });
      await until(() => !!document.querySelector('.vsay'), null, 60);
      await p.evaluate(() => window.__skip(170, 16.7));
      await say(p, 0.85, 'TEN CREWS.|*ALL TALK.*', 'small mid');
    },
  },
  fight: {
    beats: 5,
    touch: true,
    crowd: 0.9,
    crowd2: 1,
    async setup(p) {
      await game(p, { arena: 'lot', foe: 2, sky: 'clear', auto: false });
      await p.evaluate(() => {
        const m = window.__m;
        const s = m.s;
        window.__stage({ phase: 1, poss: 0, crossed: true, sc: 25, clock: 61, q: 3, score: [4, 4], ctrl: 1, ball: 0 }, {
          0: [20, 18], 1: [8, -1], 2: [30, -16], 3: [2, 22], 4: [-12, 8], 5: [-85, 0], 6: [16, 22], 7: [11, 0], 8: [26, -12], 9: [0, -18], 10: [-8, -10], 11: [85, 0],
        });
        m.fightsLeft = 1;
        m.askIds = [1, 7];
        m.askAt = m.t + 0.01;
        window.__skip(100, 16.7);
        m.ask.armed = true;
        window.__no = () => ({ mx: 0, my: 0, a: false, b: false, c: false, g: false, spr: false, sprint: false, ay: NaN, az: NaN, to: -1 });
        m.ctl.read = () => ({ ...window.__no(), a: true });
        window.__skip(34, 16.7);
        const f = m.fight;
        const I = (window.__inp = window.__no());
        const u = f.update.bind(f);
        f.update = (dt) => u(dt, I);
        const think = f.think.bind(f);
        window.__skip(f.intro * 1000 + 500, 16.7);
        f.think = () => {};
        f.fmode = 'idle';
        f.ft = f.ft0 = 9;
        f.hp = 64;
        window.__skip(500, 16.7);
        // he loads one up and throws it over your shoulder; you don't miss
        let k = 0;
        const on = (n, t, at, g) => k === n && t >= at && (k++, g());
        window.__drive = (t) => {
          on(0, t, 0.16, () => (I.mx = -1));
          on(1, t, 0.3, () => (f.think = think));
          on(2, t, 0.52, () => {
            f.think = () => {};
            f.fmode = 'stun';
            f.ft0 = f.ft = 3;
            f.fhp = 4;
          });
          on(3, t, 0.66, () => {
            I.mx = 0;
            I.b = true;
          });
          // (the picture's got words of its own on it)
          if (f.outro > 0) f.hud = () => {};
        };
        f.fmode = 'tell';
        f.fside = 1;
        f.fheavy = true;
        f.ft0 = f.ft = 0.5;
        window.__skip(170, 16.7);
      });
      await say(p, 1.24, '*SETTLE IT.*', 'big left');
    },
  },
  snow: {
    beats: 2,
    crowd: 0.6,
    async setup(p) {
      await game(p, { arena: 'frost', foe: 3, sky: 'snow', auto: false });
      await p.evaluate(() => {
        const m = window.__m;
        const s = m.s;
        // away down the wing with two of them after him (and far enough back that no lamp post comes into the picture's corner)
        window.__stage({ phase: 1, poss: 0, crossed: true, sc: 24, clock: 52, q: 3, score: [3, 2], ctrl: 1, ball: 1 }, {
          1: [-6, -17, 22, 3], 2: [-2, 20, 12, 0], 0: [-24, -4, 17, 0], 3: [-17, 14, 14, 0], 4: [-34, -18, 12, 2], 5: [-85, 0],
          6: [-12, -13, 21, 0], 7: [-15, -22, 21, 4], 8: [-38, 6, 18, -2], 9: [-34, 24, 12, 0], 10: [-48, -3, 14, 0], 11: [85, 0],
        });
        m.ctl.read = () => ({ mx: 0.24 * Math.sin(s.tick * 0.11), my: -1, a: false, b: false, c: false, g: false, spr: true, ay: NaN, az: NaN, to: -1 });
      });
      await hud(p, false);
      await cam(p, `
        const h = m.s.P[1];
        return { e: [h.x + 16.5 + h.vx * 0.09, 2.3 + t * 0.4, h.y + 5.5 - t * 1.6], c: [h.x - 3 + h.vx * 0.07, 4.3, h.y + 0.8], f: 0.7, at: [h.x, 4, h.y], lag: 0.1 };
      `);
      await say(p, 0.15, 'SNOW.', 'big left');
    },
  },
  storm: {
    beats: 2,
    crowd: 0.7,
    async setup(p) {
      await game(p, { arena: 'roof', foe: 8, sky: 'storm', auto: false });
      await p.evaluate(() => {
        const m = window.__m;
        const s = m.s;
        window.__stage({ phase: 1, poss: 0, crossed: true, sc: 19, clock: 33, q: 4, score: [4, 4], ctrl: 1, ball: 1 }, {
          1: [52, 3, 14, -1], 2: [66, 21, 6, 0], 0: [63, -21, 8, 2], 3: [38, 24, 10, 0], 4: [34, -20, 10, 0], 5: [-85, 0],
          6: [72, 5, -3, 0], 7: [70, 17, 0, 0], 8: [69, -16, 0, 0], 9: [82, 23, 0, 0], 10: [62, -26, 2, 1], 11: [85, 0.3],
        });
        const ev = m.events.bind(m);
        m.events = (e) => {
          for (const x of e) if (x.k === 'shot' && x.t === 0) (s.ball.out = 0), (s.P[11].saveK = 0);
          return ev(e);
        };
        let S0 = 0;
        m.ctl.read = () => {
          const c = s.P[s.ctrl[0]];
          return { mx: 0.5, my: -0.3, a: false, b: (S0 += 1) > 11 && s.ball.owner === c.id && c.charge < 0.86, c: false, g: false, spr: false, ay: NaN, az: NaN, to: -1 };
        };
      });
      await hud(p, false);
      await cam(p, `
        const h = m.s.P[1];
        if (t > 0.36 && !S.z) {
          S.z = 1;
          const st = m.r.gl.storm;
          const R = st.R;
          let n = 0;
          st.R = () => (n++ ? R.call(st) : 0.47);
          st.t = 9;
          st.strike(0.05);
        }
        return { e: [h.x - 15 + t * 2, 2.5, h.y + 6.5 - t], c: [h.x + 15, 7.4, h.y - 1.5], f: 0.78, at: [h.x, 5, h.y], lag: 0.15 };
      `);
      await say(p, 0.15, 'STORMS.', 'big left');
    },
  },
  perks: {
    beats: 3,
    touch: true,
    crowd: 0.3,
    save: { run: { best: 9, runs: 5, wins: 20, cur: { seed: 1320, spun: 0, redraws: 1, back: false, down: false, draft: true, gf: 22, ga: 11, cash: 210, n: 4, perks: { legs: 1, heavy: 1, heater: 1, finders: 1 }, order: ['legs', 'heavy', 'heater', 'finders'], log: [] } } },
    async setup(p, until) {
      await home(p, until);
      await p.evaluate(async () => {
        const r = await import('/src/ui/run.ts');
        r.runScreen();
      });
      await until(() => document.querySelectorAll('.pcardx').length === 3, null, 60);
      await p.evaluate(() => {
        // (two of what you're carrying go together: they do it at 0.8)
        window.__skip(400);
      });
      await say(p, 0.05, 'WIN. *STAY ON.* MIX PERKS.', 'tiny up right');
    },
  },
  map: {
    beats: 3,
    touch: true,
    crowd: 0.2,
    save: { circuit: 6, turf: { s: [7, 3, 5, 1, 7, 3], got: 2, held: 2 } },
    async setup(p, until) {
      await home(p, until);
      await p.evaluate(async () => {
        const c = await import('/src/ui/citymap.ts');
        c.circuitScreen({ took: 5 });
      });
      await until(() => !!window.__town?.(), null, 60);
      await p.evaluate(() => window.__skip(600));
      await say(p, 0.1, '*TAKE THE CITY.*', 'small up left');
    },
  },
  you: {
    beats: 4,
    touch: true,
    crowd: 0.2,
    async setup(p, until) {
      await home(p, until);
      await p.evaluate(async () => {
        const y = await import('/src/ui/you.ts');
        y.whoScreen(() => {});
        const tile = (n) => document.querySelectorAll('.mirgrid .mt')[n]?.click();
        const tab = (n) => [...document.querySelectorAll('.mirtabs button')].find((b) => b.textContent.includes(n))?.click();
        const taps = [[0.3, tile, 3], [0.62, tile, 6], [0.94, tab, 'BEARD'], [1.1, tile, 4], [1.4, tab, 'HAT'], [1.56, tile, 2], [1.88, tab, 'FACE'], [2.03, tile, 1]];
        // once through beforehand, so the pictures on the wall are all taken by the time it counts
        const me = window.__dev.save.crew.roster;
        const was = JSON.stringify(me);
        window.__skip(600);
        for (const [, f, n] of taps) {
          f(n);
          window.__skip(700);
          await window.__wait(10);
        }
        JSON.parse(was).forEach((q, i) => Object.assign(me[i], q));
        y.whoScreen(() => {});
        window.__skip(2600);
        for (const [t, f, n] of taps) window.__at(t, () => f(n));
      });
      await say(p, 0.1, 'MAKE HIM|*YOU.*', 'left');
    },
  },
  rapid: {
    beats: 4,
    touch: true,
    crowd: 0.8,
    crowd2: 1,
    save: { rapid: { best: 2200, med: 2, n: 4, row: 6, top: 700, known: ['break', 'timer', 'two', 'oop', 'dive', 'far', 'one', 'reb'] } },
    async setup(p, until) {
      await home(p, until);
      await p.evaluate(BOT);
      await p.evaluate(() => window.__skip(1200));
      await p.evaluate(async ([seed, from]) => {
        const r = await import('/src/ui/rapid.ts');
        // the same minute every time (`dry` says what's in it): one good bit of it
        let m = null;
        Object.defineProperty(window, '__m', { configurable: true, get: () => m, set: (v) => ((m = v), window.__seed(seed)) });
        window.__seed(seed);
        r.go('free');
        for (let i = 0; i < 200 && !m?.o?.rapid; i++) window.__skip(50), await window.__wait(5);
        window.__bot();
        window.__skip(from * 1000);
      }, [3, 21.1]);
      await say(p, 0.1, '60 SECONDS.|*GO.*', 'small left');
    },
  },
  end: {
    beats: 5,
    crowd: 1,
    save: {
      cup: { lvl: 1, seed: 5, rounds: [['dogs', 'bulls', 'wreck', 'ghosts'].map((b, i) => ({ a: ['mine', 'vipers', 'kings', 'shift'][i], b, sa: 6, sb: 4, w: ['mine', 'vipers', 'kings', 'shift'][i] })), [{ a: 'mine', b: 'vipers', sa: 7, sb: 5, w: 'mine' }, { a: 'kings', b: 'shift', sa: 6, sb: 3, w: 'kings' }], [{ a: 'mine', b: 'kings', sa: 5, sb: 5, w: 'mine', so: [3, 1] }]], round: 2, champ: 'mine' },
      cups: [1, 1, 0, 0],
      held: ['mine', 'mine', null, null],
    },
    async setup(p, until) {
      await home(p, until);
      await p.evaluate(async () => {
        const c = await import('/src/ui/cup.ts');
        c.cupScreen();
      });
      await until(() => !!(window.__m && window.__m.lift), null, 60);
      await p.evaluate(() => {
        window.__skip(800);
        document.getElementById('ui').style.visibility = 'hidden';
        window.__at(1.1, () => {
          const el = document.createElement('div');
          el.className = 'title tend';
          el.innerHTML = '<div class="logo"><div class="l1">CONCRETE</div><div class="l2">LAX</div><div class="tag">box lacrosse. no mercy.</div></div>';
          document.getElementById('trailer').replaceChildren(el);
        });
      });
    },
  },
};

const ORDER = Object.keys(SCENES).filter((k) => !SCENES[k].still);

module.exports = { SCENES, ORDER, CSS };
