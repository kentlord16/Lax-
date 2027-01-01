// WHAT THEY HAVE TO SAY FOR THEMSELVES. Every crew has a mouth: the one with the nickname. He's got something to say before
// you play, now and then while you do, and after, and he remembers how it went last time. Pure: who says what, and when.
import type { TeamDef } from './sim/types';

/** `{n}` is how many on the trot, `{me}` your captain. */
export type When =
  // before: never met / nothing special / he's won three or more running / won the last / lost the last / lost three or more / got
  // hammered / he's looking at himself, on your side
  | 'meet'
  | 'any'
  | 'own'
  | 'rubs'
  | 'sore'
  | 'shy'
  | 'stung'
  | 'twin'
  // during: his crew score / he does / you do / three up / three down / a close one going into the last quarter
  | 'scored'
  | 'mine'
  | 'conceded'
  | 'up'
  | 'down'
  | 'late'
  // after: he won / you did / you did by five
  | 'won'
  | 'lost'
  | 'crushed';

interface Voice {
  /** How high he talks, and how loud. */
  pitch: number;
  loud: number;
  says: Record<When, string[]>;
}

export const VOICES: Record<string, Voice> = {
  // Scraps: a kid who grew up hungry and never shut up about it
  rats: {
    pitch: 1.4,
    loud: 0.9,
    says: {
      meet: ['Shoes like that, and you came down Iron Alley?', 'A wall taught me everything. It never let me win either.'],
      any: ['Winner gets the good wall.', 'I found a whole sandwich today. It’s my night.', 'We play till the street light goes out. Then we keep playing.'],
      own: ['That’s {n} straight. The pigeons know your name now.', '{n} in a row. I’m getting full.'],
      rubs: ['Back for seconds? There’s always leftovers.', 'I told my grandma about you. She laughed.'],
      sore: ['You got lucky. We eat luck around here.', 'I’ve been at that wall ever since. The wall’s sorry too.'],
      shy: ['{n} times. Fine. What are you eating? I want some.', 'Can we say you won and go get tacos?'],
      stung: ['We don’t talk about last time.'],
      twin: ['That one of yours is my cousin. We don’t talk.'],
      scored: ['Finders keepers!', 'Who left that lying around?', 'Off the wall, in the net. Easy.'],
      mine: ['That one’s going on the fridge.', 'One bite! That’s all I need!'],
      conceded: ['Hey! I was eating that.', 'Keep it. It had dirt on it.', 'Who left the gate open?'],
      up: ['Get a broom. There’s bits of them everywhere.', 'Save some for tomorrow, boys.'],
      down: ['We like it down here. We live down here.', 'You ever tried getting rid of rats?'],
      late: ['One bite left. Whose is it?', 'This is when I get hungry.'],
      won: ['Same alley tomorrow?', 'Thanks for coming. Watch the trash cans.', 'Split six ways it’s a crumb each. Worth it.'],
      lost: ['Alright. ALRIGHT. You can have the good wall.', 'There’s always a hole somewhere. I’ll find it.', 'Don’t tell my grandma.'],
      crushed: ['I’ve had worse. No I haven’t.', 'We’re going to need a bigger alley.'],
    },
  },
  // Leash: runs, bites, runs some more
  dogs: {
    pitch: 1.15,
    loud: 1,
    says: {
      meet: ['New scent. Let’s see if it runs.', 'One rule on Southside: don’t run. We love it when you run.'],
      any: ['Let’s see those legs.', 'Been in the yard all day. Somebody open the gate.', 'You stop for water. We don’t.'],
      own: ['{n} straight. Sit. Stay.', 'That’s {n}. You know the way to the pound by now.'],
      rubs: ['You came back. Good boy.', 'Still got your shoelace from last time.'],
      sore: ['I’ve been chewing on that one ever since.', 'Nobody outruns us twice.'],
      shy: ['{n}. So who’s walking who?', 'I can hear you coming now. I don’t love it.'],
      stung: ['Something got torn up in the yard last time. It was us.'],
      twin: ['You’ve got a stray that looks just like me.'],
      scored: ['Fetch.', 'Too slow!', 'And he’s off the chain!'],
      mine: ['Go on. Catch me.', 'Who let me out? YOU did!'],
      conceded: ['Shake it off. Shake it off.', 'That’s one. We’ve got all night.', 'Who let him in the yard?'],
      up: ['Roll over already.', 'My legs aren’t even warm.'],
      down: ['Corner us. See what happens.', 'We can do this all night. Can you?'],
      late: ['You’re winded. We’re not.', 'Last lap. This is our part.'],
      won: ['Good run. Same time tomorrow.', 'You’ll feel that on the stairs in the morning.', 'Go home. Lick that.'],
      lost: ['You’re fast. I hate that.', 'Go on, howl. You earned it.', 'We’ve got your scent now. Sleep on that.'],
      crushed: ['Tail’s between the legs. Happy?', 'We’re walking home. WALKING.'],
    },
  },
  // Crane: the size of a van, the manners of a librarian
  wreck: {
    pitch: 0.68,
    loud: 1,
    says: {
      meet: ['Delivery for you. It’s me. Sign here.', 'Nothing personal. I just move heavy things.'],
      any: ['Bend your knees. It’ll hurt less.', 'I had soup before this. I’m ready.', 'Been lifting since five. Got a few in me yet.'],
      own: ['{n} loads, {n} drops. The union’s very pleased.', 'That’s {n}. Want to try another dock?'],
      rubs: ['It said handle with care. I didn’t read it.', 'Still walking? I’ll lift with the knees this time.'],
      sore: ['Lost one overboard. It happens. Not twice.', 'I filled in the form for that last one. In triplicate.'],
      shy: ['{n}. The boss wants to know what’s in your boxes.', 'I’ve started wearing the back brace. Because of you.'],
      stung: ['Last time was an accident. I’ve got the report here.'],
      twin: ['That big guy of yours. Same boots. Strange.'],
      scored: ['Loaded.', 'Signed, sealed, stacked.', 'Right way up, too.'],
      mine: ['Watch your heads.', 'I don’t get many of those. Somebody take a picture.'],
      conceded: ['Dropped one. Get the forklift.', 'That’s coming out of somebody’s paycheck.', 'Fair enough. Good lift.'],
      up: ['Somebody call them a tug.', 'We could do this at low tide.'],
      down: ['She’s not sunk. She’s parked.', 'Slow start. We’re a slow crew.'],
      late: ['Last container. Careful with it.', 'Whistle blows in a minute. Let’s move it.'],
      won: ['That’s the shift. Watch your step.', 'Good work. Ice that shoulder.', 'All accounted for. Except you guys.'],
      lost: ['Well lifted. I mean that.', 'I’ll be sore tomorrow. You too, I hope.', 'Put that one on my tab.'],
      crushed: ['Write it off. The whole ship.', 'Never seen that much cargo go the wrong way.'],
    },
  },
  // Vapor: says as little as he can get away with
  ghosts: {
    pitch: 0.95,
    loud: 0.45,
    says: {
      meet: ['You looked right at me. You didn’t see me.', 'Cold in here, isn’t it.'],
      any: ['Count us. Go on. Count again.', 'Did you leave that door open?', 'Don’t look behind you.'],
      own: ['{n} times. You still don’t know where I was.', '{n}. Try it with the lights on.'],
      rubs: ['Still hearing that net move?', 'You felt it. Then it was over.'],
      sore: ['I let you see me. Once.', 'That wasn’t us last time. That was the wind.'],
      shy: ['{n}. How do you keep finding me?', 'You’re supposed to be scared.'],
      stung: ['We don’t remember last time. Handy, being a ghost.'],
      twin: ['You have my double. Or I have yours.'],
      scored: ['Boo.', 'The net moved. Did you see who?', 'Gone already.'],
      mine: ['I was behind you the whole time.', 'Shhh.'],
      conceded: ['Hm. You saw that one.', 'Somebody left a light on.', 'That went right through me.'],
      up: ['It’s quiet. I like it quiet.', 'You can leave. Nobody will see.'],
      down: ['Dead? Everybody says that.', 'We’ve come back from worse.'],
      late: ['This is the hour we like.', 'Listen. That’s your heart, not mine.'],
      won: ['We were never here.', 'Sleep well.', 'Tell them what you saw. They won’t believe you.'],
      lost: ['You got a good look. Don’t get used to it.', 'Fine. You can haunt the place tonight.', '...Boo?'],
      crushed: ['I’d like to vanish now.', 'Exorcised. By you guys.'],
    },
  },
  // Furnace: THIS IS HIS INDOOR VOICE
  bulls: {
    pitch: 0.8,
    loud: 1.5,
    says: {
      meet: ['WELCOME TO THE BOILER ROOM! TAKE YOUR COAT OFF!', 'YOU LOOK COLD! WE CAN FIX THAT!'],
      any: ['I’M NOT SHOUTING! THIS IS HOW I TALK!', 'FEEL THAT? THAT’S ME! I’M THE HEATER!', 'I HAD NINE EGGS! LET’S GO!'],
      own: ['{n} IN A ROW! YOU’RE WELL DONE!', 'THAT’S {n}! SOMEBODY OPEN A WINDOW!'],
      rubs: ['YOU CAME BACK! I LOVE THAT! BAD IDEA!', 'STILL SMOKING FROM LAST TIME!'],
      sore: ['THAT WAS THE PILOT LIGHT! THIS IS THE FIRE!', 'I’VE BEEN ANGRY SINCE YOU LEFT!'],
      shy: ['{n}! I’M NOT EVEN SHOUTING! THIS IS MY SAD VOICE!', 'WHAT DO YOU WANT, A MEDAL? FINE! NICE MEDAL!'],
      stung: ['WE DO NOT! TALK ABOUT! LAST TIME!'],
      twin: ['HE LOOKS LIKE ME! BUT ON YOUR SIDE! I HATE IT!'],
      scored: ['HOT! HOT! HOT!', 'MORE COAL!', 'DID YOU HEAR THAT? I DIDN’T! I’M DEAF!'],
      mine: ['THAT WAS ME! I DID THAT!', 'TOO HOT TO SAVE!'],
      conceded: ['WHO TURNED IT DOWN?', 'OH, THAT’S HOW IT IS!', 'GOOD SHOT! I HATE IT!'],
      up: ['FEET UP, BOYS! IT’S COOKED!', 'ANYBODY SMELL TOAST?'],
      down: ['PRESSURE’S BUILDING! THAT’S GOOD! THAT’S HOW BOILERS WORK!', 'I’M NOT WORRIED! THIS IS MY NORMAL FACE!'],
      late: ['NEEDLE’S IN THE RED!', 'SHE’S GOING TO BLOW!'],
      won: ['GOOD GAME! DRINK SOME WATER!', 'HUG? NO? SUIT YOURSELF!', 'THAT’S WHAT NINE EGGS GETS YOU!'],
      lost: ['AAARGH! GOOD GAME! AAARGH!', 'I NEED TO LIE DOWN ON SOMETHING COLD!', 'YOU’RE ALRIGHT! I HATE YOU!'],
      crushed: ['...somebody turned the gas off.', 'I HAVE NO SHOUTING LEFT!'],
    },
  },
  // Fang: the best shot in the city, ask him
  vipers: {
    pitch: 1.02,
    loud: 0.8,
    says: {
      meet: ['Pick a corner. I already have.', 'Stand anywhere you like. It won’t matter.'],
      any: ['I moisturized for this.', 'Tell your goalie I said hello.', 'I only take pretty ones.'],
      own: ['{n} straight. Same corner, too.', '{n}. I’d say I’m bored, but look at me.'],
      rubs: ['You ducked last time. Cute.', 'Did you fix that top corner? No?'],
      sore: ['The sun was in my eyes. At night. It happens.', 'I missed twice last time. I count everything.'],
      shy: ['{n}. What are you feeding that goalie?', 'New tape, new stick, new routine. All because of you.'],
      stung: ['I burned that jersey.'],
      twin: ['You found one with my face. Good taste.'],
      scored: ['You blinked.', 'Far side. Obviously.', 'Did he even move?'],
      mine: ['Get the ball out for me, would you.', 'That corner has my name on it.'],
      conceded: ['Lucky. Ugly. Lucky.', 'Even a stopped clock finds the corner.', 'Hm. That was almost nice.'],
      up: ['I’m doing this left-handed. I’m right-handed.', 'Tell your goalie it’s not his fault. It is, but tell him.'],
      down: ['One bite at a time.', 'I only need one look. Then five more.'],
      late: ['Give me six inches of net.', 'Now I’m awake.'],
      won: ['Pretty, wasn’t it.', 'You were a lovely target.', 'Keep the ball. Say I signed it.'],
      lost: ['You outshot me. Never repeat that.', 'I’ll be at the wall till sunrise.', 'Shed the skin. Start again.'],
      crushed: ['I want that one erased.', 'Nobody got pictures of that. Nobody.'],
    },
  },
  // Third Rail: nine hours into a ten-hour shift
  shift: {
    pitch: 0.86,
    loud: 0.75,
    says: {
      meet: ['It’s midnight and I’ve done nine hours. Let’s go.', 'You’re the eleven-fifty? You’re late.'],
      any: ['This coffee’s older than you.', 'I get paid by the hour. Take your time.', 'Did anybody bring food? Nobody? Fine.'],
      own: ['{n} runs without a delay.', '{n}. I could do this asleep. I might have.'],
      rubs: ['Same time, same result, same cold coffee.', 'Back on nights? Coffee’s over there.'],
      sore: ['You derailed us. They had to call the engineers.', 'I put in for a rematch. It came back stamped.'],
      shy: ['{n}. I’d like to speak to your manager.', 'I’m going to need a longer break.'],
      stung: ['The whole line was down last time.'],
      twin: ['Is that my relief? He’s early.'],
      scored: ['Watch the gap.', 'On time. For once.', 'Clocked in.'],
      mine: ['Never touch the third rail.', 'That’s overtime. I’ll be billing for it.'],
      conceded: ['Signal problems.', 'Noted. It goes in the log.', 'That woke me up. You shouldn’t have.'],
      up: ['I’m taking my break early.', 'This is your last stop.'],
      down: ['Delays are expected. We always get there.', 'Long shift. Hours to go.'],
      late: ['Last train. Are you on it?', 'Nobody clocks out early.'],
      won: ['That’s it for me. Night.', 'Clocking out. Get the lights.', 'Seven hours till I do it again.'],
      lost: ['Fine. I get paid either way.', 'Good game. I’m going to bed.', 'You earned a coffee. One coffee.'],
      crushed: ['I’m calling in sick tomorrow.', 'Twenty years on nights. Never seen that.'],
    },
  },
  // Skyline: has people
  kings: {
    pitch: 1.18,
    loud: 0.95,
    says: {
      meet: ['Smile. You’re about to be in my highlights.', 'These shoes cost more than your floor. Don’t scuff them.'],
      any: ['Who’s filming? Somebody’s filming, right?', 'It’s windy up here. My hair’s fine, though.', 'I’ll keep it quick. I’ve got a dinner.'],
      own: ['{n} straight. I’m having it engraved.', '{n}. My jeweler’s running out of room.'],
      rubs: ['My people said you’d be back. I have people.', 'Last time did big numbers. You’re in the background.'],
      sore: ['We don’t post losses up here.', 'I gave you one. I’m generous. Look it up.'],
      shy: ['{n}. Want to join us? Asking for a friend.', 'I took your poster down. I mean, what poster?'],
      stung: ['That was my stunt double.'],
      twin: ['You signed a lookalike? They all want to be me.'],
      scored: ['Put that on the big screen.', 'You all look so small from up here.', 'Tell me we got that on camera.'],
      mine: ['Skyline! It’s in lights! Look it up!', 'That’s my signature. That’ll cost you.'],
      conceded: ['Cute. Do it again in better shoes.', 'Keep the ball. I have a gold one.', 'We’ll cut that bit out.'],
      up: ['Somebody show these people the elevator.', 'Is this the warm-up? Nobody said.'],
      down: ['Every good story needs this part.', 'The comeback’s going to look unreal.'],
      late: ['Cue the music. No, MY music.', 'This is the one they put on the poster.'],
      won: ['Autographs on the left.', 'Same penthouse next week?', 'You were great in it. Really.'],
      lost: ['Enjoy the view. You’re only visiting.', 'Fine. You can have the good table.', 'Nobody films the credits.'],
      crushed: ['We’re rebranding.', 'I’m deleting my account.'],
    },
  },
  // Pops: invented half of it, denies the other half
  barn: {
    pitch: 0.74,
    loud: 0.85,
    says: {
      meet: ['I’ve got socks older than you.', 'In my day the net was a gate and the ball was a potato.'],
      any: ['Watch the step. It’s got a few of you.', 'My knee says rain. My knee’s never wrong.', 'I’ve forgotten more than you know. Mostly names.'],
      own: ['{n} straight. And me with this knee.', '{n}. I’d go slower, but there isn’t a slower.'],
      rubs: ['Back again? I admire that. I don’t recommend it.', 'Still limping? That was an old one, that trick.'],
      sore: ['I’ve been losing since before you were born. I’m over it. I’m not.', 'You showed me something. My turn.'],
      shy: ['{n}. They’ll hang you in the rafters at this rate.', 'Somebody taught you right. It wasn’t me.'],
      stung: ['My memory’s going. What was the score? Don’t tell me.'],
      twin: ['That fella of yours looks familiar. Handsome.'],
      scored: ['Old dog. Old trick.', 'The ref didn’t see it. He never does.', 'That’s how we did it in the barn.'],
      mine: ['Still one or two in the legs.', 'Write the date down. I’ll want to remember.'],
      conceded: ['Well, I’ll be.', 'Somebody wake the goalie.', 'Now that’s a goal.'],
      up: ['Take a knee. I have to, you may as well.', 'We used to stop at ten. Manners.'],
      down: ['I’ve been down worse. In the snow. Uphill.', 'Patience. I’ve got nowhere to be.'],
      late: ['Now we find out who ate their greens.', 'This is the part I live for.'],
      won: ['Good effort. Soup’s on.', 'Experience. You’ll get some one day.', 'Go easy on yourselves. We’re very good.'],
      lost: ['Passing the torch, are we? I want it back.', 'That was a pleasure. Don’t tell the boys.', 'You’ve got it. Whatever it is, you’ve got it.'],
      crushed: ['Put me out to pasture.', 'Haven’t been beat like that since we played by lantern.'],
    },
  },
  // The Ledger: keeps the book, and you're in it
  synd: {
    pitch: 0.78,
    loud: 0.7,
    says: {
      meet: ['You’re not in the book. You will be.', 'Everybody owes somebody.'],
      any: ['We’ve priced this in.', 'You have something of ours. The city.', 'Do sit down. Oh. You’re playing. How sweet.'],
      own: ['{n} payments. All on time. Thank you.', 'That’s {n}. The interest is the painful part.'],
      rubs: ['You’re behind. We should discuss terms.', 'I remember the exact figure.'],
      sore: ['There’s an error in the book. Tonight we correct it.', 'You made a withdrawal. It was noticed.'],
      shy: ['{n}. We may have to write you off.', 'I’ve had to buy a second pen. A red one.'],
      stung: ['That page has been removed.'],
      twin: ['You have a man on your books who’s on mine.'],
      scored: ['Entered.', 'As forecast.', 'Paid in full.'],
      mine: ['I sign my own work.', 'One. And carry it.'],
      conceded: ['Noted.', 'That goes on your bill.', 'A rounding error.'],
      up: ['The account is closed.', 'You can stop now. We’ll take what’s left.'],
      down: ['We collect at the end. We always collect.', 'This is a loan. Enjoy it.'],
      late: ['Time to settle up.', 'The last line is the only line.'],
      won: ['A pleasure doing business.', 'Balanced.', 'See you next month. And the one after.'],
      lost: ['...I’ll need to check that figure.', 'Undefeated. Past tense. Interesting.', 'Keep the receipt.'],
      crushed: ['The word is bankrupt.', 'Burn the book.'],
    },
  },
};

