// The Street Circuit as the city itself: ten blocks round a harbour. Fly between them, see who's on each, take them one
// at a time, and watch the lights come on in your colours. (Where the city can't be drawn there's a plain list.)
import { TEAMS, overall, shortName, teamOverall } from '../data/teams';
import { arenaById } from '../game/arenas';
import { audio } from '../game/audio';
import { type BlockLook, type City, neonOf } from '../game/city3';
import { portrait } from '../game/render';
import { TRAITS } from '../sim/traits';
import { type TurfGain, blockStars, cutADay, cutWaiting, nextMile, payStars, persist, raidOn, save, starTotal, takeCut } from '../store';
import { BLOCKS, STAGE_ARENA, STAGE_DIFF, count, cutOf, mileText, raidDiff, raidPay, starText, toHeldBag } from '../turf';
import { adOffer } from './adoffer';
import { btn, cut, h, mount, scr, toast, topBar } from './dom';
import { DIFFS, cityStage, play, startDemo } from './game';
import { mainMenu } from './menus';

/** Who's on a block, once `n` of them are yours. */
export function lookOf(i: number, n = save.circuit): BlockLook {
  const t = i < n ? save.crew : TEAMS[i];
  const a = arenaById(STAGE_ARENA[i]);
  return { c1: t.c1, c2: t.c2, name: t.name, abbr: t.abbr, floor: a.floor, line: a.line, st: i < n ? 'yours' : i === n ? 'next' : 'locked' };
}
export const looks = (n = save.circuit) => TEAMS.map((_, i) => lookOf(i, n));

const hoodOf = (i: number) => (i === BLOCKS - 1 ? 'The City' : TEAMS[i].hood);
const mine = () => neonOf(save.crew.c1, save.crew.c2);

/** Three stars, the ones you've got filled in. */
export const starRow = (m: number, cls = '') => h('span', { class: 'bstars ' + cls }, [1, 2, 4].map((b) => h('i', { class: m & b ? 'on' : '' }, '★')));

/** A game for a block: theirs, on their floor. Or yours, with them at the door. */
export function playBlock(i: number, war = false) {
  play({ kind: 'circuit', teams: [save.crew, TEAMS[i]], arena: arenaById(STAGE_ARENA[i]), diff: war ? raidDiff(i) : STAGE_DIFF[i], qLen: war ? 60 : 120, street: war, stage: i, raid: war });
}

/** What the home screen says about it. */
export function circuitLine(): [string, string] {
  const w = raidOn();
  const c = cutWaiting().cash;
  const s = starTotal();
  const left = `${save.circuit}/${BLOCKS} blocks · ★${s}`;
  return [w ? `${TEAMS[w.i].hood} needs you` : save.circuit ? left : 'take the city', w ? 'TURF WAR' : c >= 10 ? `+$${c}` : ''];
}

export interface MapGo {
  /** Straight from beating somebody for the first time: watch it change hands. */
  took?: number;
  /** Straight from holding one. */
  held?: number;
  /** Open on this block. */
  at?: number;
}

export function circuitScreen(o: MapGo = {}) {
  const c = cityStage(looks(o.took ?? save.circuit));
  if (c) cityMap(c, o);
  else circuitList(o);
}

// ---------------------------------------------------------------- the map

