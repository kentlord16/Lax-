// Trophy case: one-off feats and career marks, each paying once. Pure: the store decides what's owned and
// pays; the screens read the list and progress.

/** What a finished game says about the feats in it (counted for your side). */
export interface Feats {
  psg: number; // penalty-shot goals
  btbg: number; // behind-the-back goals
  goldg: number; // gold-ball goals (3 ON 3)
  lay: number; // shots blocked laid out
  grit: number; // times your crew went off
  down: number; // biggest deficit you were in
  wall?: number; // wall spins
  rgoal?: number; // goals scored on a RAMPAGE
  sty?: number; // longest style chain a goal of yours finished
  leap?: number; // dives at the crease
  airg?: number; // goals scored in mid-air
  oop?: number; // alley-oop goals
  read?: number; // shots you read on your own goalie
  snapg?: number; // goals off a SNAP
  lift?: number; // sticks lifted as he shot
}

export const noFeats = (): Feats => ({ psg: 0, btbg: 0, goldg: 0, lay: 0, grit: 0, down: 0, wall: 0, rgoal: 0 });

export interface TrophyCtx {
  won: boolean;
  score: [number, number];
  ot: boolean;
  hits: number;
  topScorer: number; // most goals by one of your players
  fw: number; // fights won
  diff: number;
  online: boolean;
  three: boolean;
  chWon: boolean;
  circuitDone: boolean; // every crew on the circuit now beaten
  /** Won it in a shootout after a level game. */
  soWin?: boolean;
  f: Feats;
  career: { games: number; goals: number; best: number; onW: number; stars?: number; held?: number };
}

export interface Trophy {
  id: string;
  name: string;
  text: string;
  cash: number;
  test: (c: TrophyCtx) => boolean;
  /** Career marks show how far along you are. */
  prog?: (c: TrophyCtx['career']) => [number, number];
}

