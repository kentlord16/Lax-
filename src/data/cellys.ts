// Goal celebrations your scorer can pull out. Bought with cash in the crew screen; purely for show.

export interface Celly {
  id: string;
  name: string;
  cost: number;
  d: string;
}

export const CELLYS: Celly[] = [
  { id: 'mix', name: 'MIX IT UP', cost: 0, d: 'A different one every goal' },
  { id: 'heli', name: 'HELICOPTER', cost: 150, d: 'Stick spun flat over the head' },
  { id: 'spin', name: 'SPIN CYCLE', cost: 200, d: 'Two full turns, stick to the roof' },
  { id: 'slide', name: 'KNEE SLIDE', cost: 250, d: 'Down on the knees, leaning back' },
  { id: 'shush', name: 'SHUSH', cost: 300, d: 'Quiet the whole building' },
  { id: 'bow', name: 'ARCHER', cost: 350, d: 'Draw it back and let one fly' },
  { id: 'axe', name: 'AXE SOLO', cost: 450, d: 'Shred the stick like a guitar' },
];

export const cellyById = (id: string | undefined) => CELLYS.find((c) => c.id === id) ?? CELLYS[0];
