// Everything your crew can wear: jerseys, lids, what your goalie looks out of, stick heads, the ball, the colour your shots
// burn and what goes off when you score. Cosmetic only, and only on your own side (the other end sees their own). Earned
// from gear bags, the Street Pass (every month has three things no other month does: season.ts), BLOCK PARTY, BARRAGE and
// off other people's goalies; nothing here is ever for sale.
import { CUT_NAMES } from '../game/crew3';
import { type Bit, MONTHS } from '../season';
import { EYEWEAR, PAINTS, TOP, TOPS } from './looks';
import { BAGGED, MASKS, STAKE, THEIRS, WALL } from './masks';
import { TEAMS } from './teams';

export interface Trail {
  id: string;
  name: string;
  /** Glow and core colour of a shot's comet tail, as 'r,g,b'. */
  glow: string;
  core: string;
  /** Hue spins along the tail (all the way round, or just between these two turns of the wheel). */
  spin?: boolean;
  arc?: [number, number];
  /** What the glow has turned into by the far end. */
  to?: string;
  /** What comes off it on the way, and in which colours. */
  bit?: Bit;
  bits?: string[];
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
  { id: 'gum', name: 'BUBBLEGUM', glow: '255,96,190', core: '255,226,244' },
  { id: 'mint', name: 'MINT', glow: '70,255,190', core: '232,255,246' },
  { id: 'sunset', name: 'SUNSET', glow: '255,176,60', core: '255,240,200', to: '214,40,190' },
  { id: 'deep', name: 'DEEP SEA', glow: '60,255,226', core: '226,255,255', to: '30,50,255' },
  { id: 'aurora', name: 'AURORA', glow: '90,255,180', core: '236,255,250', spin: true, arc: [0.36, 0.8] },
  { id: 'neon', name: 'NEON SIGN', glow: '255,56,190', core: '255,236,252', to: '36,226,255' },
  { id: 'dawn', name: 'FIRST LIGHT', glow: '255,214,96', core: '255,252,226', to: '255,74,132' },
  // one for each month, January first
  { id: 'blizzard', name: 'BLIZZARD', glow: '176,230,255', core: '255,255,255', to: '70,130,255', bit: 'flake', bits: ['#ffffff', '#cfefff', '#9fdcff'] },
  { id: 'lovesick', name: 'LOVESICK', glow: '255,72,134', core: '255,232,240', to: '176,12,70', bit: 'heart', bits: ['#ff3f7f', '#ff86b0', '#ffd3e2', '#e0134f'] },
  { id: 'lucky', name: 'LUCKY STREAK', glow: '72,232,110', core: '246,255,226', to: '255,204,40', bit: 'clover', bits: ['#2fd05a', '#7dea7a', '#ffd23f', '#1a9a48'] },
  { id: 'bubbles', name: 'BUBBLES', glow: '130,226,255', core: '255,255,255', to: '226,130,255', bit: 'bubble', bits: ['#ffffff'] },
  { id: 'petals', name: 'PETALS', glow: '255,150,204', core: '255,244,250', to: '130,232,140', bit: 'petal', bits: ['#ffb3d6', '#ff8ac0', '#ffe3ef', '#fff6d8'] },
  { id: 'splash', name: 'SPLASH', glow: '48,190,255', core: '232,252,255', to: '20,70,255', bit: 'drop', bits: ['#8fe2ff', '#4cc6ff', '#d8f6ff'] },
  { id: 'sparkler', name: 'SPARKLER', glow: '255,222,150', core: '255,255,246', to: '255,70,30', bit: 'ember', bits: ['#ffe9b0', '#ffc24a', '#ff8a3a', '#ffffff'] },
  { id: 'freeze', name: 'BRAIN FREEZE', glow: '122,255,222', core: '250,255,255', to: '255,96,190', bit: 'sprinkle', bits: ['#ff5fa8', '#ffe14a', '#58d8ff', '#9be82b', '#ffffff'] },
  { id: 'planes', name: 'PAPER PLANES', glow: '255,226,120', core: '255,255,255', to: '70,140,240', bit: 'plane', bits: ['#ffffff', '#fff3c4', '#cfe4ff'] },
  { id: 'bats', name: 'BATS OUT', glow: '176,84,255', core: '255,226,255', to: '255,104,16', bit: 'bat', bits: ['#241430', '#3a1c52', '#171019'] },
  { id: 'leaves', name: 'LEAF BLOWER', glow: '255,170,60', core: '255,248,222', to: '204,48,14', bit: 'leaf', bits: ['#e0641e', '#ffb02a', '#b8331a', '#d8922a', '#7c3a18'] },
  { id: 'fairy', name: 'FAIRY LIGHTS', glow: '255,206,110', core: '255,252,236', to: '40,170,80', bit: 'bulb', bits: ['#ff3a44', '#2fe06a', '#3f9bff', '#ffd23f', '#ff5fd0'] },
];

