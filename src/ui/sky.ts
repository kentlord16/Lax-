// Tonight's weather, wherever there's a floor on the screen: the forecast on it, and a badge that says so.
import type { Arena } from '../game/arenas';
import { save } from '../store';
import { ROUGH, SKIES, type Sky, TURN_H, draw, outdoors, skyAt, skyName, skyOf, turnsAt, under } from '../weather';
import { h, ico } from './dom';

/** Your first couple of games are played in the dry: there's enough to take in. */
const dry = () => save.stats.games < 2;
const month = () => new Date().getUTCMonth();

/** That floor as it is out there right now. */
export const tonight = (a: Arena): Arena => (dry() || !outdoors(a.id) ? a : under(a, skyAt(a.id, Date.now())));
/** A floor in weather that's settled by a seed: a cup's rounds, an online game (both of you see the same). */
export const seeded = (a: Arena, seed: number, n: number): Arena => (outdoors(a.id) ? under(a, skyOf(a.id, seed, n, month())) : a);
/** The same, off a number from 0 to 1 (who's next in a run comes with one). */
export const drawn = (a: Arena, u: number, foul = false): Arena => ((dry() && !foul) || !outdoors(a.id) ? a : under(a, draw(a.id, u, month(), foul)));

/** How long till it turns. */
export function turnsIn(): string {
  const m = Math.max(1, Math.ceil((turnsAt(Date.now()) - Date.now()) / 60e3));
  return m >= 60 ? `${Math.floor(m / 60)}H ${String(m % 60).padStart(2, '0')}M` : `${m} MIN`;
}
export const TURN_MS = TURN_H * 3600e3;

const pct = (s: Sky) => `+${Math.round(SKIES[s].pay * 100)}%`;
/** What it's doing on this floor, if it's doing anything: a picture, a word, and what a win's worth in it. */
export function skyBadge(a: Arena, o: { pay?: boolean; cls?: string } = {}) {
  if (!a.wx || a.wx === 'clear') return null;
  return h('span', { class: 'skyb ' + (o.cls || ''), style: `--k:${SKIES[a.wx].color}`, title: SKIES[a.wx].d }, ico(a.wx), h('b', null, skyName(a)), o.pay === false ? null : h('em', null, pct(a.wx)));
}
/** The roughest of these right now, if any of them's worth the trip. */
export function roughest(open: Arena[]): Arena | null {
  const l = open.map(tonight).filter((a) => a.wx && SKIES[a.wx].pay > 0);
  return l.length ? l.reduce((a, b) => (SKIES[b.wx!].pay > SKIES[a.wx!].pay ? b : a)) : null;
}
/** First win in some kind of weather: it's theirs to call up now. */
export const skyPanel = (k?: Sky) =>
  k
    ? h(
        'div',
        { class: 'panel skygot', style: `--k:${SKIES[k].color}` },
        ico(k),
        h('div', null, h('b', null, `${SKIES[k].name}: YOURS TO CALL`), h('span', null, save.skies!.length < ROUGH.length ? `Pick it any time in Play Now. ${ROUGH.length - save.skies!.length} to go for the sticker.` : 'Pick it any time in Play Now. That is all of them.')),
      )
    : null;
/** The same in words, for a line of small print. */
export const skyLine = (a: Arena) => (a.wx && a.wx !== 'clear' ? `${skyName(a)} · WINS PAY ${pct(a.wx)}` : '');
