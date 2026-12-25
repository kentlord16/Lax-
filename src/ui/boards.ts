// The phone's own scoreboards, kept up to date (../boards says what goes on them, ../shell hands it over), and the button that
// brings them up. None of it's there in a browser.
import { BOARDS, type BoardId, standing, unsent } from '../boards';
import { dayKey } from '../league';
import { hasBoards, openBoards, sendScore, sendStickers, signIn } from '../shell';
import { save } from '../store';
import { btn } from './dom';

const sent = new Map<string, number>();
let on = false;

/** As the game opens. */
export function startBoards() {
  if (!hasBoards()) return;
  void signIn((ok) => {
    // (somebody else's phone now, or the same one back again: send the lot)
    if (ok !== on) sent.clear();
    on = ok;
    postBoards();
  });
}

/** Anything new goes up. Fine to call as often as you like. */
export function postBoards() {
  if (!on) return;
  const u = unsent(standing(save, dayKey()), sent);
  for (const p of u.scores) {
    const was = sent.get(p.key);
    sent.set(p.key, p.v);
    // (no signal: it goes with the next lot)
    void sendScore(p.id, p.v).then((ok) => !ok && (was === undefined ? sent.delete(p.key) : sent.set(p.key, was)));
  }
  if (!u.stickers.length) return;
  for (const id of u.stickers) sent.set(id, 1);
  void sendStickers(u.stickers).then((ok) => !ok && u.stickers.forEach((id) => sent.delete(id)));
}

/** FRIENDS: how everybody he knows is getting on. Null when there's nothing to open. */
export const boardsBtn = (what: BoardId | 'stickers') =>
  on ? btn('FRIENDS', () => (postBoards(), what === 'stickers' ? openBoards('stickers') : openBoards('scores', BOARDS[what].id)), 'small pals') : null;
