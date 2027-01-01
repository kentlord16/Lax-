// DOES IT FIT: every page of the game at one size of screen, looked over for anything that's cut off, covered up, run out of its
// box, broken over two lines, too small to read or too small to press. Needs Playwright, and the dev server running
// (npx vite --port 5173).
//
//   node scripts/fits.cjs 800x360                     every page, and what's wrong with it
//   node scripts/fits.cjs 800x360 pics home,crew      just those two, with a picture of each step left in pics/
//   NOTCH=50,50,22 node scripts/fits.cjs 900x363      with an iPhone's margins: left, right, bottom
//   FLOOR=2 node scripts/fits.cjs 932x430 pics        every page on one floor: 2 is the snow, where white words have it hardest
//
// The sizes that have caught something: 667x375 (the smallest iPhone), 800x360 (a small Android), 932x430 with NOTCH=62,62,20 (an
// iPhone with a camera in its glass, the way fit.ts lays it out), 900x363 with NOTCH=50,50,22 (an iPhone in Safari, where the
// browser's own bar has the top slice of it), and 1010x758 (every tablet).
//
// It only knows about boxes. What's ugly it can't tell you: give it a folder, and look. And not all it says is a fault: big slanted
// words may well overlap (OVER) because their boxes are square, and a list that scrolls is NEARLY whole on purpose now and then.
const fs = require('fs');
const { chromium } = require('playwright');

const [, , size = '800x360', dir = '', only = ''] = process.argv;
const [W, H] = size.split('x').map(Number);
const URL0 = process.env.URL0 || 'http://127.0.0.1:5173/';
const MARGINS = (process.env.NOTCH || '').split(',').map(Number);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
if (dir) fs.mkdirSync(dir, { recursive: true });

