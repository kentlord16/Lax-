// SHOOTING AROUND: a goalie, one chance after another and no clock. It's what there is to do while somebody's being found for
// you online (a card in the corner says how that's going, and the game takes over when it's time), or whenever you fancy it.
import { TEAMS, capOf } from '../data/teams';
import { ARENAS } from '../game/arenas';
import { audio } from '../game/audio';
import type { Match } from '../game/match';
import { Rapid, noRapid } from '../rapid';
import type { TeamDef } from '../sim/types';
import { persist, save } from '../store';
import { btn, h, modal, mount, root } from './dom';
import { rapidStage } from './game';

export interface Waiting {
  /** Whose crew you're out there in. */
  crew?: TeamDef;
  /** What the card says, and how long it's been. Read again every half a second. */
  say: () => [string, string];
  /** A friend's room: the code to give them (nothing till there is one), and a way to send it. */
  code?: () => string;
  send?: () => void;
  /** Had enough. */
  stop: () => void;
  stopLabel: string;
  /** A proper game against the computer instead, while it carries on looking. */
  cpu?: () => void;
}

let on: { run: Rapid; m: Match; tick: number } | null = null;
/** Is he out there now? */
export const waiting = () => !!on;

/** That's enough of that. The floor stays where it is behind whatever comes next. True if there was one. */
export function waitOver(): boolean {
  if (!on) return false;
  const { run, m, tick } = on;
  on = null;
  clearInterval(tick);
  const q = (save.rapid ||= noRapid());
  q.free = Math.max(q.free || 0, run.best);
  q.known = [...new Set([...q.known, ...run.known])];
  persist();
  m.setPaused(true);
  return true;
}

export function shootAround(o: Waiting) {
  waitOver();
  const crew = o.crew ?? save.crew;
  const foes = TEAMS.filter((t) => t.id !== crew.id);
  const foe = foes[Math.floor(Math.random() * foes.length)];
  const run = new Rapid(1 + Math.floor(Math.random() * 4294967290), [crew, foe], capOf(crew), matchMedia('(pointer: coarse)').matches, save.rapid?.known, true);
  const stop = () => {
    waitOver();
    o.stop();
  };
  const pause = () => {
    if (!on || root.querySelector('.over')) return;
    m.setPaused(true);
    audio.play('click');
    const back = () => on?.m.setPaused(false);
    const it = o.code?.();
    const p = it ? `Your room’s open: ${it}. The game starts by itself the moment they turn up.` : o.code || o.cpu ? 'Still looking. The game starts by itself the moment somebody turns up.' : 'No clock, and nothing to win. It gets harder the more you put away.';
    modal('SHOOTING AROUND', [h('p', null, p)], [
      [o.stopLabel, stop, 'ghost'],
      ...(o.cpu ? [['PLAY THE COMPUTER', () => (waitOver(), o.cpu!()), ''] as [string, () => void, string]] : []),
      ['CARRY ON', back, 'pri'],
    ]);
  };
  const m = rapidStage({ run, best: save.rapid?.free || 0 }, foe, ARENAS[Math.floor(Math.random() * ARENAS.length)], pause, () => {}, crew);
  const what = h('b');
  const since = h('span');
  const code = o.code ? h('strong') : null;
  const send = o.send ? btn('SEND IT', o.send, 'sm pri') : null;
  const card = h(
    'div',
    { class: 'wtc' + (o.code ? ' room' : '') },
    h('div', { class: 'wtw' }, h('i'), what, since),
    code ? h('div', { class: 'wtk' }, code, send) : null,
    btn(o.stopLabel, stop, 'sm ghost wtx'),
  );
  const tell = () => {
    const [a, b] = o.say();
    what.textContent = a;
    since.textContent = b;
    if (!code) return;
    code.textContent = o.code!() || '····';
    send?.toggleAttribute('disabled', !o.code!());
  };
  tell();
  mount(h('div', { class: 'scr schoolui waitui' + (save.settings.lefty ? ' lefty' : '') }, card));
  on = { run, m, tick: window.setInterval(tell, 500) };
}
