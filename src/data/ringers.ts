// THE RINGER: what each crew's captain says when they're a man short, when you've been good, when you haven't, and as he
// gets to know you. The same voices as talk.ts, on your side for once. `{foe}` is the man he wants sat on.
import type { AskId } from '../ringer';

export interface RingVoice {
  /** Ringing up. */
  open: string[];
  /** What he wants off you: his three favourites, in his own words. */
  ask: Partial<Record<AskId, string>>;
  /** After: better than he asked for, what he asked for, not quite, and dreadful. */
  rave: string[];
  fine: string[];
  meh: string[];
  bad: string[];
  /** Each time he trusts you that bit more. */
  up: [string, string, string, string];
}

export const RINGERS: Record<string, RingVoice> = {
  rats: {
    open: ['We’re one short. Moe’s grandma says it’s bedtime.', 'You busy? There’s half a sandwich in it for you.', 'One of ours got stuck in a fence. You in?', 'Need a man. Bring your own shoes, we’ve run out.'],
    ask: { lb: 'Anything on the floor is yours. That’s the rule here.', rob: 'Take it from them. Take everything from them.', goal: 'Stick one on the fridge for us.' },
    rave: ['You can have the WHOLE sandwich.', 'I’m telling my grandma about you. All of it.'],
    fine: ['Alright! You eat with us tonight.', 'That’ll do. That’ll more than do.'],
    meh: ['We’ve had worse. We’ve BEEN worse.', 'You get the crusts for that one.'],
    bad: ['My grandma could’ve done that. She’s offered.', 'I gave you the good wall for THIS?'],
    up: ['You can use the wall. The good bit.', 'Here. For your head. It fell off a truck.', 'You’re a rat now. It’s a compliment.', 'Grandma set you a place. She never does that.'],
  },
  dogs: {
    open: ['Somebody’s pulled a hamstring. We need legs.', 'The yard’s one dog short tonight.', 'Can you run? Good. Keep running.', 'We’re a man down and nobody else can keep up.'],
    ask: { rob: 'Get your teeth in it and pull.', lb: 'Ball’s loose? Fetch.', pts: 'Chase everything. The points’ll come.' },
    rave: ['Good boy. GOOD boy.', 'You ran till they cried. I’m so proud.'],
    fine: ['You kept up. Not many keep up.', 'That’s a good run. Same again?'],
    meh: ['You stopped for a breather. I saw it.', 'That was a jog. We run here.'],
    bad: ['I’ve seen parked cars run harder.', 'That’s the pound for you.'],
    up: ['Gate’s open. Come in.', 'Got you something for your head. Don’t chew it.', 'You run with us now. Nobody walks.', 'You ever need me, whistle.'],
  },
  wreck: {
    open: ['Big Al’s back went out. I’ve got his spot here.', 'One down on the night shift. Bring gloves.', 'There’s heavy lifting tonight. You free?', 'I need a body. A live one. You’ll do.'],
    ask: { hit: 'Knock a few over. Gently. No, not gently.', draw: 'Win me the draw. Start heavy.', lb: 'Loose cargo’s yours. All of it.' },
    rave: ['I’d let you drive the big crane for that.', 'I’ve written you a reference. Three pages.'],
    fine: ['Solid. The union’ll hear about it.', 'Well carried.'],
    meh: ['You lifted with your back. We’ll work on it.', 'Half a load’s still a load.'],
    bad: ['I’ll have to fill out a form about that.', 'You dropped it. All of it. In the water.'],
    up: ['You get a locker. It sticks. Kick it.', 'Site rules. Wear it. Suits you.', 'You’re on the schedule. For good.', 'My soup’s your soup. I don’t say that.'],
  },
  ghosts: {
    open: ['One of us has vanished. Properly, this time.', 'You didn’t hear this from me.', 'There’s a gap in the dark. Fill it.', 'Pick up. I know you’re there.'],
    ask: { dish: 'Let it leave your stick before they see it.', rob: 'Take it. Be gone.', goal: 'Make the net move.' },
    rave: ['Nobody saw that but me. It was perfect.', 'They’ll say it’s haunted. It was you.'],
    fine: ['Quiet work. I like quiet work.', 'You disappear well.'],
    meh: ['I could see you. That’s the problem.', 'A bit loud. Next time, less.'],
    bad: ['You were very, very visible.', 'I’d vanish for a while, if I were you.'],
    up: ['I know your footsteps now.', 'Wear this. You’ll be harder to find.', 'You don’t knock anymore. You just appear.', 'If it gets dark, I’ll be there. You won’t see me.'],
  },
  bulls: {
    open: ['WE’RE A MAN DOWN! HE ATE TEN EGGS! NOBODY EATS TEN!', 'CAN YOU HEAR ME? GOOD! WE NEED A MAN!', 'IT’S A HUNDRED DEGREES IN HERE! BRING A TOWEL!', 'ARE YOU BUSY? I DON’T CARE! COME ANYWAY!'],
    ask: { hit: 'HIT EVERYTHING! SAY SORRY LATER!', goal: 'PUT IT IN THE NET! PUT THEM IN THE NET!', draw: 'WIN THE DRAW! SHOUT WHILE YOU DO IT!' },
    rave: ['I’M CRYING! IT’S EVAPORATING!', 'BEST THING I’VE EVER SHOUTED AT!'],
    fine: ['GOOD! I’M HAPPY! THIS IS WHAT IT SOUNDS LIKE!', 'HAVE AN EGG! HAVE TWO!'],
    meh: ['LUKEWARM! THAT’S THE WORST KIND OF WARM!', 'MORE COAL NEXT TIME!'],
    bad: ['...I’m not even going to shout.', 'WHO LET THE COLD IN? YOU DID!'],
    up: ['YOU CAN STAND NEXT TO THE BOILER!', 'FOR YOUR HEAD! IT’S ONLY A BIT HOT!', 'YOU’RE A BULL! THAT’S A FACT! I SHOUTED IT!', 'ANYTIME! ANYWHERE! I’M ALREADY SHOUTING!'],
  },
  vipers: {
    open: ['Our left side hurt his wrist. Waving, apparently.', 'I need somebody who can shoot. You’ll have to do.', 'You’re free tonight. That wasn’t a question.', 'I’m a man short and I refuse to run more.'],
    ask: { goal: 'Corners only. I’ll know.', pts: 'Goals, assists, whatever. Make it pretty.', dish: 'Find me. I’m the good-looking one.' },
    rave: ['Almost as good as me. Almost.', 'I’d have that one framed.'],
    fine: ['Acceptable. From me that’s a love letter.', 'Tidy. I like tidy.'],
    meh: ['It had a corner missing.', '“Good enough” isn’t a color I wear.'],
    bad: ['I had to look away. I never look away.', 'We won’t be keeping the tape.'],
    up: ['I’ve learned your name. Don’t make a fuss.', 'Wear this. Tilt it. No, the other way.', 'You shoot with us now. Stand up straight.', 'I’ll shoot for you. It’ll be beautiful.'],
  },
  shift: {
    open: ['Somebody’s called in sick. Somebody always does.', 'It’s a double shift. I’m sorry. I’m not.', 'You up? Of course you’re up. Come in.', 'Line’s a man down. There’s coffee. It’s old.'],
    ask: { shut: '{foe}. Follow him home if you have to.', draw: 'Clock in first. Win the draw.', rob: 'Check tickets. Nobody rides free.' },
    rave: ['That’s going up on the staff board.', 'First time I’ve been awake all week.'],
    fine: ['On time, job done, no complaints.', 'I’ll sign your sheet.'],
    meh: ['You clocked in. That’s about it.', 'Slow service on all lines.'],
    bad: ['I’ve seen shuttle buses do better.', 'I’m putting you on mornings.'],
    up: ['There’s a mug with your name on it. It’s chipped.', 'For the tunnels. Don’t shine it at me.', 'You’re on the schedule. Welcome to never sleeping.', 'Call me anytime. I’m up. I’m always up.'],
  },
  kings: {
    open: ['My co-star’s got a thing. I need a new one.', 'Good news. You’re in the show tonight.', 'We’re one short and the cameras are booked.', 'How do you feel about being near me?'],
    ask: { star: 'Get ME one. Make it look like my idea.', dish: 'You pass, somebody screams. Simple.', pts: 'Be great. Just not greater than me.' },
    rave: ['So good I nearly got jealous.', 'They put YOUR name up there. I had a word.'],
    fine: ['You’re in the group photo. Near the middle.', 'Lovely. You film well.'],
    meh: ['We’ll fix it in the edit.', 'You blinked through most of it.'],
    bad: ['I’ve told people that was somebody else.', 'That’s not going online. None of it.'],
    up: ['You get a wristband. It opens one door.', 'That’s real gold. It’s gold-colored. It’s gold.', 'You’re on the list. THE list.', 'You call, I come. With lighting.'],
  },
  barn: {
    open: ['Earl’s gone in for his hip. Both of them.', 'We need young legs. Any legs, really.', 'I’d call somebody else but I lost the book.', 'Is this thing on? Hello? We need a man.'],
    ask: { draw: 'Win the draw. The old way. Cheat a bit.', hit: 'Lean on a few of them. Politely.', shut: 'Sit on {foe} all night. I used to do it for a living.' },
    rave: ['Ten years ago I’d have been nearly that good.', 'That one’s going up in the rafters.'],
    fine: ['There it is. That’s how it’s done.', 'You’ll do. High praise. Ask anybody living.'],
    meh: ['I dozed off. What did I miss? Not much?', 'In my day we called that a warm-up.'],
    bad: ['I’ve seen better from the barn door.', 'Put some coffee on. We won’t discuss it.'],
    up: ['Take a seat. Not that one. That’s Earl’s.', 'My old hat. It’s got luck in it. And hay.', 'We’re hanging your number. Down low, though.', 'Whistle and I’ll come. Slowly. But I’ll come.'],
  },
  synd: {
    open: ['We have a vacancy. Briefly.', 'You’ve been recommended. And watched.', 'A place has come up. He won’t be needing it.', 'Tonight you work for us. Congratulations.'],
    ask: { shut: '{foe} does not score. That’s the arrangement.', goal: 'Goals. Itemized.', pts: 'We expect a return on this.' },
    rave: ['Above forecast. I’ve underlined it.', 'I’ve had to open a new column for you.'],
    fine: ['The terms were met.', 'Paid. Promptly.'],
    meh: ['Below estimate. I’ve made a note.', 'There’ll be a deduction.'],
    bad: ['We’ll be in touch. Hope that we’re not.', 'This conversation never happened. Nor did that game.'],
    up: ['You have an account with us now.', 'Dress properly. It’s on the house. Nothing’s on the house.', 'You’re in the book. In ink.', 'I owe you one. I’ve never owed anybody.'],
  },
};