export interface Head {
  id: string;
  name: string;
  /** Plastic and mesh. Empty plastic = the crew's second colour. */
  hc: string;
  mesh: string;
  /** Lit from inside. */
  glow?: boolean;
}

export const HEADS: Head[] = [
  { id: 'std', name: 'CREW COLORS', hc: '', mesh: '' },
  { id: 'onyx', name: 'ONYX', hc: '#1c1d21', mesh: '#e0442a' },
  { id: 'ice', name: 'ICE', hc: '#f4f6f8', mesh: '#56d4ff' },
  { id: 'neon', name: 'NEON', hc: '#a4ff3a', mesh: '#1c1d21' },
  { id: 'blood', name: 'BLOOD', hc: '#c3161c', mesh: '#f1f1ea' },
  { id: 'camo', name: 'CAMO', hc: '#5b6b3a', mesh: '#d8c9a0' },
  { id: 'gold', name: 'GOLD', hc: '#f2c230', mesh: '#1c1d21' },
  { id: 'cherry', name: 'CHERRY', hc: '#ff2b4a', mesh: '#ffffff' },
  { id: 'grape', name: 'GRAPE', hc: '#6d35ff', mesh: '#ffd23e' },
  { id: 'hilite', name: 'HIGHLIGHTER', hc: '#f3ff3a', mesh: '#ff3fd0' },
  { id: 'steel', name: 'BRUSHED STEEL', hc: '#aab4c0', mesh: '#25282e' },
  { id: 'glow', name: 'GLOW STICK', hc: '#3dff8e', mesh: '#d8ffe6', glow: true },
];

/** The ball, whenever you're the one playing. `b` is the second colour, `more` any after that, and `pat` how they go together. */
export interface Ball {
  id: string;
  name: string;
  a: string;
  b?: string;
  more?: string[];
  pat?: 'band' | 'rib' | 'check' | 'swirl' | 'spots' | 'disco' | 'moon' | 'hearts' | 'clovers' | 'eyes' | 'daisy' | 'beach' | 'bomb' | 'sprinkle' | 'globe' | 'jack' | 'patch' | 'bauble';
  /** Lit from inside: the second colour is, or whichever one this says. */
  glow?: boolean | number;
}

/** The plain one, for where a white one can't be seen. */
export const SNOW_BALL = '#ff5f1a';