export const TROPHIES: Trophy[] = [
  { id: 'first', name: 'FIRST W', text: 'Win a game', cash: 50, test: (c) => c.won },
  { id: 'hat', name: 'HAT TRICK', text: 'One player scores three in a game', cash: 75, test: (c) => c.topScorer >= 3 },
  { id: 'five', name: 'FIVE-PACK', text: 'One player scores five in a game', cash: 150, test: (c) => c.topScorer >= 5 },
  { id: 'blowout', name: 'BLOWOUT', text: 'Win by eight or more', cash: 100, test: (c) => c.won && c.score[0] - c.score[1] >= 8 },
  { id: 'wall', name: 'THE WALL', text: 'Win and give up two or fewer', cash: 120, test: (c) => c.won && c.score[1] <= 2 },
  { id: 'comeback', name: 'COMEBACK', text: 'Win after being down three', cash: 150, test: (c) => c.won && c.f.down >= 3 },
  { id: 'sd', name: 'SUDDEN DEATH', text: 'Win in sudden death', cash: 60, test: (c) => c.won && c.ot },
  { id: 'hitman', name: 'HIT MAN', text: 'Fifteen hits in one game', cash: 80, test: (c) => c.hits >= 15 },
  { id: 'scrap', name: 'SCRAPPER', text: 'Win a scrap', cash: 50, test: (c) => c.fw >= 1 },
  { id: 'pshot', name: 'ICE IN THE VEINS', text: 'Score on a penalty shot', cash: 100, test: (c) => c.f.psg >= 1 },
  { id: 'btb', name: 'SHOWTIME', text: 'Score behind the back', cash: 100, test: (c) => c.f.btbg >= 1 },
  { id: 'air', name: 'TAKES FLIGHT', text: 'Dive over the crease and score before you land', cash: 100, test: (c) => (c.f.airg || 0) >= 1 },
  { id: 'air3', name: 'FREQUENT FLYER', text: 'Score three goals in mid-air in one game', cash: 200, test: (c) => (c.f.airg || 0) >= 3 },
  { id: 'oop', name: 'ALLEY-OOP', text: 'Catch a pass in mid-air and bury it', cash: 150, test: (c) => (c.f.oop || 0) >= 1 },
  { id: 'robber', name: 'HIGHWAY ROBBERY', text: 'Read three shooters on your own goalie in one game', cash: 120, test: (c) => (c.f.read || 0) >= 3 },
  { id: 'snap', name: 'RIGHT ON TIME', text: 'Score three with a SNAP in one game', cash: 150, test: (c) => (c.f.snapg || 0) >= 3 },
  { id: 'lift', name: 'STICK-UP', text: 'Lift three sticks in one game, just as they shoot', cash: 120, test: (c) => (c.f.lift || 0) >= 3 },
  { id: 'maskoff', name: 'MASK OFF', text: 'Put four straight past a goalie before they answer', cash: 120, test: () => false },
  { id: 'heads', name: 'HEAD HUNTER', text: 'Take the mask off all ten crews’ goalies and keep it', cash: 400, test: () => false },
  { id: 'gold', name: 'GOLD RUSH', text: 'Score three gold balls in one 3 ON 3 game', cash: 120, test: (c) => c.three && c.f.goldg >= 3 },
  { id: 'block', name: 'SELL OUT', text: 'Block two shots laid out in one game', cash: 80, test: (c) => c.f.lay >= 2 },
  { id: 'grit', name: 'GRITTY', text: 'Go off on GRIT three times in one game', cash: 80, test: (c) => c.f.grit >= 3 },
  { id: 'spin', name: 'OFF THE GLASS', text: 'Three wall spins in one game', cash: 80, test: (c) => (c.f.wall || 0) >= 3 },
  { id: 'style', name: 'FULL COMBO', text: 'Finish a x4 style chain with a goal: four different moves, one trip', cash: 150, test: (c) => (c.f.sty || 0) >= 4 },
  { id: 'rage', name: 'RAMPAGE', text: 'Score while your crew is on a RAMPAGE', cash: 120, test: (c) => (c.f.rgoal || 0) >= 1 },
  { id: 'nerves', name: 'NERVES OF STEEL', text: 'Win a level game in the shootout', cash: 100, test: (c) => c.won && !!c.soWin },
  { id: 'legend', name: 'GIANT KILLER', text: 'Beat a crew on LEGEND', cash: 200, test: (c) => c.won && c.diff >= 3 && !c.online },
  { id: 'chal', name: 'ANSWERED', text: "Beat a friend's challenge", cash: 80, test: (c) => c.chWon },
  { id: 'online', name: 'GLOBAL', text: 'Win a game online', cash: 100, test: (c) => c.won && c.online },
  { id: 'streak5', name: 'ON A HEATER', text: 'Win five in a row', cash: 150, test: (c) => c.career.best >= 5, prog: (k) => [Math.min(k.best, 5), 5] },
  { id: 'run5', name: 'KING SLAYER', text: 'Win five straight in WINNER STAYS and take the king down', cash: 100, test: () => false },
  { id: 'run10', name: 'NOBODY’S MOVING YOU', text: 'Ten straight in WINNER STAYS', cash: 250, test: () => false },
  { id: 'sidea', name: 'SIDE A', text: 'Make all eight mixes on side A of THE MIXTAPE', cash: 200, test: () => false },
  { id: 'cup', name: 'NAME ON IT', text: 'Win the Street Cup, any of them', cash: 150, test: () => false },
  { id: 'belt', name: 'AROUND YOUR WAIST', text: 'Win the league playoffs and take the belt', cash: 250, test: () => false },
  { id: 'rfgold', name: 'SIXTY SECONDS', text: 'Gold in RAPID FIRE', cash: 150, test: () => false },
  { id: 'rfrow', name: 'CAN’T MISS', text: 'Eleven on the trot in RAPID FIRE', cash: 150, test: () => false },
  { id: 'bgwall', name: 'NOTHING GETS BY', text: 'Twenty-five saves on the trot in BARRAGE', cash: 150, test: () => false },
  { id: 'bgdawn', name: 'ALL-NIGHTER', text: 'Last till sunrise in BARRAGE', cash: 200, test: () => false },
  { id: 'six', name: 'BOTTLE SERVICE', text: 'All six by today’s keeper in SIX DOWN', cash: 80, test: () => false },
  { id: 'sixone', name: 'READ HIM LIKE A BOOK', text: 'All six by today’s keeper on your first go', cash: 80, test: () => false },
  { id: 'sixweek', name: 'SEVEN KEEPERS', text: 'Get by today’s keeper seven days running', cash: 80, test: () => false },
  { id: 'sixten', name: 'NEXT', text: 'Ten keepers on the trot in NEXT MAN UP', cash: 80, test: () => false },
  { id: 'round4', name: 'FULL HOUSE', text: 'Four or more of you round one phone, all the way through', cash: 80, test: () => false },
  { id: 'stone', name: 'SET IN STONE', text: 'PASS THE PHONE with three or more: go first, and nobody beats it', cash: 80, test: () => false },
  { id: 'sky', name: 'ALL WEATHER', text: 'Win in the rain, the snow, the fog, the wind and a storm', cash: 250, test: () => false },
  { id: 'ice', name: 'STONE COLD', text: 'All three stars on ten Clutch Moments', cash: 200, test: () => false },
  { id: 'book', name: 'BY THE BOOK', text: 'Pull off every move in the Playbook', cash: 300, test: () => false },
  { id: 'ringer', name: 'HIRED HANDS', text: 'All three stars on a night as THE RINGER', cash: 100, test: () => false },
  { id: 'marks', name: 'TOP MARKS', text: 'Grade A or better, running just your own man', cash: 150, test: () => false },
  { id: 'fam', name: 'ONE OF THE FAMILY', text: 'Get to FAMILY with a crew that rings you', cash: 250, test: () => false },
  { id: 'hats', name: 'HAT RACK', text: 'A hat off every crew in the city', cash: 500, test: () => false },
  { id: 'goals100', name: 'CENTURY', text: 'Score 100 goals', cash: 200, test: (c) => c.career.goals >= 100, prog: (k) => [Math.min(k.goals, 100), 100] },
  { id: 'games50', name: 'LIFER', text: 'Play 50 games', cash: 200, test: (c) => c.career.games >= 50, prog: (k) => [Math.min(k.games, 50), 50] },
  { id: 'online10', name: 'ROAD WARRIOR', text: 'Win ten games online', cash: 300, test: (c) => c.career.onW >= 10, prog: (k) => [Math.min(k.onW, 10), 10] },
  { id: 'circuit', name: 'KING OF THE STREETS', text: 'Beat every crew on the circuit', cash: 500, test: (c) => c.circuitDone },
  { id: 'held5', name: 'NOT TONIGHT', text: 'Win five turf wars', cash: 200, test: (c) => (c.career.held || 0) >= 5, prog: (k) => [Math.min(k.held || 0, 5), 5] },
  { id: 'stars', name: 'LANDLORD', text: 'Every star on the map', cash: 1000, test: (c) => (c.career.stars || 0) >= 30, prog: (k) => [Math.min(k.stars || 0, 30), 30] },
];

/** Trophies this game earns that aren't in the case yet. */
export function newTrophies(c: TrophyCtx, owned: Record<string, number>): Trophy[] {
  return TROPHIES.filter((t) => !owned[t.id] && t.test(c));
}