function cityMap(c: City, o: MapGo) {
  const n = save.circuit;
  let sel = -2;
  let show = o.took !== undefined || o.held !== undefined;

  // (blocks taken before there were stars to count: the track catches up the first time you look)
  const owed = payStars();
  const cash = h('div', { class: 'cash' }, `$${save.cash}`);
  const starsN = h('b', null, `★ ${starTotal()}`);
  const mile = nextMile();
  const track = h(
    'div',
    { class: 'cmile', title: 'Stars on the map' },
    starsN,
    h('div', { class: 'bar' }, h('i', { style: `width:${mile ? Math.min(100, (100 * starTotal()) / mile.n) : 100}%` })),
    h('small', null, mile ? `${mileText(mile)} AT ${mile.n}` : 'EVERY ONE OF THEM'),
  );
  const pins = TEAMS.map((_, i) => {
    const p = h('button', { class: 'cpin', onclick: () => (audio.play('click'), go(i)) });
    paintPin(p, i);
    return p;
  });
  const card = h('div', { class: 'ccard' });
  const back = btn('WHOLE CITY', () => go(-1), 'ghost sm cwide');
  const purse = h('div', { class: 'cpurse' });
  const bill = h('div', { class: 'ctook' });
  const el = scr(
    'city',
    h('div', { class: 'cpins' }, pins),
    bill,
    topBar(['STREET CIRCUIT', h('small', null, n >= BLOCKS ? 'you run the city' : n ? `${n} of ${BLOCKS} blocks` : 'take every block')], mainMenu, track, cash),
    h('button', { class: 'cnav l', 'aria-label': 'The one before', onclick: () => (audio.play('click'), turn(-1)) }, '◀'),
    h('button', { class: 'cnav r', 'aria-label': 'The next one', onclick: () => (audio.play('click'), turn(1)) }, '▶'),
    h('div', { class: 'cleft' }, back, purse),
    card,
  );
  const live = () => el.isConnected;
  const at = (ms: number, f: () => void) => setTimeout(() => live() && f(), ms);

  const room = () => (card.offsetWidth ? (card.offsetWidth + 10) / (el.offsetWidth || 1) : 0.36);
  const glowOf = (i: number) => (i < n ? mine() : i === n ? '#ffe14a' : '#8fa3c8');
  const alarms = () => {
    const w = raidOn();
    c.alarm = w && !show ? w.i : -1;
    c.beam = !show && n < BLOCKS ? n : -1;
  };
  function go(i: number, T = 1.15) {
    if (i === sel) return;
    sel = i;
    el.classList.toggle('near', i >= 0);
    if (i < 0) {
      c.mark = -1;
      c.fly(c.wide(), T);
      return;
    }
    card.replaceChildren(...blockCard(i, () => enter(i, false), () => enter(i, true), go));
    card.classList.remove('in');
    void card.offsetWidth;
    card.classList.add('in');
    c.mark = i;
    c.markC = glowOf(i);
    c.fly(c.near(i, room()), T);
  }
  const turn = (d: number) => go(sel < 0 ? Math.min(n, BLOCKS - 1) : (sel + d + BLOCKS) % BLOCKS, 0.95);
  /** Down onto their rink, and straight into it. */
  function enter(i: number, war: boolean) {
    el.classList.add('leave');
    audio.play('whiff', { vol: 0.8 });
    c.fly(c.dive(i), 0.62);
    at(470, () => cut(() => playBlock(i, war)));
  }

  // your blocks' cut for the day, and what to do about it
  const paintPurse = () => {
    const w = cutWaiting();
    const day = cutADay();
    purse.replaceChildren(
      ...(w.cash
        ? [btn(`COLLECT $${w.cash}`, collect, 'cut', w.days > 1 ? `${w.days} days' cut` : 'your cut')]
        : day
          ? [h('span', { class: 'paid' }, `YOUR BLOCKS PAY $${day} A DAY`)]
          : []),
    );
  };
  function collect() {
    const was = save.cash;
    const got = takeCut();
    if (!got) return;
    const to = cash.getBoundingClientRect();
    // a coin or three off every block you run
    const each = Math.max(2, Math.min(4, Math.round(14 / Math.max(1, n))));
    for (let i = 0; i < n; i++) {
      const [x, y] = c.project(c.over(i, 6));
      c.burst(c.over(i, 4), ['#ffd76a', '#fff0b0'], 7, 9);
      for (let k = 0; k < each; k++) coin(x, y, to.left + to.width / 2, to.top + to.height / 2, i * 45 + k * 60);
    }
    audio.play('cash');
    audio.buzz([12, 40, 12, 40, 12]);
    roll(cash, was, save.cash, 700 + n * 45);
    purse.replaceChildren(adOffer('takings', `DOUBLE IT  +$${got}`, 'watch a short ad', () => {
      const a = save.cash;
      save.cash += got;
      persist();
      roll(cash, a, save.cash, 200);
    }, `+$${got} MORE`));
    at(5000, () => purse.querySelector('button') || paintPurse());
  }
  paintPurse();

  // ---- where the pins go
  c.onFrame = () => {
    if (!live()) return void (c.onFrame = null);
    const near = el.classList.contains('near');
    for (let i = 0; i < pins.length; i++) {
      const [x, y, k] = c.project(c.over(i, i === 7 ? 6 : 8));
      const off = k < 0 || x < -60 || y < -60 || x > c.W + 60 || y > c.H + 60;
      pins[i].style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      pins[i].classList.toggle('off', off || near || show);
    }
  };

  // ---- a thumb on the glass: push the view about, flick between blocks, tap one
  let from: { x: number; y: number; t: number; px: number; py: number; far: boolean } | null = null;
  el.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('button, .ccard, .top')) return;
    if (show) return skip();
    from = { x: e.clientX, y: e.clientY, t: performance.now(), px: e.clientX, py: e.clientY, far: false };
    c.held = true;
  });
  el.addEventListener('pointermove', (e) => {
    if (!from) return;
    c.drag((e.clientX - from.px) / c.W, (e.clientY - from.py) / c.H);
    from.px = e.clientX;
    from.py = e.clientY;
    if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > 12) from.far = true;
  });
  const up = (e: PointerEvent) => {
    if (!from) return;
    const f = from;
    from = null;
    c.held = false;
    const dx = e.clientX - f.x;
    if (!f.far) {
      const i = c.at(e.clientX, e.clientY);
      if (i >= 0 && i !== sel) {
        audio.play('click');
        go(i);
      } else if (i < 0 && sel >= 0) go(-1);
    } else if (sel >= 0 && Math.abs(dx) > 60 && performance.now() - f.t < 420) turn(dx < 0 ? 1 : -1);
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', () => {
    from = null;
    c.held = false;
  });
  const key = (e: KeyboardEvent) => {
    if (!live()) return window.removeEventListener('keydown', key);
    if (document.querySelector('.over')) return;
    if (show) return skip();
    if (e.key === 'ArrowRight') turn(1);
    else if (e.key === 'ArrowLeft') turn(-1);
    else if (e.key === 'Enter') (card.querySelector('.cgo') as HTMLElement | null)?.click();
    else if (e.key === 'Escape') sel >= 0 ? go(-1) : mainMenu();
  };
  window.addEventListener('keydown', key);

  // ---- it changes hands
  let skip = () => {};
  function settle(i: number) {
    show = false;
    skip = () => {};
    el.classList.remove('show');
    bill.classList.remove('on');
    c.look.forEach((_, k) => {
      const q = lookOf(k);
      if (JSON.stringify(q) !== JSON.stringify(c.look[k])) c.set(k, q);
    });
    alarms();
    sel = -2;
    go(i, 1.5);
  }
  const say = (small: string, big: string, sub: string) => {
    bill.replaceChildren(h('small', null, small), h('h1', null, big), h('p', null, sub));
    bill.style.setProperty('--c1', save.crew.c1);
    bill.style.setProperty('--c2', mine());
    bill.classList.add('on');
  };
  const works = (i: number, k: number, gap: number) => {
    const col = [save.crew.c1, save.crew.c2, mine(), '#fff3c4'];
    for (let j = 0; j < k; j++)
      at(j * gap, () => {
        if (!show) return;
        const [x, y, z] = c.over(i, 0);
        const p: [number, number, number] = [x + (Math.random() - 0.5) * 34, y + 17 + Math.random() * 13, z - 4 - Math.random() * 14];
        c.burst(p, [col[j % 4], col[(j + 1) % 4]], 70, 17 + Math.random() * 8);
        audio.play('thud', { vol: 0.5, rate: 1.1 + Math.random() * 0.5 });
      });
  };
  function takeover(i: number) {
    const last = i === BLOCKS - 1;
    el.classList.add('show');
    sel = i;
    const p = c.near(i, 0);
    c.fly({ ...p, d: p.d * 1.18, el: p.el + 0.09 }, 0);
    c.fly(p, 3.4);
    // out go their lights
    at(420, () => {
      c.dim(i, true);
      audio.play('boards', { vol: 0.7, rate: 0.7 });
    });
    at(1050, () => {
      const [x, , z] = c.over(i);
      c.set(i, lookOf(i, i + 1));
      c.dim(i);
      c.mark = i;
      c.markC = mine();
      c.light(mine(), 0.9);
      c.ring(x, z, mine());
      at(180, () => c.ring(x, z, '#ffffff'));
      audio.play('bighit');
      audio.play('horn', { vol: 0.5 });
      audio.play('cheer');
      audio.buzz([40, 40, 90]);
      say(last ? 'EVERY LAST BLOCK' : `${i + 1} OF ${BLOCKS}`, `${hoodOf(i)} IS YOURS`, last ? 'Nobody left to beat. They will all want it back.' : `It pays you $${cutOf(i, count(blockStars(i)))} a day${i === 1 ? '. Watch your back: somebody will want theirs' : ''}`);
      works(i, last ? 6 : 7, 260);
    });
    if (last) {
      at(3300, () => c.fly(c.wide(), 2));
      for (let k = 0; k < BLOCKS; k++)
        at(3900 + k * 230, () => {
          works(k, 2, 180);
          const [x, , z] = c.over(k);
          c.ring(x, z, mine());
        });
    }
    const t = at(last ? 7600 : 4100, () => settle(last ? -1 : i + 1));
    skip = () => {
      clearTimeout(t);
      settle(last ? -1 : i + 1);
    };
  }
  function heldIt(i: number) {
    el.classList.add('show');
    sel = i;
    const p = c.near(i, 0);
    c.fly({ ...p, d: p.d * 1.12 }, 0);
    c.fly(p, 2.6);
    c.mark = i;
    c.markC = mine();
    at(450, () => {
      const [x, , z] = c.over(i);
      c.ring(x, z, mine());
      c.light(mine(), 0.6);
      audio.play('bighit');
      audio.play('cheer');
      audio.buzz([30, 30, 60]);
      const k = save.turf?.held || 1;
      const left = toHeldBag(k);
      say('TURF WAR WON', `${hoodOf(i)} STAYS YOURS`, left === 3 ? 'They left a bag behind' : `${left} more and they leave a bag behind`);
      works(i, 4, 260);
    });
    const t = at(3000, () => settle(i));
    skip = () => {
      clearTimeout(t);
      settle(i);
    };
  }

  mount(el);
  if (o.took !== undefined) takeover(o.took);
  else if (o.held !== undefined) heldIt(o.held);
  else {
    alarms();
    // the whole place, then down to whoever's next
    const w = raidOn();
    const to = o.at ?? (w ? w.i : n < BLOCKS ? n : -1);
    if (o.at === undefined) c.fly({ ...c.wide(), el: c.wide().el + 0.12 }, 0);
    else c.fly(c.near(to, room()), 0);
    go(to, o.at === undefined ? 1.9 : 0.01);
  }
  if (owed.length) at(900, () => toast(`★ ${owed[owed.length - 1].n} STARS: ${owed.map(mileText).join(' + ')}`));
  if (import.meta.env.DEV) (window as unknown as { __map: unknown }).__map = { c, go, collect, skip: () => skip() };
}

