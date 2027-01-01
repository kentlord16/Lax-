# App Store kit

Everything a listing needs that can be made from this repo, and what still needs a person.

## What's here

| File | What |
|---|---|
| `store/appstore-1024.png` | The icon, 1024 x 1024, no transparency (Apple rounds the corners). Made by `tools/blender/icon.py` + `icon_pack.py`, which also write the web icons in `public/` |
| `store/shot-1.jpg` ... `shot-10.jpg` | Screenshots, 2796 x 1290 (6.7 and 6.9 inch iPhones, landscape), in the order they go up: ten is the most Apple takes. Google Play takes eight, so leave out 4 and 8 there. Made by `scripts/store-shots.cjs` |
| `store/pad-1.jpg` ... `pad-10.jpg` | The same ten at 2752 x 2064 for a 13 inch iPad (Apple wants these if the app runs on iPads) |
| `store/play-1024x500.jpg` | Google Play's banner (their "feature graphic"): the first picture's dive with the name on it, clear of the middle because that's where the play button goes once there's a video |
| `store/splash-2732.png` | What an iPhone shows while the game's getting up. Made by `scripts/store-splash.cjs` |
| the film | The app preview: 28.75 seconds, 1920 x 886, 30 frames a second, with sound. It isn't kept here (about 35 MB): `scripts/trailer.cjs` makes it from the running game |

Re-make the pictures and the film whenever the look changes: old screenshots are a common reason for rejection. They're taken with
no month's decorations up, so they're right in any of them.

```bash
npx vite --port 5173                                # leave this running
node scripts/store-shots.cjs all store              # the ten pictures, about a minute each
node scripts/store-shots.cjs all store pad          # and for the iPad
node scripts/store-shots.cjs play store play        # and the banner
node scripts/trailer.cjs shoot all film             # the film, a frame at a time: half an hour or so
node scripts/trailer.cjs cut film preview.mp4       # put together, with the sound (needs ffmpeg)
node scripts/store-badges.cjs badges                # the stickers, for Game Center and Play Games: see further down
```

**Putting the film up**: App Store Connect takes it as it is under the 6.9 inch (or 6.7) screenshots. It plays by itself in a
search with the sound off, which is why the best three seconds come first and the captions do the talking. Pick the poster
frame yourself: 1 second in (HIT.) is the one to beat. Google Play wants a YouTube link instead; for a 16:9 one, shoot it again
with `W=960 H=540` in front.

## Listing copy

**Name** (30 max): Concrete Lax: Box Lacrosse

**Subtitle** (30 max): Street sports with no brakes

**Promotional text** (170 max; can be changed any time without a new version): Win and you keep the floor. Lose and somebody
else has next. New: be one man, get graded on every play, and pick up when another crew calls.

