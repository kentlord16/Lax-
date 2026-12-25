// Rule-bending numbers a side can carry into a game (WINNER STAYS perks add these up).
// Everything defaults to "no change", so a game without them plays exactly as before.

export interface Mods {
  /** × top speed. */
  spd: number;
  /** × how fast a shot winds up. */
  charge: number;
  /** + shot speed, ft/s, and + chance to go in. */
  pow: number;
  acc: number;
  /** Extra width on each side of the green release. */
  green: number;
  /** × pass speed, × pass error. */
  pass: number;
  aim: number;
  /** × sprint drain. */
  lungs: number;
  /** + body check force. */
  hit: number;
  /** + stick check chance, + stick reach in feet. */
  strip: number;
  reach: number;
  /** × dodge cooldown. */
  dodge: number;
  /** Taken off every shot the other side throws. */
  gk: number;
  /** + loose ball reach, feet. */
  scoop: number;
  /** × GRIT earned, + seconds it burns. */
  grit: number;
  fuse: number;
  // ---- rule benders: 0 is off
  /** SNOWBALL: each goal makes the whole crew this much faster. */
  snow: number;
  /** Start with this much GRIT, this many goals up. */
  hot: number;
  lead: number;
  /** GRIT for leaving a man on his ankles. */
  ankles: number;
  /** Loose balls roll your way (ft/s²). */
  magnet: number;
  /** Flatten the carrier and the hitter comes up with it. */
  finders: number;
  /** One goal gives the scorer the HOT HAND. */
  boil: number;
  /** Seconds of burst after a WALL SPIN. */
  wall: number;
  /** Last seconds and sudden death: every release is green. */
  buzzer: number;
  /** Seconds after a dodge that nothing can touch you. */
  ghost: number;
  /** Goals from range count two. */
  deep: number;
  /** Your first goal counts two. */
  first: number;
  /** Every clean hit puts him on the floor. */
  bully: number;
  /** GRIT for a goal. */
  encore: number;
  /** The goalie stops this many sure goals a game. */
  free: number;
  // ---- what two perks make of each other (run.ts MIXES)
  /** WHITEOUT: each goal makes the other side this much slower. */
  chill: number;
  /** DOMINOES: a man you flatten takes out whoever he's sent into. */
  domino: number;
  /** THE OUTLET: this many seconds after your goalie's save, every release is green. */
  outlet: number;
  /** GIVE AND GO: a goal straight off the pass counts this many more. */
  dish: number;
  /** MELTDOWN: stopping one with everything on it puts the goalie on the floor, and the ball back out in front. */
  melt: number;
  /** PICKPOCKET: a ball you strip comes out in your stick, and you're off for this many seconds. */
  pocket: number;
  /** NO VACANCY: GRIT for every goal he steals. */
  vac: number;
  /** RED MIST: GRIT burns till somebody scores. */
  mist: number;
  /** SMOKED: dodge within reach of a man and he sits down. */
  smoke: number;
  /** SECOND WIND: you run faster with the ball than without it. */
  carry: number;
  /** LUCKY BOUNCE: anything off the boards comes to you. */
  carom: number;
  /** OVERTIME PAY: goals in the last seconds count this many more. */
  late: number;
  /** HIT AND RUN: flatten a man and nothing can touch any of you for this many seconds. */
  run: number;
  /** BACK TO BACK: score, and another inside this many seconds counts two. */
  b2b: number;
  // ---- the hour (run.ts HOURS)
  /** NOBODY LIES DOWN: every goal that leaves you two or more behind fills your GRIT. */
  rise: number;
}

export const NOMODS: Mods = {
  spd: 1, charge: 1, pow: 0, acc: 0, green: 0, pass: 1, aim: 1, lungs: 1, hit: 0, strip: 0, reach: 0, dodge: 1, gk: 0, scoop: 0, grit: 1, fuse: 0,
  snow: 0, hot: 0, lead: 0, ankles: 0, magnet: 0, finders: 0, boil: 0, wall: 0, buzzer: 0, ghost: 0, deep: 0, first: 0, bully: 0, encore: 0, free: 0,
  chill: 0, domino: 0, outlet: 0, dish: 0, melt: 0, pocket: 0, vac: 0, mist: 0, smoke: 0, carry: 0, carom: 0, late: 0, run: 0, b2b: 0, rise: 0,
};

/** The numbers that multiply; the rest add. */
const MUL = new Set<keyof Mods>(['spd', 'charge', 'pass', 'aim', 'lungs', 'dodge', 'grit']);

/** Fold a list of partial changes into one set. */
export function foldMods(list: Partial<Mods>[]): Mods {
  const m = { ...NOMODS };
  for (const d of list)
    for (const k of Object.keys(d) as (keyof Mods)[]) {
      if (MUL.has(k)) m[k] *= d[k]!;
      else m[k] += d[k]!;
    }
  return m;
}

/** How far out a goal counts as DOWNTOWN, in feet. */
export const DEEP_AT = 27;
/** When LAST CALL kicks in, seconds left. */
export const BUZZER_AT = 20;
/** And how long OVERTIME PAY makes them. */
export const LATE_AT = 30;
