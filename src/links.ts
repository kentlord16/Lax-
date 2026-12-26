// Links that open the game on something. On the web it's all in the address (?go=party, ?ch=...); the app answers to its own kind
// as well (concretelax://party), which is what the stores' event pages and the phone's own reminders use. Pure: only reads them.
// (store.ts keeps hold of what was in one, ui/menus.ts takes you there.)
import { OPENS, type OpenId } from './opens';

export const SCHEME = 'concretelax';
/** Anywhere a link can take you: whatever opens.ts has, and what's always there. */
export type Place = OpenId | 'stays' | 'online' | 'crew' | 'quick' | 'round' | 'today' | 'duel';
const PLACES: string[] = [...OPENS.map((o) => o.id), 'stays', 'online', 'crew', 'quick', 'round', 'today', 'duel'];
export const placeOf = (s: string | null | undefined): Place | '' => (s && PLACES.includes(s.toLowerCase()) ? (s.toLowerCase() as Place) : '');

/** Either kind of link, as what's after its question mark. */
export function linkParts(url: string): URLSearchParams {
  const m = /^([a-z][a-z0-9+.-]*):\/\/([^/?#]*)[^?#]*(?:\?([^#]*))?/i.exec(url);
  const q = new URLSearchParams(m?.[3] || '');
  if (m && m[1].toLowerCase() === SCHEME && placeOf(m[2])) q.set('go', m[2]);
  return q;
}