/** The label over a block, seen from up high. */
function paintPin(p: HTMLElement, i: number) {
  const n = save.circuit;
  const t = TEAMS[i];
  const war = raidOn()?.i === i;
  const st = i < n ? 'yours' : i === n ? 'next' : 'locked';
  p.classList.add(st);
  if (war) p.classList.add('war');
  p.style.setProperty('--c', st === 'yours' ? mine() : neonOf(t.c1, t.c2));
  p.replaceChildren(
    h(
      'span',
      null,
      war ? h('b', null, 'TURF WAR') : st === 'next' ? h('b', null, 'NEXT') : null,
      st === 'locked' ? h('em', null, i + 1) : starRow(blockStars(i)),
      h('small', null, t.hood === 'Everywhere' ? 'The Syndicate' : t.hood),
    ),
  );
  p.setAttribute('aria-label', `${t.hood}: ${t.name}`);
}

/** All about one block. */
function blockCard(i: number, on: () => void, defend: () => void, go: (i: number) => void): HTMLElement[] {
  const n = save.circuit;
  const t = TEAMS[i];
  const war = raidOn()?.i === i;
  const st = i < n ? 'yours' : i === n ? 'next' : 'locked';
  const m = blockStars(i);
  const mineO = teamOverall(save.crew);
  const o = teamOverall(t);
  let best = 0;
  for (let k = 1; k < 5; k++) if (overall(t.roster[k]) > overall(t.roster[best])) best = k;
  const pic = h('canvas', { class: 'cpic' });
  requestAnimationFrame(() => portrait(pic, t, best, false, false));
  const star = t.roster.find((p) => p.trait);
  const w = (v: number) => `width:${Math.max(6, Math.min(100, (v - 50) * 2))}%`;
  const note = war
    ? "They want it back, tonight only. Street rules, short quarters. Lose and it's still yours."
    : st === 'yours'
      ? `Yours. Pays $${cutOf(i, count(m))} a day${count(m) < 3 ? `, $${cutOf(i, 3)} with every star` : ''}.`
      : st === 'locked'
        ? `${TEAMS[n].hood} first. Then we'll see.`
        : t.blurb;
  const diff = DIFFS[war ? raidDiff(i) : STAGE_DIFF[i]];
  return [
    h(
      'div',
      { class: 'chd ' + st, style: `--c1:${t.c1};--c2:${t.c2}` },
      pic,
      h('div', { class: 'cname' }, h('small', null, `${i + 1} · ${t.hood}`), h('h2', { class: t.name.length > 13 ? 'long' : '' }, t.name), h('p', null, `${arenaById(STAGE_ARENA[i]).name} · ${diff}`)),
    ),
    h('p', { class: 'cnote' + (war ? ' war' : '') }, note),
    h(
      'div',
      { class: 'covr' },
      h('div', null, h('small', null, 'THEM'), h('div', { class: 'bar' }, h('i', { style: w(o) + `;background:${neonOf(t.c1, t.c2)}` })), h('b', null, o)),
      h('div', null, h('small', null, 'YOU'), h('div', { class: 'bar' }, h('i', { style: w(mineO) + `;background:${mine()}` })), h('b', { class: mineO >= o ? 'ok' : '' }, mineO)),
    ),
    star && st !== 'yours' ? h('div', { class: 'cstar', style: `--tc:${TRAITS[star.trait!].color}` }, h('b', null, `★ ${TRAITS[star.trait!].name}`), ` ${shortName(star.name).toUpperCase()}`) : null,
    h('div', { class: 'cjobs' }, starText(i).map((x, k) => h('div', { class: m & (1 << k) ? 'on' : '' }, h('i', null, '★'), x))),
    h(
      'div',
      { class: 'cfoot' },
      war
        ? [btn('DEFEND IT ▶', defend, 'red cgo', `+$${raidPay(i)}`)]
        : st === 'locked'
          ? [btn(`TO ${TEAMS[n].hood} ▶`, () => go(n), 'ghost cgo')]
          : [btn(st === 'next' ? 'TAKE IT ▶' : 'RUN IT BACK ▶', on, 'pri cgo', st === 'next' ? `$${150 + i * 50} + a recruit` : m === 7 ? 'just for cash' : `${3 - count(m)} star${count(m) === 2 ? '' : 's'} left`)],
    ),
  ].filter((x): x is HTMLDivElement => !!x);
}

