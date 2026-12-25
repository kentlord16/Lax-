# Concrete Lax

Gritty arcade **box lacrosse** for phones. Five runners and a goalie a side, boards all the way round,
chain-link and graffiti instead of luxury boxes. Built to play like the old street-sports games: fast,
loud, and a little mean.

**Ways to play**

- **Winner Stays On**: first to five. Win and you keep the floor and draft one of three perks; every fifth
  game is a king; the first loss ends the run (one buy-back). A **daily run** deals everyone the same crews
  and perks, one go a day
- **Rapid Fire**: sixty seconds, one chance after another. Goals on the trot are worth up to five times as much.
  Today's sixty is the same for everybody, and a link sends a friend the one you've just played
- **Street Circuit**: ten blocks of a city map, one crew on each. Beat them on their own floor, take the block
  and one of their men with you; three stars to win on every block, a cut of the takings every day, and a crew
  that wants theirs back every night
- **The Ringer**: your phone rings. A crew's a man short and wants you for the night: their colours, just you, and three stars to
  earn. Do right by them and they'll give you their hat, then lend you their captain, then never forget it
- **Block Party**: two daft house rules a night (moon boots, a beach ball, enormous heads...), the same for everyone
- **Quick Game** against the CPU on four difficulties (Rookie, Pro, All-Star, Legend): league rules, street
  rules, **3 ON 3** (three runners a side, gold balls worth two) or a **SHOOTOUT** (penalty shots in turn,
  five each, then sudden death)
- **League**: a weekly table with promotion, matchday side bets and a REP ladder, and playoffs for a title belt: the top
  four go through, and the winner's captain wears it into the next week, till somebody takes it off him
- **Street Cup**: an eight-crew knockout at four levels. Three wins lifts it. A game level at the horn
  goes straight to a shootout, and the winner of the final hoists the cup on the floor and gets the photo
- **Clutch Moments**: eighteen short, scripted late-game situations (down one with forty seconds left,
  a penalty shot to win it, killing a 5-on-3...), three stars each for how you pull them off

They don't all shout at once: somebody new gets a run, a quick game, his crew and his friends, and the rest opens up one
at a time over the first nine games.

**The whole crew, or just you**: run all five the way you'd expect, or be your own captain and nobody else. Get open, call for it, do
your bit at the other end, and watch your grade move with everything you do.

**Getting into it**

- **Learn by playing**: the first launch is six short live drills, then you make yourself, then a real run
- **The Playbook**: twenty moves, each shown live on the floor with the thumbs beside it, then it's your go. After a
  game the coach picks out one thing to work on and takes you to it
- **You**: your face, hair, hat, shades, name, number and how you play. You're the captain on every card, with a career and a
  player card of your own
- **My Crew**: rename and recolour your team, create players, level them up by playing, give them signature traits, and
  dress them out of the locker: jerseys, lids, stick heads, balls, trails, goal blasts and celebrations
- **Gear bags** (for the first, fourth and eighth win of the day), the free monthly **Street Pass**, **The Drop** every four hours,
  forty-seven **stickers** and ten crews' hats to earn. All of it by playing: nothing's for sale
- **Your goals as videos**: pick one, pick how it's cut, send it

**On the floor**

- **Weather**: rain, thunderstorms, snow, fog and high wind on every floor without a roof, on a forecast that turns every three
  hours. The rougher it is, the more a win pays
- **Crews with a mouth on them**: every captain has something to say before, during and after, and he remembers how it went last time
- **Dares**: now and then somebody in the stands bets you can't. Do it in time for cash and GRIT
- **Online, phone to phone**: quick match against whoever is looking, or make a room (league rules, 3 ON 3 or
  shootout) and send a friend the four-letter code. You shoot around while you wait: one chance after another, no
  clock. No server needed.
- **Friend challenges**: after any game against the CPU, send a link with that exact game and your
  margin; they play it with their crew and try to beat it
- Dives over the crease, alley-oops, one-on-ones where you pick which way your goalie goes, penalty shots, behind-the-back
  shots, lay-out shot blocks, lob passes over a man in the lane, dodges that sit a man down, wall spins off the boards, power
  plays, fights after a big hit, goal replays and a play of the game, a GRIT meter (save two bars for a RAMPAGE), signature
  traits that light up when they kick in, style chains (string different moves together for a SHOWTIME goal), daily bounties
- The players, the crowds, the scenery and the city are built in Blender from scripts (`tools/blender/`); everything else you see
  and hear is generated in code. There are no art or audio files to license.

## Run it

```bash
npm install
npm run dev        # game at http://localhost:5173
npm run server     # optional lobby server at ws://localhost:8787 (online works phone to phone without it)
npm test           # rules, online snapshot and balance tests
npm run build      # production build in dist/
```

