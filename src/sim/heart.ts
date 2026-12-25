// Behind, and not having it. A side two or more down plays for its life: its GRIT fills faster, whoever they are. A CPU crew up
// against a person also digs in when it's losing and eases off when it's well ahead, so that a game stays a game to the end.
// All of it is worked out from nothing but the score, so there's no state to keep (or to send to anybody).
import type { S } from './types';

/** How much of a hole side `t` is in: 0 till they're two down, 1 from five down. */
export function heart(s: S, t: number): number {
  if (!s.cfg.heart || s.so || s.cfg.rapid || s.cfg.drill) return 0;
  const by = s.score[1 - t] - s.score[t];
  return by < 2 ? 0 : Math.min(1, (by - 1) / 4);
}

/** What that does to how they play: up to 1 better, down to -1 worse. Two people playing each other sort it out themselves. */
export function lift(s: S, t: number): number {
  const h = s.cfg.human;
  if (!s.cfg.heart || h[0] === h[1]) return 0;
  return h[t] ? heart(s, t) * 0.6 : heart(s, t) - heart(s, 1 - t) * 0.8;
}

/** How good side `t`'s own heads are right now: 0 Rookie to 3 Legend, anywhere in between. */
export function lvlOf(s: S, t: number): number {
  const l = s.cfg.lvl[t];
  if (s.cfg.human[t]) return l;
  const k = lift(s, t);
  return k ? Math.max(0, Math.min(3, l + k * 1.2)) : l;
}