export const BALLS: Ball[] = [
  { id: 'std', name: 'WHITE', a: '#f7f7f2' },
  { id: 'cone', name: 'TRAFFIC CONE', a: '#ff6a12', b: '#ffffff', pat: 'band' },
  { id: 'hivis', name: 'HI-VIS', a: '#c4ff1e' },
  { id: 'gum', name: 'GUMBALL', a: '#ff5fb8' },
  { id: 'pool', name: 'SOLID TWO', a: '#1e5bff', b: '#ffffff', pat: 'band' },
  { id: 'melon', name: 'MELON', a: '#1d7a34', b: '#96e86a', pat: 'rib' },
  { id: 'check', name: 'CHECKMATE', a: '#f3f1ea', b: '#141417', pat: 'check' },
  { id: 'tiger', name: 'TIGER', a: '#ff8a14', b: '#17120e', pat: 'swirl' },
  { id: 'lava', name: 'MOLTEN', a: '#240a04', b: '#ff5a10', pat: 'spots', glow: true },
  { id: 'star', name: 'STARDUST', a: '#22145c', b: '#a8f0ff', pat: 'spots', glow: true },
  { id: 'disco', name: 'MIRROR BALL', a: '#dfe6f2', b: '#8fb4ff', pat: 'disco', glow: true },
  { id: 'moon', name: 'FULL MOON', a: '#fff3cf', b: '#c9b98c', pat: 'moon', glow: true },
  // one for each month, January first
  { id: 'snowball', name: 'SNOWBALL', a: '#f4faff', b: '#b4d8f2', pat: 'spots' },
  { id: 'hearts', name: 'HEARTBREAKER', a: '#d81a58', b: '#ffd9e6', pat: 'hearts' },
  { id: 'fourleaf', name: 'FOUR LEAF', a: '#0b5a2a', b: '#5cf07e', more: ['#ffd23f'], pat: 'clovers' },
  { id: 'googly', name: 'GOOGLY EYES', a: '#ffc914', b: '#ffffff', more: ['#141417'], pat: 'eyes' },
  { id: 'daisy', name: 'DAISY CHAIN', a: '#3fa552', b: '#ffffff', more: ['#ffc81e'], pat: 'daisy' },
  { id: 'beach', name: 'BEACH BALL', a: '#ffffff', b: '#ff4632', more: ['#1f8fff', '#ffcf1e'], pat: 'beach' },
  { id: 'cherrybomb', name: 'CHERRY BOMB', a: '#c8102a', b: '#17120e', more: ['#ffc24a'], pat: 'bomb', glow: 2 },
  { id: 'sprinkles', name: 'ONE SCOOP', a: '#ffa9cb', b: '#ffffff', more: ['#35c8ff', '#ffe14a', '#7a3cff', '#5a2c16'], pat: 'sprinkle' },
  { id: 'globe', name: 'THE GLOBE', a: '#1f74d8', b: '#4dbb55', more: ['#f6faff', '#d8b860'], pat: 'globe' },
  { id: 'jack', name: 'JACK', a: '#ff7a1a', b: '#ffc63a', more: ['#c84e08'], pat: 'jack', glow: true },
  { id: 'leafpile', name: 'LEAF PILE', a: '#d8641c', b: '#ffb52e', more: ['#a82c14', '#7a4a18', '#e8902a'], pat: 'patch' },
  { id: 'bauble', name: 'THE BAUBLE', a: '#c8101e', b: '#ffd25a', more: ['#ffffff'], pat: 'bauble' },
];

/** What goes off when your crew scores. */
export interface Blast {
  id: string;
  name: string;
  d: string;
}

export const BLASTS: Blast[] = [
  { id: 'std', name: 'CONFETTI', d: 'Paper everywhere, in your colors.' },
  { id: 'paint', name: 'PAINT BOMB', d: 'Buckets of your colors, all over the floor.' },
  { id: 'cash', name: 'MAKE IT RAIN', d: 'It comes down in twenties.' },
  { id: 'bolt', name: 'LIGHTNING', d: 'Out of the sky and straight through their net.' },
  { id: 'blaze', name: 'INFERNO', d: 'Fire up through the floor all around it.' },
  { id: 'works', name: 'FIREWORKS', d: 'The full display, right over the end glass.' },
  { id: 'nova', name: 'SUPERNOVA', d: 'It all gets sucked in. Then it gets let go.' },
  { id: 'stars', name: 'SHOOTING STARS', d: 'Make a wish. Then make eleven more.' },
];

/** Helmet paint jobs, by their number in game/crew3.ts. */
export const LID_NAMES = ['CENTER STRIPE', 'TWIN STRIPES', 'CLEAN', 'TWO-FACE', 'THE CREST', 'FLAMES', 'CHECKER', 'BOLTS'];