// ---------------------------------------------------------------- the pages
// How to get to each (run in the page: `I` fetches one of our files, `S` is the store, `home` the way back), and what to press
// once it's up: the words on a button, `css:` and what to look for, `js:` and what to run, `wait:` and how long.
const PAGES = {
  home: `home()`,
  quick: `(await I('ui/quick')).playSetup()`,
  league: `(await I('ui/league')).leagueScreen()`,
  circuit: `(await I('ui/citymap')).circuitScreen()`,
  cup: `(await I('ui/cup')).cupScreen()`,
  run: `(await I('ui/run')).runScreen()`,
  draft: `run(9).draft = true; (await I('ui/run')).runScreen()`,
  next: `run(4); (await I('ui/run')).nextUp()`,
  today: `(await I('ui/today')).todayScreen()`,
  rapid: `(await I('ui/rapid')).rapidScreen()`,
  barrage: `(await I('ui/barrage')).barrageScreen()`,
  six: `(await I('ui/six')).sixScreen()`,
  round: [`(await I('ui/round')).roundScreen('rapid', home)`, 'BARRAGE', 'SIX DOWN'],
  duel: `(await I('ui/duel')).duelScreen(home)`,
  clutch: `(await I('ui/clutch')).clutchScreen()`,
  online: `(await I('ui/online')).onlineScreen()`,
  party: `(await I('ui/party')).partyScreen()`,
  ringer: `ring(); (await I('ui/ringer')).ringerScreen()`,
  crew: [`(await I('ui/crew')).crewScreen()`, 'TRAIT', 'LOOK', 'BEARD', 'HAT', 'FACE', 'BODY', 'BENCH', 'css:.cwkit'],
  locker: `(await I('ui/locker')).lockerScreen(home)`,
  level: `S.save.crew.roster[1].up = 1; (await I('ui/levels')).levelScreen(home)`,
  stickers: `(await I('ui/stickers')).trophyScreen()`,
  rules: `(await I('ui/playbook')).playbook('rules')`,
  playbook: `(await I('ui/playbook')).playbook('snap')`,
  settings: [`(await I('ui/settings')).settingsScreen()`, 'CONTROLS', 'PICTURE', 'GAME', 'YOUR SAVE', 'ABOUT'],
  backup: [`(await I('ui/settings')).settingsScreen()`, 'YOUR SAVE', 'BACK IT UP', 'DONE', 'BRING ONE BACK'],
  pass: `(await I('ui/pass')).passScreen(home)`,
  month: `(await I('ui/month')).monthCard(home, true)`,
  day: `(await I('ui/day')).dayCard({ streak: 3, reward: 100 }, home)`,
  drop: `(await I('ui/drop')).dropScreen(false, home)`,
  news: `home(); (await I('ui/news')).newsCard(home)`,
  who: [`(await I('ui/you')).whoScreen(home, true)`, 'BEARD', 'HAT', 'FACE', 'BODY', 'THAT’S', 'css:.yostyle'],
  card: `(await I('ui/you')).cardScreen(home)`,
  poach: `(await I('ui/poach')).poachScreen(__dev.TEAMS[4], home)`,
  opens: `home(); (await I('ui/opens')).openCard((await I('opens')).OPENS[3])`,
  shut: `home(); (await I('ui/opens')).shutCard((await I('opens')).OPENS[7], 3, home)`,
  dared: `home(); (await I('ui/game')).challengeModal({ id: 'x1', n: 'MARCUS', o: 'bulls', a: 'docks', d: 1, q: 60, r: 1, m: 3, g: 6, ga: 3 })`,
};
const quick = (foe, arena) => `__dev.play({ kind: 'quick', teams: [S.save.crew, __dev.TEAMS[${foe}]], arena: __dev.ARENAS[${arena}], diff: 0, qLen: 60, street: false })`;
const end = (us, them, first = '') => [`wait:6000`, `js:const m = __m; ${first} m.s.score = [${us}, ${them}]; m.s.winner = ${us > them ? 0 : 1}; m.finish({})`, 'wait:2800'];
const over = `document.querySelectorAll('.over').forEach((e) => e.parentNode.removeChild(e))`;
/** The card before a game, the pause, and how it went. These take ten seconds or more each. */
const GAMES = {
  'game-won': [quick(1, 0), 'wait:5000', 'js:__m.ctl.onPause()', 'wait:900', `js:${over}`, ...end(6, 1, 'if (m.mo) m.mo.best = 3;')],
  'game-lost': [`S.save.rivals = { bulls: { n: 'Boiler Bulls', w: 1, l: 4 } }; ${quick(4, 1)}`, ...end(2, 7)],
  'game-close': [`S.save.form = { d: 0, k: 1 }; ${quick(9, 4)}`, ...end(12, 11)],
  'game-ring': [`ring(); __dev.play((await I('ui/ringer')).ringSpec(S.save.ring.calls[0]))`, ...end(6, 1)],
  'game-party': [`S.partyState().w = 2; (await I('ui/party')).playParty()`, ...end(5, 2)],
  'game-run': [`run(4); (await I('ui/run')).nextUp()`, 'PLAY', ...end(5, 2)],
  'game-run-lost': [`run(4); (await I('ui/run')).nextUp()`, 'PLAY', ...end(1, 2)],
  'game-league': [`__dev.play({ kind: 'league', teams: [S.save.crew, __dev.TEAMS[2]], arena: __dev.ARENAS[1], diff: 1, qLen: 60, street: false })`, ...end(5, 2)],
  'game-circuit': [`(await I('ui/citymap')).playBlock(S.save.circuit)`, ...end(7, 2)],
};

