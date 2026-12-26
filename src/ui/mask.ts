// MASK OFF, off the floor: what it says about their goalie before a game, and what became of his mask after it.
import type { Gear } from '../data/gear';
import { MASKS } from '../data/masks';
import { shortName } from '../data/teams';
import { audio } from '../game/audio';
import type { MatchResult } from '../game/match';
import { STRAIGHT } from '../game/maskoff';
import { portrait } from '../game/render';
import type { TeamDef } from '../sim/types';
import { maskStake, wearGear } from '../store';
import { btn, h } from './dom';
import { soon } from './gearpic';

export const COUNTED = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];

/** Their goalie, close up, in his. */
export function maskPic(t: TeamDef, cls = '', face = 0.5) {
  const cv = h('canvas', { class: 'mkpic ' + cls });
  soon(() => cv.isConnected && portrait(cv, t, 5, false, false, face, 'mask'));
  return cv;
}

/** After a game: the one you knocked off him, or how near you got to it. */
export function maskPanel(r: MatchResult, got: Gear | undefined, foe: TeamDef): HTMLElement | null {
  const q = r.mask;
  if (!q) return null;
  const M = MASKS[q.i];
  const him = shortName(foe.roster[5].name);
  const card = (cls: string, head: string, title: string, text: string, act?: HTMLElement) =>
    h('div', { class: 'panel mkp ' + cls }, h('h3', null, head), h('div', { class: 'mkr' }, maskPic(foe), h('div', { class: 'grow' }, h('b', null, title), h('span', null, text), act ?? null)));
  if (got) {
    const on = btn('PUT IT ON', () => {
      wearGear(got);
      audio.play('confirm');
      on.replaceWith(h('div', { class: 'mkon' }, '✓ IT’S ON'));
    }, 'sm pri');
    return card('got', 'MASK OFF', M.name, `${COUNTED[STRAIGHT]} straight past ${him}, and it’s your goalie’s now.`, on);
  }
  if (q.off && q.need) return card('', 'MASK OFF', 'HE’S HANGING ON TO IT', `Do that to ${him} on ${q.need} or harder and ${M.name} is yours.`);
  if (!q.off && !q.own && !q.need && q.best === STRAIGHT - 1) return card('near', 'ONE SHORT', `${M.name} STAYS PUT`, `${COUNTED[q.best]} straight past ${him}. One more and it was yours.`);
  return null;
}

/** Before it: is there one to be had, and how. (`all`: say so if you've already got it, too.) */
export function maskTag(foe: TeamDef, diff: number, all = false): HTMLElement | null {
  const q = maskStake(foe, diff);
  if (!q || (q.own && !all)) return null;
  const how = q.own ? 'GOT HIS MASK' : q.need ? `ONLY ON ${q.need}` : `${STRAIGHT} STRAIGHT TAKES IT`;
  return h('div', { class: 'mktag' + (q.own ? ' has' : q.need ? ' no' : '') }, maskPic(foe), h('span', null, h('b', null, MASKS[q.i].name), h('em', null, how)));
}
