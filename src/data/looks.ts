// What a man looks like from the neck up: his haircut and beard, what he's got on his head and over his eyes, the
// paint on his face. The meshes are sculpted by tools/blender/heads.py; stubble, fades, brows and paint are drawn by
// the shader in game/crew3.ts. Saves and online opponents keep these by number, so only ever add to the ends.
import type { Look } from '../sim/types';

export interface Hair {
  name: string;
  /** His hair with nothing on top of it, and what still hangs out from under a hat or a helmet. */
  mesh?: string;
  under?: string;
  /** How dark the scalp itself is drawn: the top (all the way: nothing on him shines), and the sides (less than nothing: in rows). */
  dark: [number, number];
}

export const HAIRS: Hair[] = [
  { name: 'BALD', dark: [0.06, 0.06] },
  { name: 'BUZZ', dark: [0.84, 0.78] },
  { name: 'FADE', dark: [0.95, 0.24] },
  { name: 'CROP', mesh: 'crop', dark: [0.95, 0.42] },
  { name: 'FLAT TOP', mesh: 'top', dark: [0.95, 0.3] },
  { name: 'AFRO', mesh: 'fro', dark: [1, 0.95] },
  { name: 'LOCKS', mesh: 'locks', under: 'locks_u', dark: [0.95, 0.95] },
  { name: 'MOHAWK', mesh: 'hawk', dark: [0.3, 0.2] },
  { name: 'FLOW', mesh: 'flow', under: 'flow_u', dark: [0.95, 0.95] },
  { name: 'CURLS', mesh: 'curls', dark: [0.95, 0.62] },
  { name: 'TOP KNOT', mesh: 'bun', dark: [0.95, 0.95] },
  { name: 'CORNROWS', mesh: 'rows', under: 'rows_u', dark: [0.95, -0.95] },
];

export interface Beard {
  name: string;
  mesh?: string;
  /** There's one cut for each of the three faces. */
  fit?: boolean;
  /** How much shows on the skin. */
  dark: number;
}
export const BEARDS: Beard[] = [
  { name: 'CLEAN', dark: 0 },
  { name: 'STUBBLE', dark: 0.4 },
  { name: 'GOATEE', mesh: 'goat', fit: true, dark: 0.16 },
  { name: 'FULL BEARD', mesh: 'full', fit: true, dark: 0.95 },
  { name: 'MUSTACHE', mesh: 'tache', dark: 0.12 },
];