/** A coin from here to there, over the top. */
export function coin(x0: number, y0: number, x1: number, y1: number, wait: number) {
  const e = h('i', { class: 'coin' });
  document.body.appendChild(e);
  const a = Math.random() * 40 - 20;
  const mx = x0 + (x1 - x0) * 0.35 + a * 2;
  const my = Math.min(y0, y1) - 20 - Math.random() * 50;
  const T = (x: number, y: number, k: number) => `translate(${x}px,${y}px) scale(${k})`;
  const an = e.animate?.(
    [
      { transform: T(x0, y0, 0), offset: 0 },
      { transform: T(x0 + a, y0 - 26, 1.25), offset: 0.22, easing: 'ease-in' },
      { transform: T(mx, my, 1.1), offset: 0.58 },
      { transform: T(x1, y1, 0.6), offset: 1 },
    ],
    { duration: 820, delay: wait, fill: 'both', easing: 'ease-out' },
  );
  if (!an) return e.remove();
  an.onfinish = () => {
    e.remove();
    audio.play('click', { vol: 0.25, rate: 1.5 + Math.random() * 0.5 });
  };
}

/** Run a cash readout up to what it is now. */
export function roll(el: HTMLElement, from: number, to: number, wait = 0, dur = 700) {
  const t0 = performance.now() + wait;
  const step = (now: number) => {
    const k = Math.max(0, Math.min(1, (now - t0) / dur));
    el.textContent = `$${Math.round(from + (to - from) * (1 - (1 - k) ** 3))}`;
    if (k < 1 && el.isConnected) requestAnimationFrame(step);
    else el.classList.add('flash');
  };
  requestAnimationFrame(step);
}

