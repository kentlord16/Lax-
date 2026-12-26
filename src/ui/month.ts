// The first time you're in, each month: what it's called, what's turned up on the floors, and the three things that are on
// the Street Pass while it lasts and never otherwise. He tries them on for you.
import { gearOf } from '../data/gear';
import { audio } from '../game/audio';
import { shower } from '../game/bits';
import { isOpen } from '../opens';
import { AT, LOOT_XP, monthOf } from '../season';
import { kit, passState, persist, save } from '../store';
import { btn, h, mount, scr } from './dom';
import { soloStage } from './game';
import { gearPic } from './gearpic';
import { mainMenu } from './menus';
import { monthSign, passScreen } from './pass';

/** Is it a month they haven't been told about? (Nobody new is told till he's got the pass to do something about it with; and
 *  the scripts that take the pictures, news 99, have been told everything there'll ever be.) */
export const monthDue = () => save.stats.games >= 3 && (save.news || 0) < 99 && isOpen(save.modes, 'pass') && save.mon !== passState().m;

export function monthCard(done: () => void = mainMenu) {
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
        h('div', { class: 'mngo' }, btn('LET’S GO', () => (audio.play('confirm'), done()), 'pri'), btn('SEE THE PASS', () => (audio.play('click'), passScreen(mainMenu)))),
      ),
    ),
  );
  // he's in it already
  m.wears(kit());
  m.tryOn('top', M.hat);
  setTimeout(() => burst(46), 420);
  audio.play('win', { vol: 0.5 });
}