Play in a landscape window. On a computer: `WASD` move, `Shift` sprint, `J` pass / switch,
`K` shoot / check, `L` dodge / hit, `E` grit, `Esc` pause. A gamepad works too.

## Controls on a phone

Left thumb anywhere on the left half is the stick (push to the edge to sprint).
Right thumb has three buttons that change with the situation:

| | With the ball | Without it |
|---|---|---|
| Big button | **SHOOT**: hold to wind up, let go in the green. Stick up/down picks the corner | **CHECK**: poke the ball loose |
| Lower-left | **PASS** to the teammate the stick points at | **SWITCH** to the man nearest the ball |
| Top | **DODGE**: slips checks, leaves lungers standing | **HIT**: body check |

Hold SHOOT while a pass is in the air to quick-stick it, or wait for the ring to close on him and hit SHOOT as it goes green:
that's a SNAP, and it hardly ever misses the net. The same ring in orange means one of theirs is about to let go: get right up to
him, hit CHECK as it goes green and up goes his stick. The panel in the corner says how good a look is and what's wrong with it.
Tap a teammate on the floor to pass straight to him.
Coming in on the crease at a run, SHOOT takes you off your feet: slide to a corner and let go before you land.
The flame button appears when GRIT is full; leave it and a second, red bar fills toward a RAMPAGE.
DODGE with your back to the boards for a wall spin. The buttons can be dragged wherever suits you, or swapped over for a
lefty, in Settings.

## The rules it follows

Box lacrosse as played in the pro indoor game, trimmed for short arcade quarters:
30-second shot clock (reset when a shot hits the goalie or pipe), 8 seconds to clear centre,
over-and-back, a goalie-only crease, face-offs to start quarters and after goals, minor penalties
served in the box with power plays (released on a goal), sudden-death overtime.
**Street rules** turns penalties and over-and-back off.

## Put it on the web (GitHub Pages)

The workflow in `.github/workflows/deploy.yml` builds and publishes on every push.
One-time: repo **Settings → Pages → Source: GitHub Actions**. The game then lives at
`https://<user>.github.io/<repo>/`. On a phone, open it and "Add to Home Screen" for full screen.

## Online play

See [ONLINE.md](ONLINE.md). Short version: it works out of the box, phone to phone (WebRTC through the
free PeerJS broker): quick match and friend rooms. For names, friends lists and a ladder, host
`server/server.mjs` anywhere that runs Node (a Render blueprint is included) and set the address in the
game's Settings or as the `VITE_SERVER_URL` build variable.

## Real sounds

Everything is synthesised by default. To drop in recordings, see [AUDIO.md](AUDIO.md).

## Phone builds (App Store / Play Store)

The web build wraps cleanly with Capacitor:

```bash
npm i @capacitor/core @capacitor/cli @capacitor/android @capacitor/ios
npm i @capacitor/haptics @capacitor/local-notifications @capacitor/preferences @capacitor-community/in-app-review
npm run build
npx cap add android      # and/or: npx cap add ios   (iOS needs a Mac with Xcode)
npx cap sync
npx cap open android
```

Lock the app to landscape in the native project (Android: `android:screenOrientation="sensorLandscape"`
on the activity in `AndroidManifest.xml`; iOS: tick only the two landscape orientations in Xcode).
Tablets, Game Center and Play Games each need a line or two more: see [STORE.md](STORE.md).

Listing copy, icon, screenshots, the preview film and a pre-submission checklist are in [STORE.md](STORE.md).

## Where things are

```
src/sim/      the game itself: pure state + step(), no DOM. Rules, physics, CPU brains.
src/game/     presentation: WebGL and canvas renderers, effects, synth audio, input, match loop, clips, netcode
src/ui/       menus (plain DOM), one screen a file
src/data/     the ten crews, what they text you, looks, gear, celebrations, stickers
src/store.ts  save data and everything that pays
src/*.ts      the rules of each mode, pure and tested: run, rapid, turf (the Circuit), ringer, party, league, cup, clutch, pass,
              drop, bag, level, career, grade, dares, trophies, moves (the Playbook), coach, school, weather, talk, opens...
src/ads.ts    ad placements (see ADS.md)
tools/blender/  the Blender scripts that make everything in public/models
server/       online lobby + relay (Node, ws)
scripts/      balance tools (CPU v CPU stats, scripted-human v CPU, runs, rapid fire), store screenshots, the store film
store/        App Store icon and screenshots (see STORE.md)
```

`CLAUDE.md` has notes for whoever (or whatever) works on this next.
