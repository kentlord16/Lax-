// THE WAY IN. Somebody new gets a run, a quick game, his crew and his friends. The rest opens up one at a time, a game apart,
// so there's always something about to happen and never eight things shouting at once. Pure: what's open, and what's next.

export type OpenId = 'circuit' | 'rapid' | 'six' | 'pass' | 'barrage' | 'league' | 'ring' | 'clutch' | 'party' | 'cup';
export interface Open {
  id: OpenId;
  /** Games finished before it opens. */
  need: number;
  name: string;
  d: string;
  /** Its colour. */
  c: string;
}
export const OPENS: Open[] = [
  { id: 'circuit', need: 1, name: 'THE CIRCUIT', d: 'Ten crews, ten blocks. Beat them on their own floor, take the block, and take one of their men with you.', c: '#4a9bff' },
  { id: 'rapid', need: 2, name: 'RAPID FIRE', d: 'Sixty seconds, one chance after another. Goals on the trot are worth up to five times as much.', c: '#ff5a3a' },
  { id: 'six', need: 3, name: 'SIX DOWN', d: 'A new keeper every day, and six shots to lay out for him. He’s got habits. Find them, and knock all six bottles off his net.', c: '#35e0ff' },
  { id: 'pass', need: 4, name: 'STREET PASS', d: 'Everything you play moves you up it. Thirty prizes a month, and you can’t buy a single one of them.', c: '#ffd34a' },
  { id: 'barrage', need: 5, name: 'BARRAGE', d: 'You’re in net, and all of them are shooting. Three bottles on top of the cage, one thumb, and it only gets later.', c: '#9be82b' },
  { id: 'league', need: 6, name: 'THE LEAGUE', d: 'Eight crews, seven rounds, then the top four play off for the belt. A new season every week.', c: '#3fe492' },
  { id: 'ring', need: 7, name: 'THE RINGER', d: 'Crews come up a man short and call you. One night in their colours, just you, and a grade to earn.', c: '#38d6ff' },
  { id: 'clutch', need: 8, name: 'CLUTCH MOMENTS', d: 'Down one, forty seconds left, your ball. Short, sharp, and three stars to be had in each of them.', c: '#ff4fb0' },
  { id: 'party', need: 9, name: 'BLOCK PARTY', d: 'Two daft rules, different ones every night. Beach balls. Bumper cars. Enormous heads.', c: '#c65bff' },
  { id: 'cup', need: 10, name: 'THE CUP', d: 'Eight crews, three rounds, one trophy. Level at the horn? Five shots each, then sudden death.', c: '#ffc93a' },
];

/** What's open: 0 and nobody's been in yet, 1 once they have. `g` is how many games they'd played when the last one opened. */
export interface Modes {
  g: number;
  on: Partial<Record<OpenId, 0 | 1>>;
}
export const LOOK_PAY = 50;
/** (No record of any of this is somebody from before there was: he has the lot.) */
export const isOpen = (m: Modes | undefined, id: OpenId) => !m || m.on[id] !== undefined;
export const unseen = (m: Modes | undefined, id: OpenId) => !!m && m.on[id] === 0;
/** Something opens now: one at a time, and never two without a game between them. */
export const dueOpen = (m: Modes | undefined, games: number) => (m && games > m.g ? OPENS.find((o) => m.on[o.id] === undefined && games >= o.need) : undefined);
/** The next one along, and how many more games it'll take. */
export function nextOpen(m: Modes | undefined, games: number): { o: Open; left: number } | null {
  const o = m && OPENS.find((q) => m.on[q.id] === undefined);
  return o ? { o, left: Math.max(1, o.need - games, m.g + 1 - games) } : null;
}
export function openUp(m: Modes, id: OpenId, games: number) {
  if (m.on[id] === undefined) m.on[id] = 0;
  m.g = games;
}
