// WINNER STAYS after hours: the clock on the wall, the line from sundown to sunrise, and what goes on when it gets later.
import { KIND_NAME } from '../data/gear';
import { type Arena, at } from '../game/arenas';
import { audio } from '../game/audio';
import { DAWN, HOURS, clockOf, minuteOf } from '../run';
import { type Late, save } from '../store';
import { btn, h, mount, scr, toast } from './dom';
import { heroJolt, standOn } from './game';
import { gearPic } from './gearpic';

// ---- a clock with red numbers

/** One digit of it, 20 across and 36 down: which bars are lit for each number, and the bars. */
const LIT: Record<string, string> = { ' ': '', 0: 'abcdef', 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg', 5: 'acdfg', 6: 'acdefg', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
const across = (y: number) => `M3.7 ${y}l2.500-2.500h7.600l2.500 2.500-2.500 2.500H6.200z`;
const down = (x: number, y: number) => `M${x} ${y}l2.500 2.500v8.800l-2.500 2.500-2.500-2.500v-8.800z`;
const BARS: Record<string, string> = { a: across(3), b: down(17, 3.7), c: down(17, 18.7), d: across(33), e: down(3, 18.7), f: down(3, 3.7), g: across(18) };
const AT = [0, 23, 55, 78];
const face = (on: (i: number) => string, dots: boolean) =>
  `<svg viewBox="-1 -1 105 38"><g transform="translate(3.200) skewX(-5)">${AT.map((x, i) => `<g transform="translate(${x})">${on(i).split('').map((k) => `<path d="${BARS[k]}"/>`).join('')}</g>`).join('')}${dots ? '<circle cx="49" cy="12" r="2.800"/><circle cx="49" cy="24" r="2.800"/>' : ''}</g></svg>`;

export interface Led {
  el: HTMLElement;
  set(min: number, col?: string): void;
  /** Run it on to another time, fast and then slower, and `done` when it gets there. */
  run(to: number, col: string, ms: number, done?: () => void, tick?: (u: number) => void): void;
}
/** A clock showing so many minutes past noon, its numbers in the colour of the hour. How big is up to its font size. */
export function led(min: number, col: string, cls = ''): Led {
  const lit = h('span', { class: 'lon' });
  const ap = h('i', { class: 'lap' }, h('u', null, 'AM'), h('u', null, 'PM'));
  const el = h('span', { class: 'led ' + cls, role: 'img' }, h('span', { class: 'loff', html: face(() => 'abcdefg', true) }), lit, ap);
  let now = -1;
  let go = 0;
  const set = (m: number, c?: string) => {
    if (c) el.style.setProperty('--lc', c);
    m = Math.round(m);
    if (m === now) return;
    now = m;
    const [t, half] = clockOf(m);
    const s = t.replace(':', '').padStart(4, ' ');
    lit.innerHTML = face((i) => LIT[s[i]], true);
    [...ap.children].forEach((u) => u.classList.toggle('on', u.textContent === half));
    el.setAttribute('aria-label', `${t} ${half}`);
  };
  set(min, col);
  return {
    el,
    set(m, c) {
      go++;
      set(m, c);
    },
    run(to, c, ms, done, tick) {
      const id = ++go;
      const from = now;
      const t0 = performance.now();
      const step = (t: number) => {
        if (id !== go || !el.isConnected) return;
        const u = Math.max(0, Math.min(1, (t - t0) / ms));
        const e = u * u * (3 - 2 * u);
        const was = now;
        set(u < 1 ? from + (to - from) * e : to, u > 0.5 ? c : undefined);
        if (now !== was) tick?.(u);
        if (u < 1) requestAnimationFrame(step);
        else done?.();
      };
      requestAnimationFrame(step);
    },
  };
}

// ---- sundown to sunrise

/** The night, an hour at a time: as far as they've ever got is lit, and where it is now stands up. */
export function nightLine(now: number, reach: number, pick?: (hour: number) => void, cls = '') {
  return h(
    'div',
    { class: 'nln ' + cls },
    HOURS.map((H, i) =>
      h(pick ? 'button' : 'i', {
        class: (i <= reach ? 'lit' : 'shut') + (i === now ? ' at' : '') + (i === reach + 1 ? ' nx' : '') + (i === DAWN ? ' up' : ''),
        style: `--lc:${H.c}`,
        title: i <= reach ? `${H.at} · ${H.name}` : H.at,
        'aria-label': H.at,
        onclick: pick && (() => pick(i)),
      }),
    ),
  );
}

/** What time you want to start: turn it as far on as you've ever got. The light on the floor goes round with it. */
export function nightBar(from: number, reach: number, best: (hour: number) => number, turned: (hour: number) => void) {
  let at = Math.min(from, reach);
  const clock = led(minuteOf(at), HOURS[at].c);
  const word = h('div', { class: 'ntx' });
  const line = h('div', { class: 'ntl' });
  const el = h('div', { class: 'ntb' + (reach ? '' : ' first') });
  const less = h('button', { class: 'ntv', 'aria-label': 'Earlier', onclick: () => to(at - 1) }, '◀');
  const more = h('button', { class: 'ntv', 'aria-label': 'Later', onclick: () => to(at + 1) }, '▶');
  const draw = () => {
    const H = HOURS[at];
    const b = best(at);
    el.style.setProperty('--lc', H.c);
    word.replaceChildren(
      h('b', null, H.at, reach ? h('em', null, H.name) : null),
      h('span', null, reach ? H.d : 'Beat the king, and it’s 10 PM.', b && at ? h('u', null, `BEST FROM HERE ${b}`) : null),
    );
    word.classList.remove('swap');
    void word.offsetWidth;
    word.classList.add('swap');
    line.replaceChildren(nightLine(at, reach, to));
    less.classList.toggle('off', at === 0);
    more.classList.toggle('off', at === reach);
  };
  const to = (hour: number) => {
    if (hour < 0) return void audio.play('back');
    if (hour > reach) {
      audio.play('back');
      if (hour <= DAWN) toast(hour === reach + 1 ? `BEAT THE KING AT ${HOURS[reach].at} AND IT’S ${HOURS[hour].at}` : `NOBODY’S SEEN ${HOURS[hour].at} YET`);
      return;
    }
    if (hour === at) return;
    audio.play('click');
    const far = Math.abs(hour - at);
    at = hour;
    draw();
    clock.run(minuteOf(at), HOURS[at].c, 420 + far * 130);
    turned(at);
  };
  draw();
  el.append(...(reach ? [less, clock.el, more] : [clock.el]), h('div', { class: 'ntr' }, word, line));
  return el;
}

// ---- it gets later

/** The king's down and the clock goes round: the sky first, then what they call it from here on, then whatever somebody left
 *  lying about for the first one to get this far. A long look the first time; after that it goes by on its own. */
export function lateScreen(o: { late: Late; man: number; arena: Arena; from: number; head: string; reach: number; n: number; go: () => void }) {
  const { late } = o;
  const am = late.hour > DAWN;
  const H = am ? null : HOURS[late.hour];
  const col = H ? H.c : '#ffd23a';
  const T = am ? 3.6 : late.first ? 2.7 : 1.7;
  const clock = led(minuteOf(o.from), HOURS[Math.min(DAWN, Math.floor(o.from))].c, 'big');
  const stage = (hr: number, secs?: number) => standOn(save.crew, o.man, 'win', at(o.arena, hr), 0.24, { back: true, T: secs });
  stage(o.from);
  let gone = false;
  const go = () => {
    if (gone) return;
    gone = true;
    o.go();
  };
  const g = late.gear;
  const word = h(
    'div',
    { class: 'lword' },
    h('h1', null, H ? H.name : 'YOU HELD IT ALL NIGHT'),
    h('p', null, H ? H.d : `${o.n} straight and nobody left to play. Go get breakfast.`),
    late.first
      ? h(
          'div',
          { class: 'lleft' },
          g ? h('div', { class: 'lpic' }, gearPic(g)) : null,
          h('div', { class: 'grow' }, h('small', null, g ? (am ? 'FOR THE WALK HOME' : 'SOMEBODY LEFT THIS LYING AROUND') : 'FIRST TIME HERE'), h('b', null, g ? g.name : H ? H.at : 'MORNING'), g ? h('span', null, `${KIND_NAME[g.k]} · in your locker`) : null),
          h('em', null, `+$${late.cash.toLocaleString('en-US')}`),
        )
      : null,
  );
  const foot = h('div', { class: 'foot' }, late.first || am ? btn(am ? 'WHAT A NIGHT ▶' : 'KEEP THE FLOOR ▶', go, 'pri big') : null);
  const el = scr('live later' + (am ? ' am' : ''), h('div', { class: 'lin' }, h('small', { class: 'lhead' }, o.head), clock.el, nightLine(am ? DAWN : late.hour, Math.max(o.reach, Math.min(DAWN, late.hour)), undefined, 'long'), word, foot));
  el.style.setProperty('--lc', col);
  // (seen it before? a tap and you're on your way)
  if (!late.first && !am) el.addEventListener('click', go);
  mount(el);
  setTimeout(
    () => {
      if (!el.isConnected) return;
      const hr = am ? 9 : late.hour;
      stage(hr, T);
      let n = 0;
      clock.run(
        minuteOf(hr),
        col,
        T * 1000,
        () => {
          audio.play('bighit');
          audio.play(am ? 'win' : 'horn', { vol: am ? 1 : 0.35 });
          audio.say(H ? H.say : 'Morning! You held it all night!', true);
          if (save.settings.vibrate) audio.buzz([40, 40, 120]);
          heroJolt(0.7, 0.18);
          el.classList.add('there');
          if (late.first) setTimeout(() => el.isConnected && audio.play('cash'), 620);
          if (!late.first && !am) setTimeout(() => el.isConnected && go(), 2300);
        },
        (u) => n++ % 5 === 0 && audio.play('tick', { vol: 0.25 + u * 0.3, rate: 0.8 + u * 0.5 }),
      );
    },
    late.first || am ? 900 : 450,
  );
}