// ---------------------------------------------------------------- what's looked for
/** Runs in the page: everything there is to say about what's on it. */
function look() {
  const W = innerWidth;
  const H = innerHeight;
  const out = [];
  const said = new Set();
  // (only the card on top, when there's one over the page)
  const cards = [...document.querySelectorAll('.over')].filter((e) => e.getClientRects().length);
  const root = cards.length ? cards[cards.length - 1] : document.querySelector('#ui');
  const name = (e) => e.tagName.toLowerCase() + [...e.classList].map((c) => '.' + c).join('');
  const style = (e) => getComputedStyle(e);
  const gone = new Map();
  const hidden = (e) => {
    if (!e || e === document.documentElement) return false;
    if (!gone.has(e)) {
      const s = style(e);
      gone.set(e, s.display === 'none' || s.visibility === 'hidden' || +s.opacity < 0.06 || hidden(e.parentElement));
    }
    return gone.get(e);
  };
  const say = (what, e, more = '') => {
    const t = (e.innerText || e.value || e.title || '').replace(/\s+/g, ' ').trim().slice(0, 46);
    const key = what + name(e) + t;
    if (!said.has(key)) out.push(`${what} ${name(e)} "${t}" ${more}`);
    said.add(key);
  };
  const fix = (...n) => n.map((v) => v.toFixed(0)).join(',');
  const inked = (c) => !!c && c !== 'transparent' && !/, 0\)$/.test(c);
  const words = [];
  for (const e of root.querySelectorAll('*')) {
    if (e instanceof SVGElement || e.tagName === 'CANVAS' || hidden(e)) continue;
    const mine = [...e.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim());
    const press = e.matches('button, input, textarea, a');
    const r = e.getBoundingClientRect();
    if ((!mine.length && !press) || r.width < 2 || r.height < 2) continue;
    // (shut away in a <details>, or cut short on purpose)
    if (!e.checkVisibility() || (mine.length && !['none', undefined].includes(style(e).webkitLineClamp))) continue;
    const s = style(e);
    const px = parseFloat(s.fontSize) || 12;
    // where the words themselves are, not the box they're in
    const at = [];
    for (const n of mine) {
      const g = document.createRange();
      g.selectNodeContents(n);
      at.push(...[...g.getClientRects()].filter((q) => q.width > 1));
    }
    if (!mine.length) at.push(r);
    if (!at.length) continue;
    const t = { l: Math.min(...at.map((q) => q.left)), r: Math.max(...at.map((q) => q.right)), t: Math.min(...at.map((q) => q.top)), b: Math.max(...at.map((q) => q.bottom)) };
    // (a line's a good deal taller than its letters)
    const slack = mine.length ? Math.max(3, px * 0.32) : 3;

    // out of the thing it's written on
    let box = e;
    while (box && box !== root && !(inked(style(box).backgroundColor) || style(box).backgroundImage !== 'none' || (parseFloat(style(box).borderRightWidth) > 0 && inked(style(box).borderRightColor)))) box = box.parentElement;
    if (mine.length && box && box !== root) {
      const q = box.getBoundingClientRect();
      const b = style(box);
      // (one that's cut on a slant: its square's wider than it is)
      let lean = 0;
      for (let p = box; p && p !== root; p = p.parentElement) lean += Math.abs(parseFloat((/matrix\(([^)]+)\)/.exec(style(p).transform) || [, '0,0,0'])[1].split(',')[2]));
      const edge = lean * box.offsetHeight * 0.3;
      if (!/auto|scroll/.test(b.overflowX) && q.width > 12 && t.l < q.right && t.r > q.left && (t.r > q.right - edge + 1.5 || t.l < q.left + edge - 1.5)) say('SPILLS', e, `${fix(t.l, t.r)} in ${fix(q.left, q.right)} of ${name(box)}`);
      if (!/auto|scroll/.test(b.overflowY) && q.height > 10 && t.t < q.bottom && t.b > q.top && (t.b > q.bottom + slack || t.t < q.top - slack)) say('SPILLS down', e, `${fix(t.t, t.b)} in ${fix(q.top, q.bottom)} of ${name(box)}`);
    }

    // cut off: by the edge of the screen, or by anything round it that hides what sticks out (`v`: what there is to see of it)
    const c = { l: 0, r: W, t: 0, b: H };
    const v = { l: 0, r: W, t: 0, b: H };
    let sx = false;
    let sy = false;
    for (let p = mine.length ? e : e.parentElement; p && p !== document.documentElement; p = p.parentElement) {
      const q = p.getBoundingClientRect();
      const b = style(p);
      if (p !== e && /auto|scroll/.test(b.overflowX) && p.scrollWidth > p.clientWidth + 1) sx = true;
      if (p !== e && /auto|scroll/.test(b.overflowY) && p.scrollHeight > p.clientHeight + 1) sy = true;
      if (b.overflowX !== 'visible') (v.l = Math.max(v.l, q.left)), (v.r = Math.min(v.r, q.right));
      if (b.overflowY !== 'visible') (v.t = Math.max(v.t, q.top)), (v.b = Math.min(v.b, q.bottom));
      if (!sx) (c.l = v.l), (c.r = v.r);
      if (!sy) (c.t = v.t), (c.b = v.b);
      if (b.position === 'fixed') break;
    }
    const off = t.r < c.l || t.l > c.r || t.b < c.t || t.t > c.b;
    if (!off && ((!sx && (t.l < c.l - 2.5 || t.r > c.r + 2.5)) || (!sy && (t.t < c.t - slack || t.b > c.b + slack)))) say('CUT', e, `${fix(t.l, t.t, t.r, t.b)} in ${fix(c.l, c.t, c.r, c.b)}`);
    if (off && !sx && !sy && press) say('OFF', e, fix(t.l, t.t, t.r, t.b));
    if ((mine.length && s.textOverflow === 'ellipsis') || (e.tagName === 'INPUT' && /text|number/.test(e.type))) if (e.scrollWidth > e.clientWidth + 1) say('CUT SHORT', e, `${e.scrollWidth} in ${e.clientWidth}`);
    if (mine.length && px < 8.6) say('TINY', e, px.toFixed(1));

    const mx = (t.l + t.r) / 2;
    const my = (t.t + t.b) / 2;
    if (mx < c.l || mx > c.r || my < c.t || my > c.b) continue;
    if (press && !e.disabled) {
      // what a thumb would get: in the middle of it, and half way out to each corner
      const k = { l: Math.max(r.left, 0), r: Math.min(r.right, W), t: Math.max(r.top, 0), b: Math.min(r.bottom, H) };
      const over = (fx, fy) => {
        const x = k.l + (k.r - k.l) * fx;
        const y = k.t + (k.b - k.t) * fy;
        // (scrolled out of its list isn't covered)
        for (let p = e.parentElement; p; p = p.parentElement) {
          const q = p.getBoundingClientRect();
          if (/auto|scroll|hidden/.test(style(p).overflow) && (y < q.top || y > q.bottom || x < q.left || x > q.right)) return null;
        }
        const a = document.elementFromPoint(x, y);
        return a && !e.contains(a) && !a.contains(e) ? a : null;
      };
      // (him in the middle's only a big see-through button round the back of it all)
      if (!e.matches('.cwtap, .htap')) {
        const mid = over(0.5, 0.5);
        const side = mid || over(0.25, 0.25) || over(0.75, 0.25) || over(0.25, 0.75) || over(0.75, 0.75);
        if (side) say(mid ? 'COVERED' : 'HALF COVERED', e, `by ${name(side)}`);
      }
      if (r.height < 21 || r.width < 22) say('SMALL', e, `${fix(r.width)} by ${fix(r.height)}`);
    }
    if (mine.length && e.parentElement.matches('.btn') && new Set(at.map((q) => Math.round(q.top / 4))).size > 1) say('TWO LINES', e);
    // words with something solid lying on them (nobody can tell, of the ones a finger goes straight through)
    for (const q of mine.length && s.pointerEvents !== 'none' ? [at[0], at[at.length - 1]] : [])
      for (const f of [0.1, 0.5, 0.9]) {
        const x = q.left + q.width * f;
        const y = (q.top + q.bottom) / 2;
        if (x < v.l || x > v.r || y < v.t || y > v.b) continue;
        const a = document.elementFromPoint(x, y);
        for (let p = a; p && p !== root && !p.contains(e) && !e.contains(p); p = p.parentElement) {
          const n = /rgba?\(([^)]+)\)/.exec(style(p).backgroundColor)[1].split(',');
          if (n.length < 4 || +n[3] > 0.7) {
            say('UNDER', e, `is under ${name(p)}`);
            break;
          }
        }
      }
    // (from the top of its letters to the bottom of them)
    const line = (t.b - t.t) / Math.max(1, Math.round((t.b - t.t) / Math.max(px, parseFloat(s.lineHeight) || px * 1.3)));
    const air = Math.max(0, (line - px * 0.78) / 2);
    if (mine.length) words.push({ e, l: Math.max(t.l, v.l), r: Math.min(t.r, v.r), t: Math.max(t.t + air, v.t), b: Math.min(t.b - air, v.b) });
  }
  for (const g of root.querySelectorAll('*')) {
    if (g instanceof SVGElement || hidden(g)) continue;
    const more = g.scrollHeight - g.clientHeight;
    if (/auto|scroll/.test(style(g).overflowY) && g.clientHeight > 20 && more > 2 && more < 46) say('NEARLY', g, `${g.scrollHeight} in ${g.clientHeight}`);
    if (g.matches('.seg') && g.children.length > 1) {
      const y = [...g.children].map((k) => k.getBoundingClientRect().top);
      if (Math.max(...y) - Math.min(...y) > 6) say('WRAPPED', g);
    }
  }
  const area = (a) => (a.r - a.l) * (a.b - a.t);
  for (let i = 0; i < words.length; i++)
    for (let j = i + 1; j < words.length; j++) {
      const a = words[i];
      const b = words[j];
      const w = Math.min(a.r, b.r) - Math.max(a.l, b.l);
      const h = Math.min(a.b, b.b) - Math.max(a.t, b.t);
      if (w < 3 || h < 3 || area(a) < 1 || area(b) < 1 || a.e.contains(b.e) || b.e.contains(a.e)) continue;
      if (w * h > Math.min(area(a), area(b)) * 0.3) say('OVER', a.e, `and ${name(b.e)} "${(b.e.innerText || '').replace(/\s+/g, ' ').slice(0, 30)}"`);
    }
  if (document.documentElement.scrollWidth > W + 1) out.push(`THE PAGE IS WIDER THAN THE SCREEN: ${document.documentElement.scrollWidth}`);
  return out;
}