/** What's on his head. `over`: it goes over his hair, so only what hangs out below it shows. */
export interface Top {
  id: string;
  name: string;
  mesh?: string;
  over?: boolean;
  /** Pattern on the cloth: 1 bandana print, 2 knitted stripes, 3 camo, 4 straw, 5 snakeskin round the band, 6 a lamp that's on,
   *  7 pyjama stripes, all the way along it, 14 big checks, 15 a waffle. Lit, on whatever's glass: 10 a string of coloured bulbs,
   *  11 a candle inside, 12 a fuse, 13 a halo that's just about working. */
  pat?: number;
  /** Nothing of his hair gets out from under it. */
  shut?: boolean;
  /** Nor anything else: his whole head's in there. */
  full?: boolean;
  /** Pictures of his face stand back a bit to get all of it in: by how much. */
  high?: number;
  /** How far down over his brow it comes: what light it keeps off his face. */
  dark?: number;
  /** Painted its own colours, whoever's wearing it ('c1' and 'c2' are his crew's after all). */
  own?: { cloth?: string; trim?: string; shell?: string; metal?: string; pad?: string };
}
export const TOPS: Top[] = [
  { id: 'lid', name: 'HELMET', over: true },
  { id: 'bare', name: 'NOTHING' },
  { id: 'cap', name: 'BACKWARDS CAP', mesh: 'cap', over: true },
  { id: 'beanie', name: 'BEANIE', mesh: 'beanie', over: true, pat: 2 },
  { id: 'rag', name: 'BANDANA', mesh: 'rag', over: true, pat: 1 },
  { id: 'band', name: 'SWEATBAND', mesh: 'band' },
  { id: 'bucket', name: 'BUCKET HAT', mesh: 'bucket', over: true, dark: 0.5, pat: 3 },
  { id: 'crown', name: 'THE CROWN', mesh: 'crown', over: true },
  // one off each crew, for whoever they've come to trust (THE RINGER), in the order of the crews
  { id: 'binlid', name: 'THE TRASH LID', mesh: 'binlid', over: true, dark: 0.5, own: { metal: '#a4adb6', trim: '#cdb27c' } },
  { id: 'dogears', name: 'THE EARS', mesh: 'dogears', own: { cloth: '#8c5a30', trim: '#26221f', pad: '#e9a7a2' } },
  { id: 'hardhat', name: 'THE HARD HAT', mesh: 'hardhat', over: true, own: { shell: '#ffbe12', trim: '#26221f', cloth: 'c1' } },
  { id: 'hood', name: 'THE HOOD', mesh: 'hood', over: true, shut: true, own: { cloth: '#39434e', trim: '#97a8b3', pad: '#dfe8ea' } },
  { id: 'horns', name: 'THE HORNS', mesh: 'horns', own: { cloth: '#53290f', shell: '#f3e6c8', metal: '#e0ac3c' } },
  { id: 'fedora', name: 'THE FEDORA', mesh: 'fedora', over: true, dark: 0.5, pat: 5, own: { cloth: '#1f4a30', trim: '#d8c078' } },
  { id: 'headlamp', name: 'THE HEADLAMP', mesh: 'headlamp', pat: 6, own: { cloth: '#23262d', metal: '#6a727e' } },
  { id: 'cans', name: 'THE GOLD CANS', mesh: 'cans', own: { cloth: '#17171b', metal: '#f4bd32' } },
  { id: 'straw', name: 'THE STRAW HAT', mesh: 'straw', over: true, dark: 0.5, pat: 4, own: { cloth: '#e0bd6a', trim: 'c1' } },
  { id: 'topper', name: 'THE TOP HAT', mesh: 'topper', over: true, own: { shell: '#17171b', trim: 'c1' } },
  // what's left lying about between midnight and morning (WINNER STAYS, AFTER HOURS)
  { id: 'nightcap', name: 'THE NIGHTCAP', mesh: 'nightcap', over: true, pat: 7, own: { cloth: '#27408f', trim: '#f4efe2' } },
  { id: 'souwester', name: 'THE SOU’WESTER', mesh: 'souwester', over: true, dark: 0.5, own: { shell: '#ffc21a', trim: '#3a2a10' } },
  { id: 'sleepmask', name: 'THE SLEEP MASK', mesh: 'sleepmask', own: { cloth: '#4a3a9c', trim: '#17171b', pad: '#f4efe2' } },
  { id: 'rooster', name: 'THE ROOSTER', mesh: 'rooster', over: true, dark: 0.4, own: { cloth: '#f4efe2', shell: '#e2261c', metal: '#ffae12', trim: '#10241f', pad: '#ffffff' } },
  // the last thing on each month's Street Pass, January first (season.ts HAT0 is where they start)
  { id: 'earflaps', name: 'THE EARFLAPS', mesh: 'earflaps', over: true, dark: 0.5, pat: 14, own: { cloth: '#d2302a', trim: '#efe3cf', metal: '#e8b43a' } },
  { id: 'halo', name: 'THE HALO', mesh: 'halo', pat: 13, high: 0.45, own: { metal: '#c9ced6', trim: '#ffffff' } },
  { id: 'bowler', name: 'THE LUCKY HAT', mesh: 'bowler', over: true, dark: 0.4, own: { shell: '#138a3e', trim: '#12301c', metal: '#ffc93a', pad: '#7dea5a' } },
  { id: 'jester', name: 'THE JESTER', mesh: 'jester', over: true, high: 0.8, own: { cloth: '#7a2fe0', trim: '#ffd62e', metal: '#ffd25a', shell: '#ff5a1a' } },
  { id: 'blooms', name: 'THE FLOWER CROWN', mesh: 'blooms', own: { cloth: '#ff8ac0', trim: '#fff2f7', shell: '#3f9a4a', metal: '#ffc81e', pad: '#b06bff' } },
  { id: 'gradcap', name: 'THE GRAD CAP', mesh: 'gradcap', over: true, dark: 0.3, high: 0.2, own: { cloth: '#1a1c24', metal: '#ffcf2e', trim: '#1a1c24' } },
  { id: 'rocket', name: 'THE ROCKET', mesh: 'rocket', over: true, pat: 12, high: 0.65, own: { shell: '#e0202c', trim: '#f4f0e6', metal: '#2f6fff', cloth: '#22242c' } },
  { id: 'dropped', name: 'THE DROPPED CONE', mesh: 'dropped', over: true, pat: 15, high: 0.75, own: { cloth: '#ffa9cb', trim: '#e0a04e', shell: '#7af0d8', metal: '#d8202c', pad: '#fff4e0' } },
  { id: 'pencil', name: 'THE PENCIL', mesh: 'pencil', high: 0.85, own: { shell: '#ffbe12', trim: '#e8c898', metal: '#b9c2cc', cloth: '#f0708a', pad: '#22242a' } },
  { id: 'pumpkin', name: 'THE PUMPKIN', mesh: 'pumpkin', over: true, shut: true, full: true, pat: 11, high: 0.2, own: { shell: '#f05c04', trim: '#4a7a2a', cloth: '#a83a02' } },
  { id: 'turkey', name: 'THE TURKEY', mesh: 'turkey', over: true, dark: 0.4, high: 0.85, own: { shell: '#c2712a', trim: '#f6efe0', pad: '#9a4f18', cloth: '#4f9a3a', metal: '#e8b060' } },
  { id: 'antlers', name: 'THE ANTLERS', mesh: 'antlers', pat: 10, high: 0.95, own: { shell: '#8a5a34', cloth: '#8c1c22', trim: '#1f6a34', pad: '#f2ece0' } },
];