// ---------------------------------------------------------------- after a game for one

/** On the results: the block's three stars, the new ones stamped on, and how far off the next reward is. */
export function turfPanel(g: TurfGain): HTMLElement {
  const text = starText(g.i);
  const fresh = g.now & ~g.was;
  let k = 0;
  const mile = nextMile();
  return h(
    'div',
    { class: 'panel turf' + (fresh ? ' got' : '') },
    h('h3', null, TEAMS[g.i].hood.toUpperCase(), h('em', null, `★ ${g.total}/${BLOCKS * 3}`)),
    h(
      'div',
      { class: 'cjobs' },
      text.map((x, i) => {
        const b = 1 << i;
        const isNew = !!(fresh & b);
        return h('div', { class: (g.now & b ? 'on' : '') + (isNew ? ' new' : ''), style: isNew ? `--d:${0.5 + 0.35 * k++}s` : '' }, h('i', null, '★'), x, isNew ? h('em', null, 'NEW') : null);
      }),
    ),
    g.miles.length
      ? h('p', { class: 'tmile won' }, g.miles.map((m) => `${m.n} STARS: ${mileText(m)}`).join(' · '))
      : mile
        ? h('p', { class: 'tmile' }, `${mile.n - g.total} more for ${mileText(mile)}`)
        : null,
    g.held ? h('p', { class: 'tmile won' }, g.bag !== undefined ? `TURF WAR ${g.held}: THEY LEFT A ${g.bag ? 'GOLD ' : ''}BAG BEHIND` : `TURF WARS WON: ${g.held} · A BAG IN ${toHeldBag(g.held)}`) : null,
  );
}

