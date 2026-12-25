// Their captain, saying it to your face: on the card before a game, under the score after one, and wherever a crew's waiting for you.
import { shortName, teamById } from '../data/teams';
import { lum, portrait } from '../game/render';
import type { TeamDef } from '../sim/types';
import { save } from '../store';
import { hello, mouthOf, parting, talks } from '../talk';
import { h } from './dom';

/** The word on the way in: '' if they've nobody who talks. */
export const helloFrom = (t: TeamDef, us: TeamDef = save.crew) => (talks(t.id) ? hello(t.id, save.rivals[t.id], us.roster.some((p) => p.name === t.roster[mouthOf(t)].name)) : '');
export const partingFrom = (t: TeamDef, margin: number) => (talks(t.id) ? parting(t.id, margin, save.rivals[t.id]) : '');

/** Just the bubble, to hang off a picture of him that's there already. */
export const bubble = (text: string, cls = '') => (text ? h('div', { class: 'bub ' + cls }, h('span', null, text)) : null);

/** The mug of whoever does their talking. */
export function faceOf(t: TeamDef, cls: string, face = 0.5) {
  const pic = h('canvas', { class: cls, style: `--c1:${t.c1}` });
  requestAnimationFrame(() => pic.isConnected && portrait(pic, teamById(t.id) || t, mouthOf(t), false, false, face, 'mug'));
  return pic;
}

/** Their colour, if it'd show on white: the other one if not. */
const ink = (t: TeamDef) => [t.c1, t.c2].find((c) => lum(c) < 0.55) || '#333';

/** His face and what he's got to say. */
export function saysCard(t: TeamDef, text: string, cls = '') {
  if (!text) return null;
  return h('div', { class: 'saysc ' + cls, style: `--c1:${t.c1};--c2:${t.c2};--ink:${ink(t)}` }, faceOf(t, 'saypic'), h('div', { class: 'bub' }, h('b', null, shortName(t.roster[mouthOf(t)].name).toUpperCase()), h('span', null, text)));
}