export const EYEWEAR = [
  { id: 'none', name: 'NOTHING' },
  { id: 'shades', name: 'SHADES', mesh: 'shades' },
  { id: 'mask', name: 'BANDIT MASK', mesh: 'mask' },
] as { id: string; name: string; mesh?: string }[];

/** Face paint, as the shader knows it. */
export const PAINTS = ['NONE', 'EYE BLACK', 'WAR PAINT', 'THE BANDIT', 'HALF & HALF', 'ONE STRIPE', 'SPLIT CHIN'];

/** Out of a bottle. The first is what he was born with; the last is whatever his crew's second colour is. */
export const DYES = ['', '#e9d9a0', '#b8321e', '#c9ced2', '#59c8ff', '#ff62b0', '#7ad13a', '#TEAM'];

export const N_FACE = 3;
/** Places in the lists above that the rest of the game asks for by name. */
export const TOP = { LID: 0, BARE: 1, CAP: 2, BEANIE: 3, RAG: 4, BAND: 5, BUCKET: 6, CROWN: 7, RING: 8, NIGHTCAP: 18, SOUWESTER: 19, SLEEPMASK: 20, ROOSTER: 21, MONTH: 22 } as const;
export const HAIR = { BALD: 0, BUZZ: 1, FADE: 2, CROP: 3, TOP: 4, FRO: 5, LOCKS: 6, HAWK: 7, FLOW: 8, CURLS: 9, BUN: 10, ROWS: 11 } as const;

/** The look he'd have with this out of the locker on. */
export function putOn(L: Look, k: 'top' | 'face', id: string): Look {
  if (k === 'top') return { ...L, top: +id };
  const n = +id[1];
  return id[0] === 'e' ? { ...L, eyes: n, paint: n ? L.paint : 0 } : { ...L, paint: n, eyes: 0 };
}
/** What the locker calls whatever's on his face. */
export const faceId = (L: Look) => (L.eyes ? 'e' + L.eyes : L.paint ? 'p' + L.paint : 'e0');

/** The meshes on his head, without their level of detail. `lid` when he's in a helmet (goalies always are). */
export function headgear(L: Look, gk: boolean): { lid: boolean; face: string; on: string[] } {
  const top = gk ? TOPS[0] : TOPS[L.top] || TOPS[0];
  const lid = top === TOPS[0];
  const hair = HAIRS[L.hair] || HAIRS[0];
  const eye = lid || top.full ? undefined : EYEWEAR[L.eyes]?.mesh;
  const at = 'abc'[L.face % N_FACE];
  const b = eye === 'mask' || top.full ? undefined : BEARDS[L.beard];
  // (cut to fit his own face, unless it's only a moustache)
  const beard = b?.mesh && (b.fit ? `${b.mesh}_${at}` : b.mesh);
  const on = [top.shut ? '' : top.over ? hair.under : hair.mesh, beard, top.mesh, eye].filter(Boolean) as string[];
  return { lid, face: 'face_' + at, on };
}

/** For the simple figures: the colour on top of his head, `hair` being his own. */
export function crownOf(L: Look, gk: boolean, kit: { c1: string; c2: string }, skin: string, hair: string, mask = ''): string {
  if (gk && mask) return mask === 'c1' ? kit.c1 : mask === 'c2' ? kit.c2 : mask;
  const plain = ['', '#f1f1f1', '#17181c', '#c9ced6'][L.helmet];
  const t = gk ? TOP.LID : L.top;
  if (t === TOP.CROWN) return '#f4bd32';
  const own = TOPS[t]?.own;
  if (own && TOPS[t].over) return own.shell || own.metal || own.cloth || kit.c1;
  if (t !== TOP.BARE && t !== TOP.BAND && !own) return plain || kit.c1;
  return L.hair === HAIR.BALD ? skin : DYES[L.dye] === '#TEAM' ? kit.c2 : DYES[L.dye] || hair;
}

