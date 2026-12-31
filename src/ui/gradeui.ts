// The letter you got: stamped next to you on the results, and what it was made of.
import { LETTERS, type Mark, markText } from '../grade';
import { gradeCol } from '../game/gradehud';
import { h } from './dom';

const split = (at: number) => [LETTERS[at][0], LETTERS[at][1]] as const;

/** The letter itself, any size. */
export function letterOf(at: number, cls = '') {
  const [l, s] = split(at);
  return h('b', { class: 'grl ' + cls, style: `--gc:${gradeCol(at)}` }, l, s ? h('sup', null, s === '-' ? '–' : s) : null);
}
/** Slammed down beside him. */
export const stampOf = (at: number) => h('div', { class: 'grstamp', style: `--gc:${gradeCol(at)}` }, h('small', null, 'GRADE'), letterOf(at));

/** What you did for it and what it cost you. */
export function gradePanel(g: { at: number; up: [Mark, number][]; down: [Mark, number][] }, me?: { usual: number; best: boolean }) {
  const row = ([k, n]: [Mark, number], up: boolean) => h('div', { class: up ? 'u' : 'd' }, h('i', null), h('span', null, markText(k)), h('b', null, n > 1 ? `×${n}` : ''));
  const diff = me && me.usual >= 0 ? g.at - me.usual : 0;
  // (did nothing, good or bad, and there's nothing to hold it up against)
  if (!g.up.length && !g.down.length && !me?.best && !(me && me.usual >= 0)) return null;
  return h(
    'div',
    { class: 'panel grpan' },
    h('h3', null, 'YOUR GRADE', me?.best ? h('em', null, 'BEST YET') : me && me.usual >= 0 ? h('em', { class: diff < 0 ? 'dn' : '' }, 'USUALLY ', letterOf(me.usual)) : null),
    h('div', { class: 'grwhy' }, h('div', null, g.up.map((x) => row(x, true))), h('div', null, g.down.map((x) => row(x, false)))),
  );
}