/** How it's gone between you: meetings, the margin last time (yours), and how many on the trot (yours +, theirs −). */
export interface Book {
  k?: number;
  m?: number;
  r?: number;
}

/** Whoever does the talking for a crew: the one with the nickname. */
export const mouthOf = (t: TeamDef) => {
  const i = t.roster.findIndex((p) => p.name.includes('"'));
  return i >= 0 && i < 5 ? i : 0;
};
export const talks = (id: string) => !!VOICES[id];

/** What sort of mood he turns up in. Every other time it's just whatever's on his mind. */
export function moodOf(b: Book | undefined): When {
  const k = b?.k || 0;
  if (!b || !k) return 'meet';
  const r = b.r || 0;
  if (r <= -3) return 'own';
  if (r >= 3) return 'shy';
  if ((b.m || 0) >= 5) return 'stung';
  if (k % 3 === 2) return 'any';
  return r < 0 ? 'rubs' : 'sore';
}

const COUNT = 'none one two three four five six seven eight nine ten eleven twelve'.split(' ');
/** A line of his. `i` steps through the ones he has for the occasion. */
export function line(id: string, w: When, i: number, n = 0): string {
  const l = VOICES[id]?.says[w];
  if (!l?.length) return '';
  const s = l[((i % l.length) + l.length) % l.length];
  const word = COUNT[Math.abs(n)] || String(Math.abs(n));
  const loud = !/[a-z]{2}/.test(s.replace('{n}', ''));
  return s.replace(/\{n\}/g, (_, at: number) => (loud ? word.toUpperCase() : /(^|[.!?] )$/.test(s.slice(0, at)) ? word[0].toUpperCase() + word.slice(1) : word));
}
/** What he says before a game. `twin`: you've signed him, and yet here he is. */
export const hello = (id: string, b: Book | undefined, twin = false) => line(id, twin && (b?.k || 0) % 3 !== 2 ? 'twin' : moodOf(b), b?.k || 0, b?.r || 0);
/** And after one: `m` is your margin. */
export const parting = (id: string, m: number, b: Book | undefined) => line(id, m < 0 ? 'won' : m >= 5 ? 'crushed' : 'lost', b?.k || 0);