export const trailById = (id?: string) => TRAILS.find((t) => t.id === id) || TRAILS[0];
export const headById = (id?: string) => HEADS.find((t) => t.id === id) || HEADS[0];
export const ballById = (id?: string) => BALLS.find((t) => t.id === id) || BALLS[0];
export const blastById = (id?: string) => BLASTS.find((t) => t.id === id) || BLASTS[0];

// ---------------------------------------------------------------- the locker

export type GearKind = 'cut' | 'top' | 'face' | 'lid' | 'mask' | 'head' | 'ball' | 'trail' | 'blast';
/** 0 everybody's, 1 pro, 2 elite, 3 legend. */
export type Rar = 0 | 1 | 2 | 3;
export interface Gear {
  k: GearKind;
  /** Jerseys, lids, masks and hats go by number ('3'), what's on his face by e1 (shades) or p2 (paint), the rest by name. */
  id: string;
  name: string;
  r: Rar;
  /** Where it comes from. (`late`: left by the hours of WINNER STAYS, HOURS in run.ts says which by which. `wall`: comes with
   *  a medal in BARRAGE. `off`: knocked off the goalie who wears it, MASK OFF. `month`: on the Street Pass for one month of
   *  the year, season.ts says which.) */
  from: 'free' | 'bag' | 'pass' | 'party' | 'king' | 'ring' | 'late' | 'wall' | 'off' | 'month';
}

export const KIND_NAME: Record<GearKind, string> = { cut: 'JERSEY', top: 'HEADWEAR', face: 'FACE', lid: 'HELMET PAINT', mask: 'GOALIE MASK', head: 'STICK', ball: 'BALL', trail: 'SHOT TRAIL', blast: 'GOAL BLAST' };
export const KINDS: GearKind[] = ['cut', 'top', 'face', 'lid', 'mask', 'head', 'ball', 'trail', 'blast'];

const g = (k: GearKind, from: Gear['from'], r: Rar, ids: string[], name: (id: string) => string): Gear[] => ids.map((id) => ({ k, id, name: name(id), r, from }));
const cn = (id: string) => CUT_NAMES[+id];
const ln = (id: string) => LID_NAMES[+id];
const mn = (id: string) => MASKS[+id].name;
/** The crews' own, by how hard they are to get. */
const theirs = (k: number) => TEAMS.filter((t) => (STAKE[t.id] ?? 0) === k).map((t) => String(THEIRS[t.id]));
const tn = (id: string) => trailById(id).name;
const hn = (id: string) => headById(id).name;
const bn = (id: string) => ballById(id).name;
const xn = (id: string) => blastById(id).name;
const on = (id: string) => TOPS[+id].name;
const fn = (id: string) => (id === 'e0' ? 'NOTHING' : id[0] === 'e' ? EYEWEAR[+id[1]].name : PAINTS[+id[1]]);