**Keywords** (100 max): `lacrosse,lax,street,arcade,sports,hockey,goal,crew,pickup,league,shootout,3v3,offline,draft,indoor`
(the words in the name and subtitle count already, so there's no need to spend these on them)

**Description**

> Five runners, one goalie, boards all the way around. Concrete Lax is street box lacrosse: fast, loud and a
> little mean.
>
> PICK IT UP IN A MINUTE. Six quick drills teach you by playing. One thumb moves, the other shoots, passes,
> dodges and hits. Then make your man: your face, your number, your name on the back.
>
> SIXTY SECONDS. GO. Rapid Fire throws you one chance after another, and goals in a row are worth up to five times
> as much. Everybody gets the same sixty today, and your friends can take a shot at yours.
>
> TAKE HIS MASK. Every goalie wears one of his own: a rat with ears, a bull with horns, a crown. Put four straight past him and
> it comes off, and it's yours to wear.
>
> KEEP IT OUT. In Barrage you're the one in net, looking out through the back of the cage at five of them with a ball each. Be on
> the ring when it closes. Three bottles on the crossbar, one thumb, and it only gets later.
>
> THREE NEW ONES EVERY DAY. A sixty, a barrage, and a goalie to figure out: six bottles on his net, six shots to lay out for him and
> six tries to find his habits. The same for everybody, and all three's a stamp on your card.
>
> A FRIEND IN NET. Lay six shots out and send them the link. They get in net, stop what they can and send six back, whenever they
> like. First to three. Loser owes.
>
> PASS THE PHONE. Two to six of you, one phone, and exactly the same shots for everybody. Best score takes it. Last place owes.
>
> WIN AND STAY ON. First to five goals. Win and you keep the floor and draft a perk: a heavier shot, a goalie on
> a hot streak, long shots worth two. Carry two that go together and you make a third: sixteen mixes to find. Every fifth
> game a king shows up. One loss ends it.
>
> STAY OUT LATE. Beat the king and it's 10 PM. Then midnight. Then 1 AM, when they bring their own rules. The light goes, the
> crews get meaner and the money gets better, all the way to sunrise. Nobody holds the floor till morning. Do they?
>
> TAKE THE CITY. Ten crews on ten blocks, from a chain-link lot to a neon rooftop. Beat them on their own floor, take the
> block and one of their men with you, and hold on to it when they come back for it.
>
> YOUR PHONE'S RINGING. A crew's a man short tonight and they want you. Wear their colors, run just your own man, and earn a
> grade. Show up enough and they'll give you their hat and lend you their captain.
>
> LEAVE YOUR FEET. Dive over the crease, finish an alley-oop, sit a man down with a dodge, put one behind your back. String
> moves together, build GRIT and turn it loose. Twenty moves in the Playbook, each one shown live and then it's your turn.
>
> REAL WEATHER. Rain, snow, fog, wind and thunderstorms, changing every few hours, the same for everybody.
>
> A NEW LOOK EVERY MONTH. Lights go up, floors ice over, somebody leaves a giant duck in the corner. Hit people hard enough and
> presents fall out of them. Every month has its own ball, its own trail and a hat you’ll be asked about, and you earn them by playing.
>
> TEN CREWS, ALL TALK. Every captain's got something to say, and he remembers how it went last time.
>
> And there's more: a weekly league with playoffs for a title belt, a knockout cup, clutch moments, a block party with new silly rules every
> night, dares from the stands, 3 on 3, shootouts, your goals as videos to send to your friends, and online games by a
> four-letter code. Most of it plays with no signal at all.
>
> Paid for by ads. Nothing to buy, and nothing that sells you a win.

## Events: one a month, already made

Both stores put what's on in a game on a card of its own: in search, on the game's page, and on the front page if they like it. The game
has a new one on the first of every month without anybody touching it (`src/season.ts`), so all that's needed is the card. On the App
Store it's *In-App Events*: badge **New Season**, from the 1st to the last day (31 days is the most they allow), published up to 14 days
before, link `concretelax://pass`. Google Play calls it *Promotional content*: the short line is the tagline, and it wants sending in
at least 14 days ahead to be thought about for the front page.

| Month | Name (30 max) | Short (50 max) | Long (120 max) |
|---|---|---|---|
| January | Deep Freeze | Ice on the ropes. Mittens all over the floor. | Every floor has iced over. Knock the mittens out of people, grab them, and earn the earflaps before the thaw. |
| February | Heartbreakers | Flowers for nobody. Goals for everybody. | Hit them hard enough and candy hearts fall out. Scoop them up and earn a halo you haven’t deserved. |
| March | Lucky Ones | Knock the luck right out of them. | Clovers underfoot, a pot of gold in every corner, and lucky coins for whoever gets to them first. |
| April | All Fools | There’s a giant duck. Nobody will say why. | Bubbles in the air, googly eyes on the ball, and small ducks knocked loose with every big hit. |
| May | In Bloom | Something’s growing through the concrete. | Petals on every floor and flowers falling out of the toughest people in the city. Go and pick some. |
| June | School’s Out | That’s everybody’s homework, coming down. | Paper all over the floor, water balloons in everybody’s pockets, and a graduation cap to earn. |
| July | Big Bang | Stand back. No, further than that. | Lights around the glass, rockets in every corner, and firecrackers knocked loose with every big hit. |
| August | Dog Days | Too hot to run. Everybody’s running. | Ice pops all over the floor and a dropped cone for a hat. It’s the hottest month on the block. |
| September | First Bell | Class is in. Bring a pencil and a stick. | Paper planes over every floor, apples falling out of people, and a pencil to wear if you earn it. |
| October | Trick Shots | Half of these aren’t masks. | Bats in the air, a pumpkin in every corner, and candy that falls out when you hit somebody hard enough. |
| November | All Gravy | There’s always seconds. There’s often thirds. | Leaves on every floor, drumsticks for whoever gets to them first, and a hat that’s still warm. |
| December | Lit Up | Every light on the block, and most of next door’s. | A tree in every corner, presents knocked out of people, and antlers that light up if you earn them. |

**The pictures**: `node scripts/store-shots.cjs event store/events oct` makes a month's two (1920 x 1080 for the card, 1080 x 1920 for the page
behind it) and a square one for Google. No words on them: neither store wants any.

