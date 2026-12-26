// The first time you're in, each month: what it's called, what's turned up on the floors, and the three things that are on
// the Street Pass while it lasts and never otherwise. He tries them on for you.
import { gearOf } from '../data/gear';
import { audio } from '../game/audio';
import { shower } from '../game/bits';
import { isOpen } from '../opens';
import { AT, LOOT_XP, MONTHS, monthOf } from '../season';
import { kit, owns, passState, persist, save } from '../store';
import { btn, h, mount, scr } from './dom';
import { soloStage } from './game';
import { gearPic } from './gearpic';
import { mainMenu } from './menus';
import { monthSign, passScreen } from './pass';

/** All twelve, and whose hats you've got: the one it is now has a line under it. */
function theYear(now: string) {
  const got = MONTHS.map((m) => owns(gearOf('top', m.hat)!));
  const n = got.filter(Boolean).length;
  return h(
    'div',
    { class: 'mnyear' },
    h('small', null, 'THE YEAR ', h('b', null, `${n}/12`), n === 12 ? ' HATS. ALL OF THEM.' : ' HATS'),
    h('div', null, MONTHS.map((m, i) => monthSign(m, `mnq${got[i] ? ' on' : ''}${m.id === now ? ' now' : ''}`))),
  );
}

/** Is it a month they haven't been told about? (Nobody new is told till he's got the pass to do something about it with; and
 *  the scripts that take the pictures, news 99, have been told everything there'll ever be.) */
export const monthDue = () => save.stats.games >= 3 && (save.news || 0) < 99 && isOpen(save.modes, 'pass') && save.mon !== passState().m;

/** `again`: he's asked to see it (off the pass), so that's where he's going back to. */
export function monthCard(done: () => void = mainMenu, again = false) {
  const P = passState();
  const M = monthOf(P.m);
  save.mon = P.m;
  persist();
  // (the big thing's on the side with nothing written on it)
  const m = soloStage({ left: -0.18, far: 3.4, beside: [-5.6, 5] });
  const three = [
    ['top', M.hat, AT.hat],
    ['ball', M.ball, AT.ball],
    ['trail', M.trail, AT.trail],
  ] as const;
  const burst = (n: number) => shower(m.fx, M, -4, 4, n);
  const cards = three.map(([k, id, tier], i) => {
    const g = gearOf(k, id)!;
    return h(
      'button',
      {
        class: 'mnc',
        style: `animation-delay:${0.62 + i * 0.13}s`,
        onclick: () => {
          audio.play('click');
          cards.forEach((c, j) => c.classList.toggle('on', j === i));
          m.wears(kit());
          m.tryOn(k, id);
          m.mirror(k === 'top');
          if (k !== 'top') m.show();
        },
      },
      gearPic(g),
      h('b', null, g.name),
      h('small', null, `TIER ${tier}`),
    );
  });
  mount(
    scr(
      'live monthx',
      h(
        'div',
        { class: 'mnl', style: `--m1:${M.c1};--m2:${M.c2}` },
        h('small', { class: 'mnw' }, monthSign(M), `IT’S ${M.cal}`),
        h('h1', null, M.name),
        h('p', { class: 'mnsay' }, M.line),
        h('div', { class: 'mnt' }, 'ON THE PASS, AND ONLY THIS MONTH'),
        h('div', { class: 'mncs' }, cards),
        h('p', { class: 'mnloot' }, monthSign(M, 'mini'), h('span', null, h('b', null, M.loot[1]), ` fall out of people who get hit: +${LOOT_XP} XP each.`)),
        h('div', { class: 'mngo' }, again ? btn('BACK TO THE PASS', () => (audio.play('click'), done()), 'pri') : [btn('LET’S GO', () => (audio.play('confirm'), done()), 'pri'), btn('SEE THE PASS', () => (audio.play('click'), passScreen(mainMenu)))]),
      ),
      theYear(M.id),
    ),
  );
  // he's in it already
  m.wears(kit());
  m.tryOn('top', M.hat);
  setTimeout(() => burst(46), 420);
  audio.play('win', { vol: 0.5 });
}