export const GEAR: Gear[] = [
  ...g('cut', 'free', 0, ['0'], cn),
  ...g('cut', 'bag', 1, ['1', '2', '4', '5'], cn),
  ...g('cut', 'bag', 2, ['3', '6', '7'], cn),
  ...g('cut', 'party', 2, ['10', '8', '11', '9'], cn),
  // on your own man in here; anybody in MY CREW can wear whatever you've got
  ...g('top', 'free', 0, [TOP.LID, TOP.BARE, TOP.CAP, TOP.BAND].map(String), on),
  ...g('top', 'bag', 1, [TOP.BEANIE, TOP.RAG].map(String), on),
  ...g('top', 'bag', 2, [String(TOP.BUCKET)], on),
  ...g('top', 'king', 3, [String(TOP.CROWN)], on),
  // one from each crew you've stood in for enough (THE RINGER), in the order of the crews
  ...g('top', 'ring', 2, TEAMS.slice(0, 7).map((_, i) => String(TOP.RING + i)), on),
  ...g('top', 'ring', 3, TEAMS.slice(7).map((_, i) => String(TOP.RING + 7 + i)), on),
  ...g('top', 'late', 2, [TOP.NIGHTCAP, TOP.SOUWESTER, TOP.SLEEPMASK].map(String), on),
  ...g('top', 'late', 3, [String(TOP.ROOSTER)], on),
  ...g('top', 'month', 3, MONTHS.map((m) => m.hat), on),
  ...g('face', 'free', 0, ['e0', 'p1'], fn),
  ...g('face', 'bag', 1, ['e1', 'p2', 'p6'], fn),
  ...g('face', 'bag', 2, ['e2', 'p3', 'p5'], fn),
  ...g('face', 'bag', 3, ['p4'], fn),
  ...g('lid', 'free', 0, ['0'], ln),
  ...g('lid', 'bag', 1, ['1', '2', '3'], ln),
  ...g('lid', 'bag', 2, ['4', '6'], ln),
  ...g('lid', 'bag', 3, ['5', '7'], ln),
  ...g('mask', 'free', 0, ['0'], mn),
  ...g('mask', 'off', 1, theirs(0), mn),
  ...g('mask', 'off', 2, theirs(1), mn),
  ...g('mask', 'off', 3, theirs(2), mn),
  ...g('mask', 'wall', 1, [String(WALL[0])], mn),
  ...g('mask', 'wall', 2, [String(WALL[1])], mn),
  ...g('mask', 'wall', 3, WALL.slice(2).map(String), mn),
  ...g('mask', 'bag', 1, BAGGED[1].map(String), mn),
  ...g('mask', 'bag', 2, BAGGED[2].map(String), mn),
  ...g('mask', 'bag', 3, BAGGED[3].map(String), mn),
  ...g('head', 'free', 0, ['std'], hn),
  ...g('head', 'pass', 1, ['onyx', 'ice', 'neon', 'blood', 'camo'], hn),
  ...g('head', 'pass', 3, ['gold'], hn),
  ...g('head', 'bag', 1, ['cherry', 'grape'], hn),
  ...g('head', 'bag', 2, ['hilite', 'steel'], hn),
  ...g('head', 'late', 2, ['glow'], hn),
  ...g('ball', 'free', 0, ['std'], bn),
  ...g('ball', 'bag', 1, ['cone', 'hivis', 'gum', 'pool'], bn),
  ...g('ball', 'bag', 2, ['melon', 'check', 'tiger'], bn),
  ...g('ball', 'bag', 3, ['lava', 'star', 'disco'], bn),
  ...g('ball', 'late', 2, ['moon'], bn),
  ...g('ball', 'month', 2, MONTHS.map((m) => m.ball), bn),
  ...g('trail', 'free', 0, ['std'], tn),
  ...g('trail', 'pass', 1, ['ember', 'frost', 'venom', 'smoke'], tn),
  ...g('trail', 'pass', 2, ['royal', 'gold'], tn),
  ...g('trail', 'pass', 3, ['prism'], tn),
  ...g('trail', 'bag', 1, ['gum', 'mint'], tn),
  ...g('trail', 'bag', 2, ['sunset', 'deep'], tn),
  ...g('trail', 'bag', 3, ['aurora'], tn),
  ...g('trail', 'late', 2, ['neon'], tn),
  ...g('trail', 'late', 3, ['dawn'], tn),
  ...g('trail', 'month', 2, MONTHS.map((m) => m.trail), tn),
  ...g('blast', 'free', 0, ['std'], xn),
  ...g('blast', 'bag', 1, ['paint'], xn),
  ...g('blast', 'bag', 2, ['cash', 'bolt', 'blaze'], xn),
  ...g('blast', 'bag', 3, ['works', 'nova'], xn),
  ...g('blast', 'late', 3, ['stars'], xn),
];
/** What a crew hands you once you're one of theirs. */
export const ringTop = (crew: string) => TOP.RING + TEAMS.findIndex((t) => t.id === crew);
export const gearOf = (k: GearKind, id: string) => GEAR.find((x) => x.k === k && x.id === id);