## Before submitting (needs a person)

1. **The accounts**: an Apple Developer account (yearly) and a Google Play one (once). The apps themselves are made by the *Phone builds*
   run on GitHub: README "Phone builds" says how, and which keys to give it so that it can hand them in. These are in them already:

   | Plugin | What it does here |
   |---|---|
   | `app` | the phone's BACK button: `src/ui/back.ts` |
   | `haptics` | the buzz in the hand (iPhones ignore the web's vibrate call): `src/game/haptics.ts` |
   | `share`, `filesystem` | the phone's own way of sending things, clips and pictures included: `src/share.ts` |
   | `local-notifications` | "the drop's in" and "your streak's on the line": one a day at most, never at night, and only after they've said yes in the game. What gets sent and when: `src/nudge.ts` |
   | `preferences` | a copy of the save where the phone's own backup picks it up: `src/keep.ts` |
   | `splash-screen` | the launch picture stays up till the title's there |
   | `in-app-review` | the phone's five stars, asked for after a good win and rarely: `src/rate.ts` |
   | `game-center` | friends' scores, and the stickers as achievements: see "Friends' scores" below |
2. **Ads in the app** need AdMob rather than the web ads: see the end of ADS.md. That also means an honest App Privacy form (the
   tracking question and the consent form are asked by the game).
3. **Privacy policy URL**: required, ads or not. There's a draft at `public/privacy.html`, which goes up with the
   site (`.../Lax-/privacy.html`). It describes what the code does today. Read it through before you use it, and
   change it if you add AdMob, analytics or a server of your own.
4. **Age rating**: answer the questionnaire for cartoon violence (hits, a first-person scrap) and for side
   bets made with in-game cash that can't be bought or cashed out. Side bets can raise the rating as simulated
   gambling; dropping them from the app build is the simple way to avoid that.
5. **Play it on real phones**, an old one included. Frame rate has only been checked in a software renderer;
   the game steps its own picture quality down when it runs slow.
6. **Name check**: search the store and trademarks for "Concrete Lax" first.
7. **Tablets**: everything's drawn bigger on them (`src/fit.ts`), by way of the page's viewport tag. Both projects are set up to go by it.

## Friends' scores (Game Center and Play Games)

Worth doing. The Games app that comes with every iPhone puts games with Game Center up front, tells people when a friend beats
their score, and lets them challenge each other on any scoreboard. The game does its half already (`src/boards.ts`,
`src/ui/boards.ts`, `src/shell.ts`): it signs in as it opens, puts up anything new and shows a FRIENDS button on Rapid Fire,
Barrage, Six Down, Winner Stays and the stickers. In a browser, or without the plugin, none of that's there.

| Scoreboard's id | Call it | Starts again |
|---|---|---|
| `rapid_today` | Rapid Fire: today's sixty | every day |
| `rapid_best` | Rapid Fire: best ever | never |
| `barrage_today` | Barrage: today's shots | every day |
| `barrage_best` | Barrage: best ever | never |
| `six_best` | Six Down: goalies in a row | never |
| `stay_today` | Winner Stays: today's run | every day |
| `stay_best` | Winner Stays: longest run | never |
| `rep` | REP | never |

All eight are whole numbers, the biggest on top. For the three daily ones pick a recurring one, a day long, starting at midnight where most
of your players live. The stickers, all fifty-eight, are achievements called `sticker_<id>`: `scripts/store-badges.cjs` writes out
the pictures (1024 x 1024) and `list.csv` with what to call them and how many points each (995 of the
1,000 there are, so a fifty-ninth means making another worth less).

**iPhone**: `@bavrk/capacitor-game-center` is in the app already (MIT, small and new, so it was read through first; it's what keeps us on
Capacitor 8 until it's caught up with 9), and so is the entitlement. What's left:

1. On developer.apple.com, the app's identifier: tick *Game Center* (sending it to TestFlight with the keys does this by itself).
2. In App Store Connect, the app's *Game Center* page: make the scoreboards and achievements above. The ids can't be changed once
   they're live.
3. On the version you're about to send in, tick *Game Center* and add them to it, or they won't be there.
4. Try it on a phone that's signed in to Game Center. Builds from Xcode and TestFlight keep their scores apart from the real ones.

**Android**: the hooks are there for `@openforge/capacitor-game-connect`, but it's stuck on Capacitor 5. Either bring it up to date or
swap in another one (the calls are all in `src/shell.ts`). Google hands out its own ids: copy them from the Play Console into
`PLAY_IDS` at the same place, one for each id above.
