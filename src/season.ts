// Every month on the block has a name. While it lasts the floors are dressed for it, something of its own gets knocked
// loose when people are hit hard, and the Street Pass has three things on it that no other month does: a ball, a shot
// trail and a hat. Whatever you didn't get round to comes back next year. Pure: what it looks like is in
// data/seasonart.ts and game/monthset.ts.

/** Small things there are a lot of: in the air, on the floor, coming off a shot. */
export type Bit = 'flake' | 'heart' | 'clover' | 'bubble' | 'petal' | 'sheet' | 'ember' | 'fly' | 'plane' | 'bat' | 'leaf' | 'coin' | 'star' | 'drop' | 'bulb' | 'sprinkle';
export type MonthId = 'jan' | 'feb' | 'mar' | 'apr' | 'may' | 'jun' | 'jul' | 'aug' | 'sep' | 'oct' | 'nov' | 'dec';

export interface Month {
  id: MonthId;
  /** 1..12. */
  n: number;
  /** What the calendar calls it, and what the block does. */
  cal: string;
  name: string;
  line: string;
  /** Its colours: the loud one, the one that goes with it, and one for the rest. */
  c1: string;
  c2: string;
  c3: string;
  /** What's in the air, and whether it gets in where there's a roof. */
  air: Bit;
  roof: boolean;
  /** What's been trodden into the floor. */
  litter: Bit;
  /** What goes round the top of the glass. */
  rope: 'bulbs' | 'flags' | 'garland' | 'ice';
  /** What falls out of people. */
  loot: [one: string, many: string];
  /** Only while it lasts: ids in data/gear.ts, and the hat's place among the hats. */
  ball: string;
  trail: string;
  hat: string;
}

/** Where the first of the twelve hats is in data/looks.ts. */
export const HAT0 = 22;

const M = (id: MonthId, n: number, cal: string, name: string, line: string, cols: [string, string, string], air: Bit, roof: boolean, litter: Bit, rope: Month['rope'], loot: [string, string], ball: string, trail: string): Month => ({
  id, n, cal, name, line, c1: cols[0], c2: cols[1], c3: cols[2], air, roof, litter, rope, loot, ball, trail, hat: String(HAT0 + n - 1),
});

export const MONTHS: Month[] = [
  M('jan', 1, 'JANUARY', 'DEEP FREEZE', 'The block’s frozen solid. Nobody’s going in.', ['#6fd4ff', '#f4fbff', '#2f6fd0'], 'flake', false, 'flake', 'ice', ['MITTEN', 'MITTENS'], 'snowball', 'blizzard'),
  M('feb', 2, 'FEBRUARY', 'HEARTBREAKERS', 'Flowers for nobody. Goals for everybody.', ['#ff3f7f', '#ffd3e2', '#b3123f'], 'heart', true, 'heart', 'flags', ['CANDY HEART', 'CANDY HEARTS'], 'hearts', 'lovesick'),
  M('mar', 3, 'MARCH', 'LUCKY ONES', 'Every bounce goes your way. Say it often enough.', ['#2fd05a', '#ffd23f', '#0f7a3a'], 'clover', true, 'clover', 'flags', ['LUCKY COIN', 'LUCKY COINS'], 'fourleaf', 'lucky'),
  M('apr', 4, 'APRIL', 'ALL FOOLS', 'There’s a giant duck. Nobody will say why.', ['#b04cff', '#ffe14a', '#ff7a1a'], 'bubble', true, 'star', 'flags', ['DUCK', 'DUCKS'], 'googly', 'bubbles'),
  M('may', 5, 'MAY', 'IN BLOOM', 'Something’s growing through the concrete.', ['#ff8ac0', '#7fe08a', '#ffe27a'], 'petal', true, 'petal', 'garland', ['FLOWER', 'FLOWERS'], 'daisy', 'petals'),
  M('jun', 6, 'JUNE', 'SCHOOL’S OUT', 'That’s everybody’s homework, coming down.', ['#35c8ff', '#ffd23f', '#ff6a3a'], 'sheet', true, 'sheet', 'flags', ['WATER BALLOON', 'WATER BALLOONS'], 'beach', 'splash'),
  M('jul', 7, 'JULY', 'BIG BANG', 'Stand back. No, further than that.', ['#ff3b30', '#fff1d0', '#3f7bff'], 'ember', false, 'star', 'bulbs', ['FIRECRACKER', 'FIRECRACKERS'], 'cherrybomb', 'sparkler'),
  M('aug', 8, 'AUGUST', 'DOG DAYS', 'Too hot to run. Everybody’s running.', ['#ff9a3c', '#7af0d8', '#ff7fb0'], 'fly', true, 'drop', 'bulbs', ['ICE POP', 'ICE POPS'], 'sprinkles', 'freeze'),
  M('sep', 9, 'SEPTEMBER', 'FIRST BELL', 'Class is in. Bring a pencil and a stick.', ['#ffc21a', '#3f86d8', '#d9412b'], 'plane', true, 'sheet', 'flags', ['APPLE', 'APPLES'], 'globe', 'planes'),
  M('oct', 10, 'OCTOBER', 'TRICK SHOTS', 'Half of these aren’t masks.', ['#ff7a1a', '#9a4bff', '#8dff4a'], 'bat', true, 'leaf', 'bulbs', ['CANDY', 'CANDIES'], 'jack', 'bats'),
  M('nov', 11, 'NOVEMBER', 'ALL GRAVY', 'There’s always seconds. There’s often thirds.', ['#e0782a', '#ffcf5a', '#9a3f1e'], 'leaf', true, 'leaf', 'garland', ['DRUMSTICK', 'DRUMSTICKS'], 'leafpile', 'leaves'),
  M('dec', 12, 'DECEMBER', 'LIT UP', 'Every light on the block, and most of next door’s.', ['#ff3a44', '#2fc45e', '#ffd25a'], 'flake', false, 'flake', 'bulbs', ['PRESENT', 'PRESENTS'], 'bauble', 'fairy'),
];

/** The month a pass key ('2026-12') or a day belongs to. */
export function monthOf(k: string | Date = new Date()): Month {
  const n = typeof k === 'string' ? +k.slice(5, 7) : k.getMonth() + 1;
  return MONTHS[n - 1] || MONTHS[0];
}

/** Which month has this, if one of them does. */
export function monthWith(k: string, id: string): Month | undefined {
  return MONTHS.find((m) => (k === 'ball' ? m.ball === id : k === 'trail' ? m.trail === id : k === 'top' ? m.hat === id : false));
}

/** Where on the pass its three things are. */
export const AT = { ball: 6, trail: 15, hat: 30 } as const;

// ---------------------------------------------------------------- what gets knocked loose

/** Pass XP for each one you get to, and how many there are in one game. */
export const LOOT_XP = 2;
export const LOOT_MAX = 15;
/** How long one lies there, and how long before whoever dropped it thinks to pick it up. */
export const LOOT_T = 9;
export const LOOT_THEIRS = 2.6;
/** How near you have to be: the one you're running gets there first. */
export const LOOT_R = 2.9;
export const LOOT_MINE = 4;
/** And from this far off it comes to meet him. */
export const LOOT_PULL = 8;

/** And what it does for whoever's got to it there and then: this much of a bar of GRIT for his side. */
export const LOOT_GRIT = 0.035;

/** How many fall out of a man who's been hit: a bump (0), off balance (1), off his feet (2), head over heels (3). */
export const lootFor = (v = 0) => Math.max(0, Math.min(3, v));