// ---------------------------------------------------------------- without the city

function circuitList(o: MapGo) {
  startDemo();
  const w = raidOn();
  const got = cutWaiting();
  const cash = h('div', { class: 'cash' }, `$${save.cash}`);
  const el = scr(
    '',
    topBar(['STREET CIRCUIT', h('small', null, `★ ${starTotal()}/${BLOCKS * 3}`)], mainMenu, cash),
    h(
      'div',
      { class: 'body' },
      h('p', { class: 'note', style: 'margin:0 0 8px' }, `Beat each crew on their own floor with your crew (${teamOverall(save.crew)} OVR). Every first win pays big, opens the next block and lets you poach one of their players.`),
      got.cash
        ? h('div', { style: 'margin:0 0 8px' }, btn(`COLLECT $${got.cash}`, () => {
            const was = save.cash;
            takeCut();
            audio.play('cash');
            roll(cash, was, save.cash);
            el.querySelector('.cut')?.remove();
          }, 'cut', "your blocks' cut"))
        : null,
      w
        ? h('div', { class: 'stage next', onclick: () => (audio.play('confirm'), playBlock(w.i, true)) }, h('div', { class: 'n' }, '!'), h('div', { class: 'grow' }, h('h4', null, `TURF WAR: ${TEAMS[w.i].hood}`), h('p', null, `The ${TEAMS[w.i].name.replace(/^The /, '')} want it back tonight. ${DIFFS[raidDiff(w.i)]}, street rules, short quarters.`)), h('div', { class: 'st' }, `+$${raidPay(w.i)}`), h('div', { class: 'go' }, 'DEFEND ▶'))
        : null,
      TEAMS.map((t, i) => {
        const done = i < save.circuit;
        const next = i === save.circuit;
        const pt = h('canvas', { class: 'pt' });
        requestAnimationFrame(() => portrait(pt, t, 1, false));
        return h(
          'div',
          { class: 'stage' + (done ? ' done' : next ? ' next' : ' locked'), onclick: () => (audio.play('confirm'), playBlock(i)) },
          h('div', { class: 'n' }, i + 1),
          h('div', { class: 'sw', style: `background:linear-gradient(${t.c1} 60%, ${t.c2} 60%)` }),
          pt,
          h('div', { class: 'grow' }, h('h4', null, t.name), h('p', null, `${t.hood} · ${arenaById(STAGE_ARENA[i]).name} · ${DIFFS[STAGE_DIFF[i]]} · ${starText(i).slice(1).join(' · ').toLowerCase()}`)),
          h('div', { class: 'st' }, `${teamOverall(t)} OVR`, h('br'), done ? starRow(blockStars(i)) : next ? `$${150 + i * 50} + RECRUIT` : 'LOCKED'),
          next ? h('div', { class: 'go' }, 'PLAY ▶') : null,
        );
      }),
      save.circuit >= TEAMS.length ? h('div', { class: 'panel tape' }, h('h3', null, 'YOU RUN THE CITY'), h('p', { class: 'note' }, 'Every crew beaten. Go back for the stars, and mind who turns up at the door.')) : null,
    ),
  );
  mount(el);
  if (o.took !== undefined) toast(`${hoodOf(o.took)} IS YOURS`);
  el.querySelectorAll('.stage')[o.at ?? 0]?.scrollIntoView({ block: 'center' });
  if (o.at === undefined) el.querySelector('.stage.next')?.scrollIntoView({ block: 'center' });
}