const whole = (v: unknown, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(hi, Math.round(v))) : d);

/** A look with nothing missing and nothing out of range. Players from before heads were bare get a haircut to match. */
export function fixLook(l: Partial<Look> | null | undefined, seed: number): Look {
  const q = l || {};
  const s = Math.abs(Math.round(seed)) || 0;
  const skin = whole(q.skin, 5, s % 6);
  const base = {
    skin,
    build: typeof q.build === 'number' && Number.isFinite(q.build) ? Math.max(0.9, Math.min(1.2, q.build)) : 1,
    helmet: whole(q.helmet, 3, 0),
    gloves: whole(q.gloves, 2, 0),
    ...(typeof q.mass === 'number' && Number.isFinite(q.mass) && q.mass ? { mass: Math.max(-1, Math.min(1, q.mass)) } : {}),
  };
  if (q.top === undefined) {
    // the old four: short, flow, long, beard
    const was = whole(q.hair, 3, 0);
    return {
      ...base,
      hair: [[HAIR.CROP, HAIR.FADE, HAIR.BUZZ][s % 3], s % 2 ? HAIR.CURLS : HAIR.BUN, skin > 2 ? HAIR.LOCKS : HAIR.FLOW, s % 2 ? HAIR.FADE : HAIR.BALD][was],
      top: [TOP.BARE, TOP.LID, TOP.CAP, TOP.BARE, TOP.BAND][s % 5],
      beard: was === 3 ? 3 : [0, 1, 0, 2, 1][(s >> 1) % 5],
      face: s % N_FACE,
      eyes: 0,
      paint: s % 4 === 1 ? 1 : 0,
      dye: 0,
    };
  }
  return {
    ...base,
    hair: whole(q.hair, HAIRS.length - 1, 0),
    top: whole(q.top, TOPS.length - 1, 0),
    beard: whole(q.beard, BEARDS.length - 1, 0),
    face: whole(q.face, N_FACE - 1, 0),
    eyes: whole(q.eyes, EYEWEAR.length - 1, 0),
    paint: whole(q.paint, PAINTS.length - 1, 0),
    dye: whole(q.dye, DYES.length - 1, 0),
  };
}

type Odds = Partial<Record<keyof typeof TOP, number>>;
/** How a crew dresses. */
export interface Style {
  top: Odds;
  /** Chance of shades, and of a bandana over the mouth. */
  shades?: number;
  mask?: number;
  paint?: [number, number];
  beard?: number;
}

const pick = <T,>(r: () => number, l: readonly T[]) => l[Math.floor(r() * l.length)];

/** Somebody off the street. `r` is dice; the crew's style leans on them. */
export function rollLook(r: () => number, had: Pick<Look, 'skin' | 'build' | 'helmet' | 'gloves'>, st: Style = { top: { LID: 2, BARE: 3, CAP: 2, BAND: 1, BEANIE: 1, RAG: 1 } }): Look {
  const curly = [HAIR.FADE, HAIR.FRO, HAIR.LOCKS, HAIR.ROWS, HAIR.TOP, HAIR.CURLS, HAIR.BUZZ, HAIR.BALD, HAIR.FADE, HAIR.HAWK];
  const wavy = [HAIR.CROP, HAIR.FLOW, HAIR.BUN, HAIR.CURLS, HAIR.FADE, HAIR.BUZZ, HAIR.CROP, HAIR.HAWK, HAIR.BALD, HAIR.FLOW];
  const hair = r() < 0.12 ? Math.floor(r() * HAIRS.length) : pick(r, had.skin > 2 ? curly : wavy);
  let sum = 0;
  for (const k in st.top) sum += st.top[k as keyof typeof TOP]!;
  let at = r() * sum;
  let top: number = TOP.BARE;
  for (const k in st.top) {
    at -= st.top[k as keyof typeof TOP]!;
    if (at < 0) {
      top = TOP[k as keyof typeof TOP];
      break;
    }
  }
  const bd = r() / (st.beard ?? 1);
  const beard = bd < 0.16 ? 3 : bd < 0.34 ? 2 : bd < 0.44 ? 4 : bd < 0.7 ? 1 : 0;
  const e = r();
  const eyes = e < (st.shades ?? 0.06) ? 1 : e < (st.shades ?? 0.06) + (st.mask ?? 0.03) ? 2 : 0;
  const pt = r();
  return { ...had, hair, top, beard, face: Math.floor(r() * N_FACE), eyes, paint: pt < (st.paint?.[1] ?? 0.2) ? st.paint?.[0] ?? 1 : 0, dye: r() < 0.09 ? 1 + Math.floor(r() * 3) : 0 };
}
