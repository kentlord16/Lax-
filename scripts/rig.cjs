// The camera crew: a page of the running game with a clock of its own, and the tools to stage a scene in it. trailer.cjs
// films with it, store-shots.cjs takes the stills. Timers, animation frames and CSS animations only move when `__tick` says
// so: a frame can take as long as it likes and the film's still smooth. Needs Playwright, and the dev server running
// (npx vite --port 5173).
const { chromium } = require('playwright');
const { SCENES, CSS } = require('./trailer-scenes.cjs');

const URL0 = process.env.URL0 || 'http://127.0.0.1:5173/';
const launch = () => chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

/** The clock. Everything that waits for time waits for `__tick`. */
function clock() {
  let now = 0;
  let id = 1;
  const base = 1000;
  const T = new Map();
  let Q = [];
  const wait = window.setTimeout.bind(window);
  window.__wait = (ms) => new Promise((r) => wait(r, ms));
  performance.now = () => base + now;
  window.setTimeout = (f, ms = 0, ...a) => {
    T.set(id, { at: now + Math.max(0, +ms || 0), f, a });
    return id++;
  };
  window.setInterval = (f, ms = 0, ...a) => {
    const ev = Math.max(4, +ms || 4);
    T.set(id, { at: now + ev, f, a, ev });
    return id++;
  };
  window.clearTimeout = window.clearInterval = (i) => void T.delete(i);
  window.requestAnimationFrame = (f) => {
    Q.push([id, f]);
    return id++;
  };
  window.cancelAnimationFrame = (i) => void (Q = Q.filter((q) => q[0] !== i));
  // (the same film every time)
  let seed = 7;
  window.__seed = (n) => void (seed = n | 0);
  Math.random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const seen = new WeakMap();
  window.__now = () => now;
  window.__tick = (dt) => {
    const end = now + dt;
    for (let n = 0; n < 5000; n++) {
      let best = null;
      let bi = 0;
      for (const [i, t] of T)
        if (t.at <= end && (!best || t.at < best.at)) {
          best = t;
          bi = i;
        }
      if (!best) break;
      now = Math.max(now, best.at);
      if (best.ev) best.at += best.ev;
      else T.delete(bi);
      best.f(...best.a);
    }
    now = end;
    const q = Q;
    Q = [];
    for (const [, f] of q) f(base + now);
    for (const a of document.getAnimations()) {
      let s = seen.get(a);
      if (s === undefined) {
        seen.set(a, (s = now));
        a.pause();
      }
      const t = now - s;
      const e = a.effect ? a.effect.getComputedTiming().endTime : 0;
      if (t < e) a.currentTime = t;
      else if (a.playState !== 'finished') a.finish();
    }
  };
}