// ---------------------------------------------------------------- round we go
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: W, height: H }, hasTouch: true, isMobile: true });
  await ctx.addInitScript(() => {
    const d = new Date();
    window.__fixedRes = true;
    localStorage.setItem('concrete-lax-gfx', '0');
    // (somebody who's been about a bit: it's all open, there's money in the bank, and today's been collected)
    if (!localStorage.getItem('concrete-lax-save-v1'))
      localStorage.setItem('concrete-lax-save-v1', JSON.stringify({ seenIntro: true, made: true, hued: true, news: 99, cash: 2600, circuit: 3, daily: { day: `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`, streak: 2, best: 4 } }));
  });
  const p = await ctx.newPage();
  if (MARGINS.length === 3) {
    const [left, right, bottom] = MARGINS;
    const cdp = await ctx.newCDPSession(p);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { left, leftMax: left, right, rightMax: right, bottom, bottomMax: bottom } });
  }
  p.on('pageerror', (e) => console.log('ERROR', e.message));
  await p.goto(URL0);
  await p.waitForFunction(() => window.__dev && document.querySelector('#ui > *'), null, { timeout: 30000 });
  if (process.env.FLOOR) await p.evaluate((k) => __dev.ARENAS.fill(__dev.ARENAS[k]), +process.env.FLOOR);
  await sleep(1000);

  const run = (code) =>
    p.evaluate(async (src) => {
      const I = (f) => import(`/src/${f}.ts`);
      const S = await I('store');
      const { mainMenu } = await I('ui/menus');
      const Q = await I('ringer');
      const tools = {
        I,
        S,
        home: () => mainMenu(),
        /** A run that's `n` straight, with a couple of perks in hand. */
        run: (n) => Object.assign(S.runStart(false, 0), { n, perks: { snowball: 1, legs: 1 }, order: ['snowball', 'legs'] }),
        /** Three crews on the phone. */
        ring: () => Q.fillCalls((S.save.ring ||= Q.newRing()), 'x'),
      };
      const F = Object.getPrototypeOf(async function () {}).constructor;
      await new F(...Object.keys(tools), src)(...Object.values(tools));
    }, code);
  const press = (what) =>
    p.evaluate((t) => {
      const all = [...document.querySelectorAll('button')].filter((e) => e.getClientRects().length && e.textContent.includes(t));
      const e = t.startsWith('css:') ? document.querySelector(t.slice(4)) : all.filter((q) => q.textContent.trim() === t).pop() || all.pop();
      if (e) e.click();
      return !!e;
    }, what);

  let bad = 0;
  const all = { ...PAGES, ...(only ? GAMES : {}) };
  const want = only === 'games' ? Object.keys(GAMES) : only ? only.split(',') : Object.keys(PAGES);
  for (const id of want) {
    const [code, ...then] = [all[id]].flat();
    let n = 0;
    const tell = async (at) => {
      const r = await p.evaluate(look);
      bad += r.length;
      if (r.length) console.log(`${at}\n   ${r.join('\n   ')}`);
      if (dir) await p.screenshot({ path: `${dir}/${id}${n ? '-' + n : ''}.png` });
      n++;
    };
    try {
      await run(over);
      await run(code);
      await sleep(1700);
      await tell(id);
      for (const t of then) {
        if (t.startsWith('wait:')) await sleep(+t.slice(5));
        else if (t.startsWith('js:')) {
          await run(t.slice(3));
          continue;
        } else if (!(await press(t))) {
          console.log(`${id}: nothing to press that says ${t}`);
          continue;
        } else await sleep(900);
        await tell(`${id} > ${t}`);
      }
    } catch (e) {
      console.log(`${id}: ${e.message.split('\n')[0]}`);
    }
  }
  console.log(`${want.length} pages at ${W} by ${H}: ${bad || 'nothing'} to look at`);
  await b.close();
})();