/** During a game: when he pipes up, and not too often. */
export class Mouth {
  private at = -99;
  private n = 0;
  private i: Partial<Record<When, number>> = {};
  private did = new Set<When>();
  constructor(
    readonly id: string,
    private seed: number,
    private rnd: () => number = Math.random,
    private max = 6,
  ) {}

  /** Something's happened. A line if he's got one for it, or nothing. */
  hear(e: 'goal' | 'quarter', o: { t: number; us: number; them: number; team?: number; him?: boolean; q: number }): string {
    if (this.n >= this.max) return '';
    const d = o.us - o.them;
    let w: When | '' = '';
    let sure = false;
    if (e === 'quarter') {
      if (o.q === 4 && Math.abs(d) <= 1) [w, sure] = ['late', true];
    } else if (o.team === 1) {
      if (o.him) [w, sure] = ['mine', true];
      else if (d <= -3 && !this.did.has('up')) [w, sure] = ['up', true];
      else w = 'scored';
    } else if (d >= 3 && !this.did.has('down')) [w, sure] = ['down', true];
    else w = 'conceded';
    if (!w) return '';
    const gap = o.t - this.at;
    if (gap < (sure ? 9 : 24) || (!sure && this.rnd() > 0.6)) return '';
    this.at = o.t;
    this.n++;
    this.did.add(w);
    const i = (this.i[w] = (this.i[w] ?? this.seed - 1) + 1);
    return line(this.id, w, i);
  }
}