/** The game with nobody's thumbs on it: what the scenes are written with. */
async function rig(css) {
  const { audio } = await import('/src/game/audio.ts');
  // (time that goes by without pictures looks like a broken card to the game, and it'd settle for a plainer look)
  const { GL3 } = await import('/src/game/gl3.ts');
  GL3.prototype.check = () => {};
  // (everything's down before anybody walks on: a floor that's put up too early gets stand-ins for the lamps, the benches and the
  // stands, and keeps them)
  const packs = { models: 'getModels', crew3: 'getCrew', crowd3: 'getCrowd', setdress: 'getSet' };
  await Promise.all(Object.entries(packs).map(async ([f, get]) => (await import(`/src/game/${f}.ts`))[get]()));
  window.__cues = [];
  window.__loud = [];
  audio.play = (n, o = {}) => window.__cues.push({ t: window.__now(), n, vol: o.vol, rate: o.rate });
  audio.setHype = (v) => window.__loud.push([window.__now(), v]);
  for (const k of ['music', 'weather', 'crowd', 'blow', 'say', 'buzz', 'unlock', 'applyVol']) audio[k] = () => {};
  const st = document.createElement('style');
  st.textContent = css;
  document.head.appendChild(st);
  const box = document.createElement('div');
  box.id = 'trailer';
  document.body.appendChild(box);
  /** Words over the picture. `|` starts a new line, *stars* are yellow. They land one after another, `gap` apart. */
  window.__say = (text, cls = '', gap = 110) => {
    const el = document.createElement('div');
    el.className = 'tsay ' + cls;
    let i = 0;
    for (const l of text.split('|')) {
      const line = document.createElement('div');
      for (const w of l.split(' ')) {
        const s = document.createElement('span');
        const hot = w.startsWith('*');
        s.textContent = w.replace(/\*/g, '');
        if (hot) s.className = 'hot';
        s.style.animationDelay = `${i++ * gap}ms`;
        line.appendChild(s);
        line.appendChild(document.createTextNode(' '));
      }
      el.appendChild(line);
    }
    box.replaceChildren(el);
    return el;
  };
  window.__hush = () => box.replaceChildren();
  /** Time without pictures: nothing's drawn, so it goes by quickly (but for the portraits, which are kept). */
  window.__skip = (ms, step = 1000 / 30) => {
    const P = WebGL2RenderingContext.prototype;
    const was = ['drawElements', 'drawArrays', 'drawElementsInstanced'].map((k) => [k, P[k]]);
    for (const [k, f] of was)
      P[k] = function (...a) {
        if (!this.canvas.isConnected) f.apply(this, a);
      };
    for (let t = 0; t < ms; t += step) window.__tick(step);
    for (const [k, f] of was) P[k] = f;
  };
  window.__quiet = () => {
    window.__cues.length = 0;
    window.__loud.length = 0;
  };
  /** A game that's ready to film: the card skipped, the draw taken, the computer on both sides unless told. */
  window.__game = async (o) => {
    const d = window.__dev;
    window.__m = null;
    // (the same game every time, whatever's changed on the way here)
    window.__seed(o.seed ?? 7);
    const arena = d.ARENAS.find((x) => x.id === o.arena);
    d.play({ kind: 'quick', teams: [d.save.crew, d.TEAMS[o.foe]], arena: o.sky ? d.under(arena, o.sky) : arena, diff: o.diff ?? 1, qLen: o.qLen ?? 90, street: o.street ?? true, ...(o.spec || {}) }, true);
    for (let i = 0; i < 400 && !(window.__m && !window.__m.quiet && window.__m.t > 0.4); i++) {
      window.__skip(100);
      if (i % 8 === 7) await window.__wait(30);
    }
    const m = window.__m;
    m.r.foe = null;
    m.s.seed = (o.seed ?? 7) * 7919 + 1;
    if (o.auto !== false) m.s.cfg.human = [false, false];
    if (o.lvl) m.s.cfg.lvl = o.lvl;
    if (o.bias) m.s.cfg.checkBias = o.bias;
    return m;
  };
  /** Everybody where you want him: `at` is { id: [x, y, vx, vy, face?] }, `o` what the game's up to. */
  window.__stage = (o, at) => {
    const m = window.__m;
    const s = m.s;
    m.fx.clear();
    m.cutTo();
    m.fx.flash = 0;
    s.phase = o.phase ?? 1;
    s.poss = o.poss ?? 0;
    s.pt = 0;
    for (const k of ['crossed', 'sc', 'clock', 'q', 'score']) if (o[k] !== undefined) s[k] = o[k];
    for (const [i, [x, y, vx = 0, vy = 0, face]] of Object.entries(at)) {
      const q = s.P[i];
      Object.assign(q, { x, y, vx, vy, st: 0, stT: 0, face: face ?? (vx || vy ? Math.atan2(vy, vx) : q.team ? Math.PI : 0), charge: 0, stam: 1, cutOn: false });
    }
    s.ctrl[0] = o.ctrl ?? 0;
    s.ball.owner = o.ball ?? 0;
    s.ball.mode = 0;
    s.cfg.human = [true, false];
    m.r.follow(s.ball.x, s.ball.y, 0, true, 0);
  };
  /** With or without what's drawn over the picture. */
  window.__hud = (on) => (document.getElementById('game').style.visibility = on ? '' : 'hidden');
  const wide = Math.max(1, 2.167 / (innerWidth / innerHeight)) ** 0.55;
  const later = [];
  /** In so many seconds of film. */
  window.__at = (t, f) => later.push([t, f]);
  let op = null;
  /** Somebody on the camera: `f` says where it'd like to be, and it gets there as quickly as `lag` lets it. null: the game's own. */
  window.__shoot = (f) => {
    op = { f, S: {}, was: null, v: null };
  };
  const soft = (o, w, v, lag, dt) => {
    const om = 2 / Math.max(0.001, lag);
    const x = om * dt;
    const ex = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    return o.map((a, i) => {
      const ch = a - w[i];
      const tmp = (v[i] + om * ch) * dt;
      v[i] = (v[i] - om * tmp) * ex;
      return w[i] + (ch + tmp) * ex;
    });
  };
  window.__each = (i, t, dt) => {
    for (let k = later.length - 1; k >= 0; k--) if (t >= later[k][0]) later.splice(k, 1)[0][1]();
    window.__drive?.(t, dt);
    const m = window.__m;
    if (!op || !m?.r?.gl) return;
    const gl = m.r.gl;
    const w = op.f(m, t, op.was, op.S);
    if (!w) {
      if (op.was) {
        gl.camOverride = gl.focus = null;
        gl.lens = 0;
        m.r.follow(m.s.ball.x, m.s.ball.y, 0, true, m.s.phase === 2 ? 3 : 0, m.s.P[m.s.lastScorer]);
        op.was = null;
      }
      return;
    }
    const o = op.was;
    if (!o || w.cut) {
      op.v = { e: [0, 0, 0], c: [0, 0, 0] };
      op.was = { ...w };
    } else {
      const lag = w.lag ?? 0.2;
      op.was = { ...w, e: soft(o.e, w.e, op.v.e, lag, dt), c: soft(o.c, w.c, op.v.c, lag * 0.8, dt) };
    }
    gl.camOverride = { e: op.was.e, c: op.was.c };
    gl.focus = w.at || op.was.c;
    // (shots are framed for a phone: a squarer screen gets some of what's off the sides of it back)
    gl.lens = w.f ? 2 * Math.atan(Math.tan(w.f / 2) * wide) : 0;
  };
  const fonts = ['italic 40px Anton', '16px Anton', '16px "Permanent Marker"', '700 16px Inter'];
  await Promise.all(fonts.map((f) => document.fonts.load(f)));
}

