// Looks you earn on the Street Pass: the colour your shots burn and what your crew's stick heads look like.
// Cosmetic only, and only on your own side (the other end sees their own).

export interface Trail {
  id: string;
  name: string;
  /** Glow and core colour of a shot's comet tail, as 'r,g,b'. */
  glow: string;
  core: string;
  /** Hue spins along the tail. */
  spin?: boolean;
}

export const TRAILS: Trail[] = [
  { id: 'std', name: 'STREET', glow: '255,214,90', core: '255,255,255' },
  { id: 'ember', name: 'EMBER', glow: '255,84,24', core: '255,226,140' },
  { id: 'frost', name: 'FROST', glow: '80,196,255', core: '235,250,255' },
  { id: 'venom', name: 'VENOM', glow: '84,255,104', core: '226,255,214' },
  { id: 'smoke', name: 'SMOKE', glow: '30,30,36', core: '205,205,210' },
  { id: 'royal', name: 'ROYAL', glow: '168,84,255', core: '246,226,255' },
  { id: 'gold', name: '24 KARAT', glow: '255,196,36', core: '255,248,196' },
  { id: 'prism', name: 'PRISM', glow: '255,255,255', core: '255,255,255', spin: true },
];

export interface Head {
  id: string;
  name: string;
  /** Plastic and mesh. Empty plastic = the crew's second colour. */
  hc: string;
  mesh: string;
}

export const HEADS: Head[] = [
  { id: 'std', name: 'CREW COLOURS', hc: '', mesh: '' },
  { id: 'onyx', name: 'ONYX', hc: '#1c1d21', mesh: '#e0442a' },
  { id: 'ice', name: 'ICE', hc: '#f4f6f8', mesh: '#56d4ff' },
  { id: 'neon', name: 'NEON', hc: '#a4ff3a', mesh: '#1c1d21' },
  { id: 'blood', name: 'BLOOD', hc: '#c3161c', mesh: '#f1f1ea' },
  { id: 'camo', name: 'CAMO', hc: '#5b6b3a', mesh: '#d8c9a0' },
  { id: 'gold', name: 'GOLD', hc: '#f2c230', mesh: '#1c1d21' },
];

export const trailById = (id?: string) => TRAILS.find((t) => t.id === id) || TRAILS[0];
export const headById = (id?: string) => HEADS.find((t) => t.id === id) || HEADS[0];
