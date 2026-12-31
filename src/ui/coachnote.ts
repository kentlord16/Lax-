// THE COACH: a scrap of chalkboard after a game with one thing on it to work on. Tap it and you're shown how, and then
// it's your go.
import { type Note, noteFor } from '../coach';
import type { MatchResult } from '../game/match';
import { audio } from '../game/audio';
import { MOVES } from '../moves';
import { persist, save } from '../store';
import { h, sting } from './dom';
import { drawChalk, playbook } from './playbook';

/** What there is to say about this one, if anything. Every game while you're new or losing; now and then after that. */
export function noteOn(r: MatchResult, secs: number, so = false): Note | null {
  if (r.forfeit || r.quit || !r.did) return null;
  const won = r.winner === 0;
  if (won && save.stats.games > 12 && save.stats.games % 3) return null;
  const n = noteFor({ won, score: r.score, ts: r.ts, did: r.did, secs, so }, save.moves, save.note);
  if (n) {
    save.note = n.move;
    persist();
  }
  return n;
}

export function coachPanel(n: Note | null, back: () => void): HTMLElement | null {
  if (!n) return null;
  const i = MOVES.findIndex((m) => m.id === n.move);
  const pic = h('canvas', { class: 'chalk' });
  requestAnimationFrame(() => pic.isConnected && drawChalk(pic, i));
  return h(
    'button',
    {
      class: 'panel coachn',
      onclick: () => {
        audio.play('confirm');
        sting(() => playbook(n.move, () => sting(back)));
      },
    },
    pic,
    h('div', null, h('small', null, n.head), h('span', null, n.say), h('b', null, `${MOVES[i].title} ▶`)),
  );
}
