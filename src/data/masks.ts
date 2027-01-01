// What goalies wear on their heads: a paint job (game/maskart.ts draws it) and, on most of them, something stuck to the
// top (tools/blender/masks.py builds it). The first is just the crew's own helmet paint.
export interface Mask {
  id: string;
  name: string;
  /** What's said about it on the rail. */
  d: string;
  /** Shell, second and third paint, a fourth for teeth and whites ('c1' and 'c2' are his crew's own). */
  shell: string;
  a: string;
  b: string;
  c: string;
  cage: string;
  /** Anything on it that's lit. */
  lamp?: string;
  /** The mesh that goes on top. */
  on?: string;
  /** No shine on it: fur, wood, a bed sheet. */
  matte?: boolean;
  /** Painted like another one, in these colours. */
  like?: number;
}

export const MASKS: Mask[] = [
  { id: 'std', name: 'CREW PAINT', d: 'The same as everybody else’s lid.', shell: 'c1', a: 'c2', b: 'c2', c: '#ffffff', cage: '#c4c9d1' },
  { id: 'wall', name: 'THE WALL', d: 'You’ve heard of shooting at a brick wall.', shell: '#a79f92', a: '#9a4a36', b: '#5d2b21', c: '#efe9dc', cage: '#2a2c31', matte: true },
  { id: 'tiger', name: 'BIG CAT', d: 'It was behind you the whole time.', shell: '#f58316', a: '#17110d', b: '#fbf3e4', c: '#e98c86', cage: '#17181c', on: 'mk_tiger' },
  { id: 'shark', name: 'THE SHARK', d: 'If you can see the fin it’s already too late.', shell: '#466582', a: '#e6edf0', b: '#a51d2b', c: '#ffffff', cage: '#f1f3f5', on: 'mk_fin' },
  { id: 'skull', name: 'BONEHEAD', d: 'There’s nothing in there to hurt.', shell: '#e9e2cd', a: '#14120e', b: '#8d8468', c: '#fffbee', cage: '#17181c', lamp: '#ff4a26' },
  { id: 'cat', name: 'ALLEY CAT', d: 'Nine lives. Three bottles.', shell: '#22232a', a: '#c9ff3a', b: '#ff8fa6', c: '#f4f4f0', cage: '#c4c9d1', on: 'mk_ears', matte: true },
  { id: 'web', name: 'COBWEB', d: 'Everything ends up in it sooner or later.', shell: '#8e1420', a: '#f6f6f8', b: '#150f14', c: '#f6f6f8', cage: '#141418', on: 'mk_spider' },
  { id: 'eye', name: 'THIRD EYE', d: 'It watches the ball. It blinks when he does.', shell: '#472a8a', a: '#8f63e6', b: '#f8f2e4', c: '#22c9bb', cage: '#e6b93a' },
  { id: 'bull', name: 'SEEING RED', d: 'Go on. Wave something at it.', shell: '#86201a', a: '#2a0d0b', b: '#f3e6c8', c: '#ffcf3a', cage: '#e0ac3c', on: 'mk_horns', matte: true },
  { id: 'owl', name: 'NIGHT OWL', d: 'Does its best work after midnight.', shell: '#6e4c2d', a: '#ead9b2', b: '#2e2016', c: '#ffac14', cage: '#2c2620', on: 'mk_owl', matte: true },
  { id: 'bot', name: 'TIN HEAD', d: 'SAVE. SAVE. SAVE. SAVE.', shell: '#9ba7b3', a: '#363f49', b: '#c05a2c', c: '#dfe6ec', cage: '#5c6672', lamp: '#ff2b2b', on: 'mk_bot' },
  { id: 'dragon', name: 'THE DRAGON', d: 'Every hoard has something sitting on it.', shell: '#146a3e', a: '#08301d', b: '#f0b832', c: '#fff0a0', cage: '#f0b832', lamp: '#ffb01a', on: 'mk_dragon' },
  { id: 'jack', name: 'THE LANTERN', d: 'Somebody left a light on in there.', shell: '#f07f14', a: '#a94a08', b: '#2f6b22', c: '#ffe08a', cage: '#2a1a10', lamp: '#ffc23a', on: 'mk_stem' },
  { id: 'crane', name: 'KEEP BACK', d: 'Heavy loads. No loitering.', shell: '#ffc414', a: '#17181c', b: '#f1f1ea', c: '#f1f1ea', cage: '#17181c', lamp: '#ff9a1a', on: 'mk_beacon' },
  { id: 'barn', name: 'THE BARN DOOR', d: 'And they still couldn’t hit it.', shell: '#9c2a22', a: '#f1e9d8', b: '#4c120e', c: '#c9ced6', cage: '#b9bfc8', on: 'mk_shoe', matte: true },
  { id: 'viper', name: 'COLD BLOOD', d: 'Doesn’t blink. Can’t.', shell: '#2c8a3a', a: '#0c190e', b: '#e0ee62', c: '#fffbea', cage: '#0f1012', on: 'mk_viper' },
  { id: 'rat', name: 'THE RAT', d: 'Knows every hole in the alley. Blocks them.', shell: '#8b9097', a: '#565b63', b: '#f0a3a8', c: '#fbf8ea', cage: '#2a2c31', on: 'mk_rat', matte: true },
  { id: 'dog', name: 'GUARD DOG', d: 'He’s only friendly to look at.', shell: '#c9985c', a: '#f7f1e4', b: '#4a2f1c', c: '#fffbea', cage: '#c4c9d1', on: 'mk_dog', matte: true },
  { id: 'ghost', name: 'BED SHEET', d: 'Two holes and it’s a ghost.', shell: '#eef3f5', a: '#0d1418', b: '#1aa6a6', c: '#ffffff', cage: '#e6ecef', matte: true },
  { id: 'king', name: 'HIS MAJESTY', d: 'You may approach the net. You may not score.', shell: '#3d1d68', a: '#f2c230', b: '#e2263c', c: '#ffffff', cage: '#f2c230', on: 'mk_crown' },
  { id: 'synd', name: 'THEY SEE YOU', d: 'They always did.', shell: '#131317', a: '#34343d', b: '#f4efe6', c: '#d41f3a', cage: '#c4172f', like: 7 },
];

export const maskByName = (id: string) => MASKS.findIndex((m) => m.id === id);
const nos = (...ids: string[]) => ids.map(maskByName);
/** Which turn up in gear bags, by how rare they are. */
export const BAGGED = { 1: nos('tiger', 'web'), 2: nos('cat', 'skull', 'jack'), 3: nos('bot') };
/** One for each of BARRAGE's medals, bronze up. */
export const WALL = nos('wall', 'shark', 'eye', 'dragon');
/** Whose goalie wears which, by crew. */
export const THEIRS: Record<string, number> = Object.fromEntries(
  // (what they're called in here, by what they're called out there)
  [['rats', 'rat'], ['dogs', 'dog'], ['wreck', 'crane'], ['ghosts', 'ghost'], ['bulls', 'bull'], ['vipers', 'viper'], ['shift', 'owl'], ['kings', 'king'], ['barn', 'barn'], ['synd', 'synd']].map(([t, m]) => [t, maskByName(m)]),
);
/** How hard you've got to have it before one of them gives his up (a place in LEVELS): the further up the map, the harder. */
export const STAKE: Record<string, number> = { ghosts: 1, bulls: 1, vipers: 1, shift: 1, kings: 1, barn: 2, synd: 2 };