/** A page with that scene set up and waiting. `o`: w, h, dpr, gfx ('0' | '1' | '2'), qs (what goes after the address: `?month=oct`.
 *  Without it there are no month's decorations: what's in a shop is looked at all year round). */
async function stage(b, name, o) {
  const S = SCENES[name];
  const ctx = await b.newContext({ viewport: { width: o.w, height: o.h }, hasTouch: !!S.touch, isMobile: !!S.touch, deviceScaleFactor: o.dpr });
  const d = new Date();
  const save = {
    seenIntro: true, news: 99, made: true, cash: 2480, rep: 940, repPeak: 940, circuit: 6,
    stats: { games: 31, wins: 21, losses: 10, goals: 190, hits: 310, streak: 4, best: 7, onW: 0, onL: 0 },
    daily: { day: `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`, streak: 5, best: 5 },
    ...(S.save || {}),
  };
  await ctx.addInitScript(clock);
  await ctx.addInitScript(([s, g]) => {
    window.__fixedRes = true;
    localStorage.setItem('concrete-lax-gfx', g);
    if (!localStorage.getItem('concrete-lax-save-v1')) localStorage.setItem('concrete-lax-save-v1', JSON.stringify(s));
  }, [save, o.gfx || '2']);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log(name, 'ERR', e.message, (e.stack || '').split('\n')[1]));
  p.on('console', (m) => m.type() === 'error' && !/8787/.test(m.text()) && console.log(name, 'CON', m.text().slice(0, 200)));
  await p.goto(URL0 + (o.qs ?? '?month=0'));
  // (the page's own clock's stopped: the asking has to be done from out here)
  const until = async (f, arg, n = 300) => {
    for (let i = 0; i < n; i++) {
      if (await p.evaluate(f, arg)) return;
      await p.evaluate(() => (window.__skip || window.__tick)(100));
      await new Promise((r) => setTimeout(r, 40));
    }
    throw new Error(`${name}: waited too long for ${f}`);
  };
  await until(() => !!window.__dev && !!document.querySelector('.tap'));
  await p.evaluate(rig, CSS);
  await S.setup(p, until);
  await p.evaluate(() => window.__quiet());
  return { p, ctx };
}

/** One frame on: number i, dt ms long. `dark`: nothing's drawn. */
const tick = (p, i, dt, dark = false) =>
  p.evaluate(([i, dt, dark]) => {
    window.__each?.(i, (i * dt) / 1000, dt / 1000);
    if (dark) window.__skip(dt * 0.99, dt);
    else window.__tick(dt);
  }, [i, dt, dark]);

module.exports = { URL0, launch, stage, tick };
