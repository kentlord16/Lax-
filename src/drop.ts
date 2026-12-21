// THE DROP: a free crate every few hours, two can stack up. Pure: the store keeps the clock and pays out.

export const DROP_EVERY = 4 * 3600 * 1000;
export const DROP_MAX = 2;
/** Crates you can crack early (with a rewarded ad) each day. */
export const DROP_SKIPS = 3;

export interface DropSave {
  /** When the next crate started charging. */
  t: number;
  /** Crates waiting. */
  n: number;
  /** Early opens used, and the day they count for. */
  sk?: { d: string; n: number };
}

export type DropItem = { k: 'cash'; v: number; big?: boolean } | { k: 'xp'; v: number };

/** Bring the charge up to now: crates that have come in since, capped. */
export function dropTick(d: DropSave | undefined, now: number): DropSave {
  if (!d) return { t: now, n: 1 };
  const out = { ...d };
  if (out.n >= DROP_MAX) {
    out.t = now;
    return out;
  }
  const k = Math.floor((now - out.t) / DROP_EVERY);
  if (k > 0) {
    out.n = Math.min(DROP_MAX, out.n + k);
    out.t = out.n >= DROP_MAX ? now : out.t + k * DROP_EVERY;
  }
  return out;
}

/** Milliseconds until the next crate (0 if the shelf is full). */
export function dropWait(d: DropSave, now: number): number {
  return d.n >= DROP_MAX ? 0 : Math.max(0, d.t + DROP_EVERY - now);
}

/** What's inside: always cash, often pass XP, now and then a jackpot. */
export function rollDrop(r: () => number): DropItem[] {
  const out: DropItem[] = [];
  if (r() < 0.06) out.push({ k: 'cash', v: 400, big: true });
  else out.push({ k: 'cash', v: 50 + Math.round(r() * 14) * 5 });
  if (r() < 0.45) out.push({ k: 'xp', v: 50 + Math.round(r() * 10) * 5 });
  return out;
}

export function clockText(ms: number): string {
  const s = Math.ceil(ms / 1000);
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  return hh ? `${hh}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}` : `${mm}:${String(ss).padStart(2, '0')}`;
}
