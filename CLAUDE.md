# Notes for whoever works on this next

Concrete Lax is an arcade box lacrosse game: TypeScript + Vite, a small hand-rolled WebGL layer with a Canvas 2D HUD on
top, no framework and no 3D library. The only asset files are the packs in `public/models/`, all of them made by the Blender
scripts in `tools/blender/`. Read `README.md` first for what the game has in it. This file is how to work on it without
breaking the feel.

## Ground rules

- **The sim is pure.** `src/sim/*` has no DOM, no audio, no `Math.random` (it uses the seeded `rnd(s)`).
  It talks to the presentation layer only through `s.ev` (events emitted each `step`). Keep it that way:
  the online guest renders from snapshots and never runs the sim, and the balance tools run it headless.
  The same seed and the same thumbs always give the same game.
- **So is everything else in `src/*.ts` that isn't the store** (`run`, `party`, `rapid`, `barrage`, `six`, `duel`, `round`, `turf`, `ringer`, `weather`, `talk`...): numbers
  in, an answer out, and a test beside it. `src/store.ts` is the only thing that writes the save; `src/ui/` draws.
- **Team 0 attacks +x, team 1 attacks -x.** Player ids 0-5 are team 0, 6-11 team 1; index 5 / 11 are goalies.
  The online guest's view is mirrored in `src/game/codec.ts` so every player sees themselves as team 0.
- Units are feet and seconds. The floor is 200 x 85.
- Any new sim state the guest needs to *see* must be added to `pack`/`unpack` in `codec.ts`.
- Everything visual except the Blender packs is drawn in code. No images (but one: `public/share.jpg`, what a link to the game looks
  like in a message; `store-shots.cjs share public` takes it again).
- **Ads are the only income.** Nothing in the game is for sale and nothing ever sells a win: cash, bags, gear and levels are
  all earned by playing. Side bets are in-game cash only. See `ADS.md` before adding a placement.
- The owner asked for: EA NHL/FIFA-style play adapted to box lacrosse, the gritty feel of the old
  street-sports games, mobile first, fun and moreish. Original names and art only: do not copy real
  leagues, teams, players, or another game's characters, branding, catchphrases or levels. Signs in the scenery are invented.
- Anything people read has proper apostrophes and quotes in it (’ “ ”), and goalies, teammates and rivals talk like the block does. It's in
  American English, because that's who plays this sport and where the chart is: colors, center, defense; tied (not level), in a row (not on the
  trot), your turn (not your go), goalie (not keeper), teammate (not mate), a truck, a schedule, a grandma. Comments and these notes may say it how they like.
- Saves are kept for ever. A new field needs a default for people who haven't got it (`dress()` in store.ts lays it
  over `fresh()`), and anything saved by number (looks, gear, stickers) only ever grows at the end.

## Commands

```bash
npm run dev                      # vite dev server
npm test                         # rules + codec + balance (CPU v CPU must stay sane) + every pure module
npx tsc --noEmit                 # types
npm run build                    # what gets shipped
npx vite-node scripts/probe.ts 8 4 5 2          # CPU v CPU stats: games, teamA, teamB, level
npx vite-node scripts/bot.ts 6                  # a scripted "human" v CPU at each difficulty
npx vite-node scripts/runbot.ts 200 1 smart     # WINNER STAYS: does drafting beat not drafting?
npx vite-node scripts/clutchbot.ts              # CLUTCH MOMENTS: how often each is won
npx vite-node scripts/rapidbot.ts               # RAPID FIRE: points for thumbs of different skill
npx vite-node scripts/barragebot.ts 24 0,0.5,1  # BARRAGE: how far pairs of eyes of different skill get, and what beats them
npx vite-node scripts/sixbot.ts 40              # SIX DOWN: how many goes each day's keeper takes two sorts of head, and that there's a way by him
node scripts/store-shots.cjs <id> <dir>         # one store picture (needs `npm run dev` running)
node scripts/trailer.cjs shoot all film         # the store film, a frame at a time, then `... cut film film.mp4`
node scripts/store-badges.cjs <dir>             # the stickers as Game Center pictures, and a list of them
node scripts/fits.cjs 800x360 [dir] [pages]     # does it fit: every page at one size of screen, and what's cut, covered or too small
npm run server                   # online server on :8787
```

In dev builds `window.__m` is the running `Match` and `window.__dev` has `play`, `TEAMS`, `ARENAS`, `save`, `step`, `under`.
Handy for forcing states from the console or Playwright (e.g. `__m.s.grit[0] = 1`). Other hooks: `__fixedRes` (keep the picture
quality still), `__gl1` (pretend there's no WebGL2), `__sh` (which way shadows are done: 0, 1 or -1), localStorage `concrete-lax-gfx` = `2` / `1` / `0`, and `?adtest`.
A save made by a script should carry `news: 99` (or the what's-new card gets in the way) and leave `modes` out (or half the
menu's shut). Chromium + Playwright are preinstalled in Claude cloud sessions: look at 844 x 390 (a phone in landscape),
667 x 375 (a small one) and 1376 x 1032 (a tablet). Run `scripts/fits.cjs` after touching a page's layout (`FLOOR=2` stands
every page on the snow, where white words have it hardest); the sizes worth trying are at
the top of it. The one that's easy to forget is an iPhone in Safari: the browser's own bar leaves it 900 x 363, less the notch.

## Where things are

| | |
|---|---|
| The rules, the men, the ball | `src/sim/sim.ts` (step, shots, hits, whistles), `ai.ts` (CPU brains), `spacing.ts` (who fills which spot, cuts, picks), `air.ts` (dives and the goalie's read), `traits.ts`, `mods.ts` (every number a perk or a rule can bend), `util.ts` (`shotProb`, `shotWorth`), `heart.ts` (digging in when they're well behind), `types.ts` (all the constants and `Cfg`) |
| Running a game | `src/game/match.ts`: the loop, input, camera choice, and `events()`, which turns `s.ev` into sound, effects and words |
| Picture | `gl3.ts` (WebGL: shaders, shadows, post), `scene3d.ts` (the floor, `figure()` = how a man's posed), `stance.ts` (shots, passes, stances as keyframes), `crew3.ts` (men on the GPU), `crowd3.ts`, `motes3.ts` (everything in the air), `sky3.ts` (snow tracks, lightning, litter), `light.ts` (a rig per arena), `setdress.ts` + `setart.ts` (what stands and what's painted round each floor), `render.ts` (HUD, 2D fallback, portraits) |
| Close-ups | `cine.ts` (replay cameras), `clip.ts` + `theatre.ts` + `clipart.ts` + `rec.ts` + `mp4.ts` (a goal kept, cut and turned into a video file), `brawl.ts` + `fight.ts` (scraps), `cupshow.ts`, `bagshow.ts`, `partyfx.ts`, `gearfx.ts`, `rapidhud.ts`, `netfront.ts` + `barragehud.ts` (looking out through the net; `netflat.ts` is that with no 3D), `plates.ts` (what those two have in common) |
| Menus | `src/ui/`: plain DOM through the helpers in `dom.ts`. `game.ts` starts and ends games and owns the hero stage; `menus.ts` is title and home; the rest are one screen a file, and each says what it is in its first line |
| Data | `src/data/`: `teams.ts`, `looks.ts` (heads), `gear.ts`, `cellys.ts`, `stickers.ts`, `news.ts` |

## Tuning knobs (where the feel lives)

| What | Where |
|---|---|
| Chance a shot scores | `shotProb` in `src/sim/util.ts` is the look (low base; most of it comes from how far the shot line misses the goalie). `shotWorth` is what that's worth off a stick: dead on from in close adds up to 0.14, and when it's a person's own thumb 60% of the luck comes out of it (`sharp`), so a good look let go in the green mostly goes in and a bad one doesn't. The number on the glass is the same sum, and `lookWhy` picks the word under it |
| One-timers | SHOOT held while a pass is coming is a quick stick. Hit inside `SNAP` (0.24 s) of it landing it's a SNAP: 0.92 of a wind-up, dead on. One go at it a pass; 0.1 s late still counts (`s.snap`) |
| Lifting his stick | CHECK thrown by a person within `LIFT` (0.22 s) of a man letting go or catching it, from inside `LIFT_REACH` (5.6 ft), and there's no shot (`lifter`, `liftStick`). Any earlier it's a plain check with its 0.7 s wait. The CPU never does it; two people can to each other |
| Digging in | `src/sim/heart.ts`: from two down a side's GRIT fills faster (double at five down); a CPU crew against a person also plays up to 1.2 levels better when it's losing and eases off when it's running away with it. Off in runs, Rapid Fire, Clutch Moments and drills |
| Goal size, aim reach, aim height | `GOAL_HALF`, `GOAL_H`, `AIM_REACH`, `aimHeight` in `src/sim/types.ts` (goals are oversized on purpose; a picked corner beats auto-aim, which only goes 70% as wide) |
| Run feel | `movePlayer` in `src/sim/sim.ts`: cuts against momentum get up to ~1.4x accel, braking 84; charging runs at 0.7 |
| Stick response | `Controls.read` in `src/game/input.ts`: 0.12 dead zone, full jog at 72% travel, sprint past 90% |
| Pass buffer / scoop assist | `s.bufA` (0.22 s, only while a pass is coming to you); steered player scoops from 3.2 ft vs 2.7 |
| Pump fake | `pumpFake` in `src/sim/sim.ts`: human tap under 0.14 charge; goalie lurches 1.7 ft toward aim side and staggers; reuses `cdCheck` as cooldown |
| Camera look-ahead | `lead` in `Match` camera block (±9 ft x, ±5 ft y, eased) |
| Camera near either net | `slower` in `Scene3.follow`: the picture stops short of the end boards instead of going on after the ball. `Match.inShot` says who has to be in it (once the ball's down by a net: everybody who could shoot, both sides of it), `snug` how near that lets it come. Your own net sits right under the lens, so it's asked in a bit at a time as they come at you: all of it from halfway on would make everybody small. In JUST YOU your own man gets clear of the buttons before anybody else gets a place |
| Pass target / switching | `s.ptg` sticky target (+0.45/0.6 hysteresis in `passTarget`); `switchCtrl` picks by stick direction when held past 0.55 |
| Defensive assist | `s.idle`: human defender's stick idle 0.7 s → AI mark movement at 60% (a loose ball: he goes for it) |
| A ball nobody's got | `chase` in `sim.ts`: every fifth of a second you're handed over to whoever's best placed for it, if that's by 14 ft or more (`hop`). Never with `cfg.autoSwitch` off or in JUST YOU. The camera hangs back for whoever's running it down (`Match.lag`) |
| Turning into somebody else | `become` in `sim.ts`, however it comes about: your thumb's still sending the last man somewhere, so for 0.45 s (`LAG`, `s.lag`) the new one carries on by himself (`carryOn`: keeps going with the ball, gets goal side of it without), and he's yours the moment the stick's let go or turned. `beaten`: whoever you're on is 8 ft behind a man who's gone past him → `hop` to the best placed. Whoever you picked with SWITCH you stay for 1.5 s (`s.kept`) |
| Over and back | `OVER` in `types.ts`: how far past halfway it has to have been before it can't go back (12 ft, so a draw can be won and passed back). `tooFarBack` is a pass the whistle would go for: the aim keeps off it, and its line, ring and tag are red |
| Lane swing | pick-offs in `ballTick`: a defender mid-CHECK reaches 3.7 ft (vs 2.9) and gets +0.18 |
| Shielding | `resolveCheck`: checker in front of carrier +0.05, behind −0.08 (not while winding up) |
| Input buffers | `humanIntent`: `bufA` 0.25 s for a pass pressed while dodging/staggered, `bufC` 0.2 s for dodge |
| Call for the ball | `it.call` (PASS or SHOOT off the ball): any teammate carrier passes unless mid-shot/move; SHOOT held → one-timer on arrival (needs < 45 ft) |
| The five spots, cuts and picks | `SPOTS`, `bestSpots`, `offThink` in `src/sim/spacing.ts`. `apart` gives everybody a lane of his own on a long run, both sides (`spacing.test.ts` counts the heaps) |
| Dive: how far out, how long, when he can let go | `src/sim/air.ts` |
| Hits: nudge, down, off his feet, head over heels | `resolveHit` (force over 54 / 92 / 107) |
| Accuracy / wide shots, shot speed, outcomes | `shotWide` in `util.ts`, `doShot` in `src/sim/sim.ts` |
| Check and hit success, penalties | `resolveCheck`, `resolveHit` |
| GRIT gain | `addGrit(...)` calls in `sim.ts` (meter is 0..1, on to 2 for a RAMPAGE; active for 10 s) |
| CPU patience, pass/shoot/dodge rates per level | `LV` table and `carrierAI` in `src/sim/ai.ts` |
| Difficulty | `cfgForDifficulty` in `sim.ts`. It slides: 1.35 is a bit past Pro. The Circuit's own numbers are `STAGE_HARD` in `turf.ts` |
| Weather on the floor | `SKIES[...].wx` in `src/weather.ts` (grip, roll, hop, gust, haze; the same for both sides) |
| Speeds, stamina | `movePlayer` in `sim.ts` |
| Shake, hit-stop, slow motion, banners, words on screen | `events()` in `src/game/match.ts`; `CALM` in `fx.ts` is what Settings turns down |
| Economy | `settle`, `upgradeCost` in `src/store.ts` |

Quarters are 60 s everywhere: the league (`LEAGUE_QLEN`), the Circuit (`BLOCK_QLEN`; 45 in a turf war), the cup (`CUP_QLEN`), the
Ringer and online. Quick Game starts there and goes up to 4 minutes; a run or a party game is one short period. That's a game in about
**five minutes** with everything in it, six to eight goals, and something worth looking at every two seconds or so: long enough to
come back in, short enough for one more. Hold it there. Anything new that stops play (a replay, a card, a walk back to the middle) has to
pay for its seconds. A scripted player with ordinary thumbs and a crew that's kept up wins
nearly every game on Rookie, nine in ten on Pro, about half on All-Star and one in six on Legend, and half of
the last three finish within two goals. One who times the rings at both ends wins three in four on All-Star and one in three on Legend. Re-run `scripts/bot.ts` and `scripts/probe.ts` after touching anything in the table. All of that was tuned by simulation, **not by a human with a phone in their hands**: the first
thing worth doing is playing ten games on a real device and adjusting.

## Known gaps, roughly in the order I'd do them

1. **Hands-on feel pass.** Shot-meter timing (0.8 s wind-up, green zone is the last 20%), check/hit ranges,
   camera lead, button sizes. Nobody has thumb-tested this yet.
2. **Sound.** Everything is synthesised. Real recordings drop in via `public/audio/manifest.json` (see AUDIO.md); the owner
   means to do this last, with a library.
3. **Online hardening.** Host-authoritative with 30 Hz snapshots and dead reckoning on the guest; the guest
   feels its own input one round trip late. Add client-side prediction for the guest's controlled player
   (or run the sim on the server: it is already headless). No reconnect mid-game.
   Face-off reaction is not latency-compensated for the guest. Phone-to-phone (`p2p.ts`) is the default
   when no server is set; see ONLINE.md. Quick match only finds people searching at the same time. What the other one's crew has on
   comes across too (`sanitizeTeam`, `Wear` in `net.ts`): anything new to wear has to be let through there, checked.
   Fights and dares are solo only.
4. **The phone apps** build and run on pretend phones (see "Inside an app" below); nobody's held one yet. Play Games has no plugin that
   goes with the rest, so on Android there are no friends' scores.
5. **Line changes / fatigue / goalie pull**, delayed penalties, majors.
6. **Man-down defence** is just man-to-man minus one.
7. **Teams swap ends** each quarter (they don't, to keep "you attack right" simple).

## On the floor: mechanics and where they live

- **Shots**: hold SHOOT to wind up, let go in the green (`perfect`). A quick release running away from the net is behind the back
  (`awayFromNet`, `BTB_MAX` in `doShot`). SHOOT held while a pass is coming is a quick stick; hit as it lands it's a SNAP, and a ring
  closes on him to show you when (`Match.landing`; the button gets one too).
- **The lift**: the same ring, orange, closes on one of theirs who's winding up or about to catch it with your man near (`Match.winding`).
  CHECK as it goes green and his stick's in the air with nothing in it. Never shown on a person's man: a pump fake beats it.
- **The dive** (`src/sim/air.ts`): at a run near the crease SHOOT takes you off your feet; let go before you land. A pass to a man
  who's diving is an alley-oop. Whoever's in alone on a goalie gives the goalie one read of which side it's going (`read`), and
  when it's *your* goalie time slows and you pick (`Match.big()`).
- **Lay-out shot blocks**: HIT in a winding-up shooter's lane (`blockLane` in `util.ts`) → `startLay`;
  a `PS.HIT` with `p.lay` set blocks wider in `ballTick` (a shot picked high goes over). CPU rate `LV.layRate`.
- **Ankles**: a dodge while a man within 5 ft is swinging or lunging sits him down (`ankles`; the pose is the `STAGGER` branch in
  `figure()`, slow motion in `events()`).
- **Lob pass**: `doPass` floats a long feed (slower, higher arc) when `laneBlocked` finds a defender in the
  middle third of the lane; pick-offs only happen below 7.5 ft, so it clears him. Event `pass` with `v: 1`.
- **Tap to pass**: `Controls.takeTap()` (a floor tap off the buttons, or a quick still touch on the stick side);
  `Match.toSim` picks the teammate nearest it on screen (`Renderer.pt`) and sets `Input.to` for a few frames.
- **Penalty shots**: a foul from behind on a man in alone (`clearChance`) calls `penalty(..., victim)` →
  `s.ps`; `setupPenaltyShot` / `psTick` in `sim.ts` run the one-on-one, then a draw at centre.
- **3 ON 3** (`cfg.three`): best three runners play, the rest sit in the box; `s.gold` makes the next goal count two.
- **Shootout** (`cfg.shootout`): `s.so` holds each side's attempts; `nextShooter` / `shootoutNext` in
  `sim.ts` reuse the penalty-shot staging (`psPlace`). HUD tally in `Renderer.hud`; packed in the codec. Between shots nobody plays:
  `onlookers` walks the next one up to the ball, and afterwards sends the beaten one off and the winner's arms up. `soSettled(s, v)`
  is the one place that knows whether a shot would end it; then the crew runs to whoever won it (`mobKeeper` for a stop).
  What you see (`match.ts`: `upNow`, `upDone`, `cutIn`): their man's turn is shot from in behind your own net from the moment
  he's called (camera mode 6, lower and longer the further off he is), `RView.ctl` makes the goalie the man under your thumb, a
  wipe in the colours of whoever's next goes over the change of ends, and only the goal that settles it is shown again. `stake()`
  says what the next one's worth (win with it, or lose without it) for the banner and the voice. On the phone that joined, team 1
  goes first and `s.ps` is always null: use `upNow`.
- **Cup rules** (`cfg.soTie`): level at the end of Q4 starts `s.so` instead of overtime. Tie-break goals go in
  the shootout tally, not the score (`goal()`); `soTally(s)` reads it, `finish` picks the winner from it.
- **RAMPAGE**: the GRIT meter runs to `RAGE_AT` (2) if unspent (`addGrit`, slower past one bar). Going off
  at two sets `s.rage[t]` for `RAGE_TIME`: bigger shot, hit and stick-check edges than GRIT, and a goal on it
  empties their meter (goal event `s` gets ` rage`). CPU at lvl 2+ saves up unless it's late (`aiIntent`).
  What you see: tongues of fire behind each of them (`M.flame` in `Scene3.air`), licks of it up the edges of the men (`heat` in
  `crew3.ts`: mixed in, never added, or blue shirts go pink), the picture warmer and harder (`GL3.hot`), and a glow round the edges
  of the glass (`Renderer.post`). GRIT gets a little of each.
- **Wall spin**: `startDodge` with the ball within 4.2 ft of the boards and moving rolls off them along the
  wall (`boardNormal` in util), staggers whoever is pinning him, adds grit. Event `dodge` with `s: 'wall'`.
- **Traits**: `traitLive(s, p)` (traits.ts) says when a signature trait is doing something; scene3d draws
  eight notches in its colour turning round his feet (not in replays). Round somebody's feet, a whole ring in light blue
  always means "pass it here" and three red arcs "he's got it": nothing else may look like those.
- **Style chain**: `s.sty[t]` is a bit mask of `STY` kinds (types.ts) strung together this possession; `style()` in
  sim adds one (once per kind). `setOwner` clears the other side's; `setupFaceoff` and `goal()` clear both. A goal off x2+
  fills extra grit and its event `s` gets ` styN`; x3+ is called SHOWTIME!. Packed into the codec's rage number (bits 2-17).
- **Fights** (`src/game/fight.ts` + `brawl.ts`): offered after a big hit (`Match.maybeFight`: 12% off the boards, 4.5% otherwise,
  at most one a game, never in the first 45 s). `fight.ts` is the bout: who's winding up, who's caught, over your man's
  shoulder. `brawl.ts` turns it into how the two of them stand on the real floor, with both crews round them. The sim's
  frozen meanwhile and `fightResult` banks it. Tables at the top of `fight.ts` (TELL/GAP/STUN/REACT).
- **Dares**: `src/dares.ts` watches `s.ev` after each tick (`Dares.see`), one at a time, 4 a game (2 in a run). Paid in `settle`.
- **Back chat**: `src/talk.ts` is everything the other crews' captains say; `Mouth` picks a moment in the game, `ui/says.ts` puts it
  on the cards. He remembers how it's gone (`save.rivals`: `w`, `l`, `k` meetings, `m` last margin, `r` on the trot).
- **Going easy**: `save.skid` (losses in a row) feeds `ease()` in sim.ts: about a goal and a half a game at the very most.
  Never with a bet on, on Legend, in runs, challenges or online.
- **Getting harder**: `src/flow.ts`. `save.form` is how far they've outgrown the level they play quick games at; `levelFor` adds up to
  half a level for it, and at 1 the results screen says STEP UP. `save.beat`: the hardest level beaten (each pays once).
- **Which goals you see again** (`worth` in `Match.events`): yours if it was pretty, settles something or finishes a hat trick, else every
  other one; theirs never, unless it's your mask that's come off. The rest are over in 3.4 s (2.4 for theirs) and it wipes to the draw.
- **A dive forgives an early thumb**: SHOOT held up to `LEAP_EARLY` before he's in range still takes off (`leapLate` in `air.ts`).
- **After a goal**: the ball runs down the string and lies in the net (`PH.GOAL` in `ballTick`; the shape's the drawn one's: lower and
  narrower toward the back). `mobScorer` (sim) runs the crew in on the net side; `Fx.flare` smoke goes up on the wall behind him as the goal
  camera will frame it; `Match.potg*` scores each goal and replays the best after the horn. **Between quarters** (`PH.QEND`, 3 s): `sim/notice.ts` picks the man of the quarter (`S.man`, sent with the `horn` event), `breather` brings his nearest two over and sends the rest off, and from half a second after the horn the picture's of him (`Match.his`, camera 3 cut to with `Scene3.hard`, a third of the screen right of the middle with `off`) with the score card down the other side (`Renderer.breakCard`, `manCard`). A tap moves it on. A game that's settled doesn't stop for any of it: 0.6 s after the last horn it's `PH.FINAL`. **Wipes**: `Match.wipeTo(at, team)` sends two bands in a crew's colours across the glass so that the picture can change behind them (into and out of replays and breaks; off with reduced flashes). **Final horn**: `finish` points `S.lastScorer` at `heroOf` (whoever the winners pile on: the last scorer if he's one of them, else their best man of the night, yours first), `finalTick` runs them in to him. Win or lose the picture wipes straight to the pile (`Match.finAt`, `winCam`; `pileBack` says which side of it is open, `Scene3.pile` whose it is), holding the last play's view till then. Paper cannons and rockets for one of yours come after the cut (`Match.paper`), a cup win goes on to a gold CHAMPIONS wipe and the lift, and a tap moves it along.
- **MASK OFF** (`src/game/maskoff.ts`): four past the other goalie without an answer and his mask comes off, and it's yours if they were
  playing hard enough (`STAKE` in `data/masks.ts`, `maskStake` in store.ts). All of it runs in `Match` off the goal events, not in the
  sim: `MaskOff` counts, `launch` and `looseAt` say where the mask is at any moment, so the replay and the clip can ask too. It ends up
  sitting on his net. Quick games, the Circuit, the league and the cup.
- **Haptics**: everything goes through `thump()` in `src/game/haptics.ts` (Capacitor plugin if present, else `vibrate`).

## Things to play, and what brings people back

- **The way in** (`src/school.ts`, `src/ui/opens.ts`): title, six live drills (`cfg.drill`: the script moves the other men, the clocks
  stop), make yourself (`ui/you.ts`), then a real run. The other modes open one at a time over the first ten games
  (`src/opens.ts`, `save.modes`; a save from before it has them all).
- **Winner Stays On**: `src/run.ts` (perks, foes by game number, `offer`, `bankGame`, daily seed), `src/ui/run.ts`, store functions
  `runStart` / `runGame` / `runBack` / `runClose`. Perks add up into `Mods`, which the sim reads through `mod(s, team)`; every default
  means "no change". `cfg.first` ends a game at N goals. A perk doing its thing emits `perk`. `ui/perkpic.ts` draws each card:
  one of your own men in the middle of doing it. His head sticks out of the top of the card; what flies about him doesn't (`within`).
- **Mixes** (`MIXES` in `run.ts`): two perks that go together, carried at once, put a third made of both in the middle of the next draft
  (you keep the two). `draftFor` leans towards the other half of what you've got. Every perk's in at least one; a new one needs its
  number in `Mods`, its rule in `sim.ts`, a picture in `perkpic.ts`, an icon in `perkart.ts` and a place on the tape (`ui/tape.ts`,
  `save.run.tape`). Sixteen now, eight a side; the first side has to be there for somebody on his first run.
- **After hours** (`HOURS` in `run.ts`): a run starts at sundown and it's an hour later every time a king goes down, nine of them to
  sunrise, then morning. An hour is a row: name, rule, colour, what's left lying about (`from: 'late'` in `data/gear.ts`), cash. The
  rules are each a line or two where they bite: harder crews and spare perks in `foeFor`, a house rule out of BLOCK PARTY's hat
  (`rulesOf`), kings with a mix, `foul` skies, `Mods.rise`, the king's brother, no way back. `reached(R)` is as late as they've been;
  they can start from any hour up to that with `AHEAD` perks picked first. `lightAt` is what time a game's played (a fifth of an
  hour each), `minuteOf` / `clockOf` what the clock says. `ui/night.ts` is the clock, the line from sundown to sunrise and the screen
  when it gets later. Balance: a beginner beats the first king from sundown about half the time and from sunrise next to never.
- **Rapid Fire**: `src/rapid.ts` lays out sixty seconds of chances from a seed and keeps the score; `cfg.rapid` lets it tell men what to
  do for a moment. Camera mode 7. Today's sixty is the same for everybody; `?rf=` is a friend's. With `open` there's no clock and
  nothing to win: that's shooting around (`ui/wait.ts`), what you do while somebody's being found for you online.
- **Barrage**: `src/barrage.ts` is all of it: `waveOf(n, seed)` lays out a wave (what each `Shot` is, who from, when its ring comes up
  and when it's there), and `Barrage.step` moves the men, the stick and the balls and says what happened in `Note`s. None of the
  sim's rules run (`Match` calls it instead of `step`); it writes the men's places into the state so that the camera and the crowd
  don't know the difference. Camera mode 8, `game/netfront.ts` is the view through the cage with the bottles and what they do,
  `game/barragehud.ts` the rings and the points. The thumb is `Controls.hand()`: a drag from anywhere, a finger on the ring itself,
  a mouse, keys or a pad. The first two shots of anybody's first go wait for him (`learn`). The goalie gets XP for it (`practice`).
  Today's is the same for everybody; `?bg=` is a friend's.
- **Six Down**: `src/six.ts` is the rules: what the nine sorts of shot are (`CARDS`), today's keeper (`tonights`: crew, mask, how hard, and
  the habits in his book) and what he does about six of them (`tryOn`, a run of the real thing with nobody watching, so it's always the
  same). A habit is a flat rule, never a chance: that's what makes him a puzzle. `SixNet` is a `Barrage` with the shots given to it and
  `Hands` for a goalie. `ui/sixload.ts` is laying them out on a live floor (`Floor` keeps the one `Match` going from go to go), `ui/six.ts`
  everything round it, `game/sixhud.ts` the rings and the reasons. Seen from out front: `NetFront.face` with a `Room` to fit the net
  into, and he's posed low so his mask and the bottles both show. NEXT MAN UP is `Row` (`inRow(seed, i)`), later by an hour a man.
  After any change to a habit run `scripts/sixbot.ts`: there has to be a way by every one of them.
- **A Friend in Net**: `src/duel.ts` + `ui/duel.ts`. Six Down against somebody real, a message at a time. The whole match is in the link
  (`writeMsg` / `readMsg`, under 170 characters: whose it is, the score, how the last six went, the next six), so there's no server and
  neither phone has to trust the other's save. `next(d)` says what a phone has to do now: watch how they did, get in net, lay six out or
  wait. A person's no puzzle, he's just quick or he isn't, so it's `paceOf(round)` that makes it harder. `book` is what's been getting by
  them. Old links have to go on opening: only ever add to the end of one.
- **Today's Three**: `src/three.ts` + `ui/today.ts`. Today's sixty, barrage and keeper on one page and (once all three have opened) behind one
  tile at home; `stampOn` in store.ts puts the stamp on as the last of them's banked, `onward(from)` is the button on each one's
  results that goes on to the next. The card never empties for a missed day.
- **Pass the Phone**: `src/round.ts` (who's in, whose go it is, the table; the winner goes first next time, because going last means
  having seen every shot) and `src/ui/round.ts`. The goes are Barrage and Rapid Fire as they are, on one seed, with a `Named` plate on
  the HUD (`you` in their options). One `Match` for the whole night: `handTo(team, gear)` changes who's on it, `rest` stands him there.
  Six Down goes round its own way (`ui/roundsix.ts`, `Round.faced` / `laid`): six for whoever's next, and one more hand-over than there
  are of you, because the last six are for whoever laid the first.
- **The Circuit**: `src/turf.ts` (ten blocks, three stars each, takings, the nightly raid) on the city map (`ui/citymap.ts`, `game/city3.ts`).
  Beat a crew for the first time and you pick one of theirs (`ui/poach.ts`).
- **Just You** (`cfg.one` = his slot): you run your captain and nobody else; the CPU has the other four and feeds him when he's open
  (`steered` in util.ts says who's under the thumb). `src/grade.ts` marks everything he does, F to A+, as it happens (`Grade.see`
  after every tick, `gradehud.ts` on the glass, `ui/gradeui.ts` on paper); what each thing's worth is the table at the top of it.
  Switched on from the versus card or PLAY AS in Quick Game (`save.one`; `oneOk` says where it's allowed). His own shots get a
  little help (`doShot`), because one man sees fewer of them than five.
- **The Ringer**: `src/ringer.ts` + `data/ringers.ts` (how each captain texts) + `ui/ringer.ts` (your phone). Crews ring up a man short:
  you play a 60-second-quarter game for them, in their colours, as Just You, with three stars to earn: a grade, whatever he's asked
  for (`ASKS`) and the win. Stars are trust (`STEPS`), and trust pays: cash, then their hat, then their captain for a night in your
  own six (`callIn`, `sixTonight`), then the lot. Three nights a day count double. `settleRing` in store.ts banks it.
- **Block Party**: `src/party.ts`, two daft rules a night (`cfg.house`), the same for everybody.
- **League** `src/league.ts`: seven rounds, then the top four play off for the division's belt (`League.po`). Whoever has it
  (`League.belt`) is always one of next week's eight, and his captain wears it (`strapped` in `ui/game.ts`, `src/ui/belt.ts` for the
  flat one). Whatever you don't get round to is played for you when the week turns.
- **Cup** `src/cup.ts`, **Clutch Moments** `src/clutch.ts` (staged by `stageMoment` from a `Stage`; `o.judge` ends it). Each one has to
  be beaten to open the next, and nothing eases off, so none of them may be a wall: `hard` is what a moment's really played at, when
  that isn't what it says. Somebody good wins the first chapter's two times in three and the last chapter's one in three or four.
- **The Playbook**: `src/moves.ts` is twenty moves, each a script that does it live and then watches you do it. `src/coach.ts` picks one
  worth working on out of the game you've just played (after a shootout only what a shootout has: `Seen.so`).
- **Weather**: `src/weather.ts`. Every floor without a roof has a forecast that turns every three hours, the same for everybody; runs,
  cups and online games take theirs from their seed (`ui/sky.ts`). First couple of games are dry.
- **Your man**: `crew.cap` is the one who's you. He's the captain on every card, keeps a career (`src/career.ts`) and has a card of his
  own (`ui/cardart.ts`). Everybody levels up by playing (`src/level.ts`).
- **Gear bags** `src/bag.ts` (three sorts in `save.bags`: plain, elite, legend: `kindTier`), **Street Pass** `src/pass.ts`, **The Drop** `src/drop.ts` (a crate that
  comes down on your floor and blows its lid: `DropShow` in `game/bagshow.ts`, `ui/drop.ts`), **stickers** `src/trophies.ts` +
  `data/stickers.ts`. The first time in each day there's a page before home (`ui/day.ts`): how many days in a row, and today's cash.
- **The months**: `src/season.ts` is all twelve (name, colours, what's in the air, what falls out of people, which ball, trail and hat). The
  drawing's in `data/seasonart.ts` (the sign), `game/bits.ts` (small things: in the air, underfoot, off a shot) and `game/monthset.ts` (the
  rope, the big pieces, banners, paint; `tools/blender/season.py` makes the pieces). `ui/month.ts` is the page you get once a month, and only
  if you've got the pass. What's knocked loose is `game/loot.ts`: outside the sim, so solo games only, and it can't change who wins except by
  a little GRIT. Look at another month with `?month=oct`, at none with `?month=0`. The TV pictures and films go by today's date too.
- **Sharing**: a goal as a video (`ui/clips.ts`), the cup photo (`ui/photo.ts`), your card, a challenge link (`?ch=`: that exact game).
- **Looking after them**: the save is copied to IndexedDB (`keep.ts`) and can be sent as text (`backup.ts`); reminders are planned in
  `nudge.ts` (one a day at most, never at night, only once they've said yes); the phone's five stars in `rate.ts`; `data/news.ts` is the
  what's-new card (bump `v`).
- **Friends' scores**: `src/boards.ts` says what goes up on Game Center or Play Games, `ui/boards.ts` sends it and has the FRIENDS button
  (app only), `shell.ts` is the one place that talks to the plugins.

## The stage behind the menus

- `MatchOpts.hero` makes a demo `Match` a still life. Home is `heroStage()`, results `heroOn(..., 'win' | 'loss')`; `soloStage`,
  `duoStage`, `cupStage`, `lessonStage`, `partyStage`, `momentStage`, `rapidStage` and `barrageStage` (all in ui/game.ts) are the others. A screen on
  top of one uses `scr('live ...')`.
- The light on their faces on these pages is `Scene3.lamp` (`uFace` in the crew shader), set by `Match.heroCam`; it isn't on in a game.
  With it on, `meter()` (light.ts) turns the floor's own lights down on him by as much as it takes for his skin to come out the colour that
  was picked for it, on a white floor under floodlights as much as in the barn (`GL3.meter`). It adds up what the crew shader does, so
  change the two together (`light.test.ts`). Thumbnails and portraits have a light of their own, the same whatever floor's up (`inStudio`).
- A page with something in the middle between a head and a foot is a grid: give it `grid-template-rows: minmax(0, 1fr)` or it grows with
  what's in it and pushes the foot off the glass.
- A page that has to know when the glass changes shape says so with `onSize(el, fn)` (`ui/dom.ts`). A listener of its own on `window` holds
  on to the whole page for good, and on a phone nothing ever comes to tell it to go.
- `standOn` puts anybody from any crew on any floor. Ask for the same man on the same floor and nothing's rebuilt: he moves across
  (`left`) and the light goes round to the hour (`arena.hr`).
- `play(spec)` is versus card then game; `begin(spec)` goes straight in; `postGame` is the results. `play(spec, true)` shortens the card.
- Native `el.replaceChildren(null)` prints the word null: filter first.
- Arrows, ticks and stars are in a little font of our own (`tools/marks.py` makes `src/marks.woff2`): left to itself an iPhone draws
  them as emoji. A new one has to go in there and in the `unicode-range` at the top of `styles.css`.
- `styles.css` is long and flat. Check a class or keyframe name isn't taken before you add it (`.top` is the bar at the top of every
  screen, for one).

## The first seconds

`index.html` has the logo in it, letters and all (`tools/boot.sh` cuts them), so it's up before anything's arrived; `titleScreen` puts its own
in the same place and takes that one away. If the title's logo moves, move it there too. `vite.config.ts` puts the style sheet after it and
asks for the fonts early. The words and picture a shared link turns into are there as well (no `og:url`: it would lose a challenge's code).

- **Packs of models come down through `shared()` in `src/game/packs.ts`, never by their bare name.** It puts what's in the file into its
  address. Without that, somebody who'd played in the last ten minutes got this week's code with last week's men, and men who don't
  match the code don't get drawn at all. One that didn't arrive is asked for again by the next page that wants it.
- `main.ts` fetches them in the order they're looked at: the city, what stands round a floor (`props.bin`, it's the smallest), the men,
  then the rest. On a slow line (`1.6 Mbit`) that's the title's city at about 6 s and a lesson you can play at 8, with a stand-in's body
  till the men are in. Close up, behind a page, a stand-in is a tailor's dummy, so there nobody's on till he's himself (`Scene3.hush`).
- **A floor that's up before `props.bin` is** has pipes for goals, boxes for lamps and bare steps for bleachers. `Scene3` builds those
  again when the real ones land (`build()` runs twice then; what's not made out of the pack sits in its `if (first)`). Anything that
  puts a floor up by itself, like `scripts/rig.cjs`, waits for the packs: the film and the store pictures had box lamps for weeks.
- **`public/sw.js` keeps one whole version of the web game on the phone**, never half of two. The page carries the names of all it's made
  of (`<meta name="files">`, put in by `vite.config.ts`); a new page is only kept once all of those are here, and only then does the last
  version's go. Built files and packs come off the phone first, the page off the network, unless that takes two seconds. A mistake in there
  stays on people's phones, so `src/sw.test.ts` plays all of it through: first visit, new version, bad signal, no signal, half an update.
  A file somebody should be able to play without a signal has to be in `files` (anything under `assets/` and `models/` is by itself).

## Inside an app

- `npm run android` / `npm run ios`: `scripts/phone.mjs` makes the project (Capacitor 8) and dresses it with what's in `scripts/phone/`.
  `android/` and `ios/` are never committed: change the script. `.github/workflows/phone.yml` builds both on GitHub, sends `tour.js` round
  the game on an emulator and two simulators and keeps the pictures (`gh api repos/<repo>/actions/artifacts/<id>/zip`). Last of all it
  takes the page's process away, as a phone short of memory does: the app has to start the page again (`MainActivity.java`), in the dark
  (`MainViewController.swift`).
- `src/shell.ts` is the only thing that talks to plugins, and it does it through the global `Capacitor.Plugins`: nothing from Capacitor is
  bundled with the web game. `native()` and `platform()` say where we are.
- Links sent from inside an app have to point at the web (`site()`), never at `location`. No service worker there, and no "install me".
- Links that open the game on something (`src/links.ts`): `concretelax://<place>` in the app, `?go=<place>` on the web. The stores' event
  cards need one. Somebody who's never played gets what the link's for first, with only as much of the lesson in front of it as that
  wants (`newHere` in `ui/menus.ts`); the rest of it, and who they are, come after.
- The page calls itself `localhost` in there, so nothing may take that to mean there's a server next door (`defaultServer` in `net.ts`).
- BACK (`ui/back.ts`: Android's button, the browser's, Esc) presses whatever the way out on the screen is. A new card or screen needs one
  it can find: a `topBar`, or a button that starts with one of the words in `OUT`.
  (`topBar`'s title already takes all the room that's left: a `.grow` after it halves it.)
- An Android's keyboard comes up over the game: `ui/typing.ts` lifts the field clear.
- On a computer (`touch()` in `ui/dom.ts` says which it is) there are no thumb buttons: `Controls.drawKeys` draws the keys with the same
  words, rings and charge. Enter presses the page's `.pri` button (`goOn` in `ui/back.ts`; a page that's all one button gets a tap), Esc goes
  back, any key starts the title. So a new page needs one `.pri`, and it has to be the one that goes on. A page that's all cards to pick from
  has none: 1, 2 and 3 take one (`pick` in `ui/back.ts`, and the last rule in styles.css puts the number on the cards).
- `share.ts` sends things, `admob.ts` has the app's ads (behind the same functions in `ads.ts`).

## Tablets

`src/fit.ts` gives every tablet the same page, 1010 wide, and the device blows it up to fill the glass (the viewport tag). So a tablet's
a big phone with more floor: rules for it go in `@media (min-width: 1000px) and (min-height: 600px)`. Canvases size themselves with
`dense()`, not `devicePixelRatio`. No full screen there: browsers ignore the tag in it. A phone with an island in its glass stands back
a tenth, to have back the room the island takes; computers and other phones aren't touched. `edges()` is how far in it's safe to put
anything on the canvas, `--sal / --sar / --sat / --sab` the same for the menus.

## Light and picture

- `src/game/light.ts` holds a rig per arena: key light, two coloured back lights, sky/ground fill, fog, exposure, grade,
  bloom, wetness, and what each kind of weather does to it. Keep the key near white: coloured keys make the kits hard to tell
  apart; put the colour in `r1c` / `r2c`.
- What time it is: `at(arena, hr)` in arenas.ts is that floor at that hour of the night (0 sundown to 9 the morning after, and
  anything in between); `rigFor` works out the light and `Scene3.later(hr, seconds)` moves it there with a game going on. The sun,
  the moon and the stars are in the sky's shader (`sk`), and what's painted far off is flagged `BACK` so it dims with the light
  (`nt`): nothing else in the sets knows what time it is.
- Vertices are 14 floats (`FL` in gl3.ts: position, normal, uv, colour, material flag, occlusion). Materials are the
  constants LIT / UNLIT / SHINY / METAL / SKIN / CLOTH...; the players' per-zone table is `MAT` in crew3.ts.
  Prop occlusion comes from the pack (`tools/blender/ao.py`); the players' is baked into their map.
- Frame: shadow map, scene into a float target (MSAA), then bloom, depth of field (goal cam, replays, hero stage: `OUTF` keeps
  in-focus pixels out of the blur so nobody gets a halo), then `COMP` (tone map, grade, vignette). `gl.q` is 2 / 1 / 0
  (Settings > Graphics: best / auto steps / smooth): 1 lightens the shadows and drops the close-up blur, 0 drops bloom,
  shrinks the shadow map and counts half the lamps in a shiny floor. That's WebGL2; WebGL1 draws straight to the canvas with flat shadows.
- `Renderer.pace` steps down when frames are slow (effects, then sharpness) and remembers it (`learnGfx`). Five frames on the trot over a
  quarter of a second and it goes straight to the plainest; the title's city does the same and tells the rest (`plainGfx`). A phone that's
  kept up for three days since gets one step back. Look at `concrete-lax-gfx` = 0 and 1 as well as 2 before you call a picture done.
- Anything that draws on its own clock asks `due` first (`src/game/pace.ts`): a 120 Hz screen gets 60 pictures a second unless BEST or SMOOTH
  was picked by hand, and SAVE THE BATTERY gets 30 everywhere, over the city too. `Watch` in the same place is who says a phone's slow: an
  iPhone in Low Power Mode shows 30 a second whatever's in them, so it leaves half a dozen pictures out to find out whose fault it is before
  anything gets plainer.
- While a game's going the apps keep the screen lit, and an Android lets a thumb run in from the edge without calling it BACK (`gameOn` in
  `src/shell.ts`, told by `Match`; the plugin's ours, in `scripts/phone/MainActivity.java` and `MainViewController.swift`). Nowhere else: a page left
  up on a table has to be able to go dark. The phone builds' logs say how it stands.
- A game stops when something's over it: the page hidden, another window in front, an iPhone's Control Center (`covered` in `src/ui/game.ts`).
  Not one with somebody else in it. And a front page left up overnight starts the new day when it's next looked at (`src/ui/menus.ts`).
- When there are real music files: set `navigator.audioSession.type = 'ambient'` first, or an iPhone stops whatever the player had on.
- Shaders are sent off together and asked about afterwards (`prog`: the first look at `.u` waits). The men's and the crowd's are built while the
  title's up (`warm`), so going in doesn't stop for them. A lost context builds the lot again (`init`).
- Some phones say they can draw into a float target and then show you white. `GL3.check` looks at the first few pictures, and if there's
  nothing in them steps down (`how`: plain 8-bit targets, then no antialiasing, then straight onto the glass) and starts again.
  `tryPaint` asks the same question before the first of them, with a tiny one of its own. (`__how` = 0 to 3 starts it on one.)
- Some get the shadow map's own comparing wrong (every pretend iPhone: all of the floor comes out in shadow). `tryShadows` tries it on a
  tiny one before the shaders are made: `shWay` 0 the chip compares, 1 we read the depths and do it (`SMREAD`), -1 no map at all, and
  `Scene3.smear` paints the men a soft one each. `#game3d`'s `data-how` and `data-sh` say what a phone ended up with.
- **One broken dot blacks out the picture** (or leaves a white spark): the glow and the blur spread it everywhere. They come from `pow()` of a
  hair less than nothing (`dot(n, v)` can be 1.0000001: clamp it) and from in-between values along the edge of something thin right up against
  the lens, which can come out at a million (`vO` and `vC` are clamped for it). `whole()` in gl3.ts keeps them out of the glow and the blur.
  The software renderer here forgives a `pow()` like that; a phone doesn't.
- Light in the air (lamps, headlights, searchlights) is `Geo.beam`, made of `HAZE`: strongest at the lamp, gone by its end and along its
  outline from wherever it's looked at. A see-through cone of one strength ends in a hard line. And what's added to the picture fades by how
  much light it is, not by how see-through: 0.3% of a floodlight is still a line in a night sky.
- Texture units: 0 the mesh's own, 1 noise, 2 light map, 3 shadow map, 4-6 the players, 7 tracks in the snow, 8 the goalies' masks. A
  phone has to have sixteen, and WebGL1 ones only eight.
- Glossy floors: `GL3.glossFloor` (floor, mirrored players under it, floor again at 1 - k); strength per surface in `GLOSS`.
- There's never ground under the floor, nor plain ground under the painted sort: `skirt()` (`setdress.ts`) lays it with a hole in it.
  Two big flat things a hair apart, and a software renderer (this one, Android's emulator) shows the wrong one in patches or hides
  the street for good; and a phone would paint half the picture twice (a sixth of the work at the plainest setting).
- Sets (`setdress.ts`) go up once their pack arrives, over plain scenery the scene starts with. Corners behind the far net get
  the best of it: that's where the camera looks.
- The held ball is oversized and unlit from the stands, real size and lit close up (`nearCam`).
- Nothing big on the floor in one piece: a triangle that runs from in front of the lens to well behind it goes missing on some phones
  (a black hole at your man's feet on Android's emulator). `build()` lays the floor in squares of four feet or less.
- Judging a still: the follow camera is a spring. If you jump the sim ahead, let it settle before you decide it frames badly.

## The men

- Drawn on the GPU (`src/game/crew3.ts`, WebGL2): `figure()` works out joints, `bones()` turns them into a row
  of a float texture, `dress()` fills in colours and kit, `wear()` lists his meshes at the right detail level. Without the
  pack or WebGL2 the same joints go to `tubeMan()`. Everything else (props, cup, ball, rings) goes through `Geo`.
- `BONES` is one list kept in two places, crew3.ts and `tools/blender/crew.py`, in the same order (a test compares the pack with it).
  A new bone means every mesh in the pack again: `tools/blender/README.md`, which also says what the bake needs watching for.
- Jersey and helmet designs are painted by the shader (`CUTS` and `jersey()` in crew3.ts; `cut` / `lid` in `TeamDef`), and so
  are gloves and arm pads (`glove()`, `guard()`; the blocks on them are `C.PLATE`, picked in `dress()` to stand out from the glove).
  White kit is held back a little (`kept()`): at full white the folds burn away under the lights.
- What has a shirt over it counts as a bit further off than it is (`under` in the crew shader: the top of his shorts, an arm up its sleeve),
  so it can't show through the cloth when he bends. The back of a triangle is the inside of a shirt only if its normal looks away as well:
  cloth pinched flat under an arm turns a few of them over, and they came out as dark splinters.
- Goalie masks (`data/masks.ts`, 21 of them): the shell is painted on a canvas (`game/maskart.ts`: front, sides and top in one picture,
  cracks and tape over it) and the ears, horns, fins and crowns are meshes (`tools/blender/masks.py`). `Scene3.paintMasks` puts the two
  goalies' in one texture; the crew shader's `mask()` does what lights up or moves. `TeamDef.mask`.
- Every crew has a hat you can earn (`tools/blender/hats.py`, `TOPS` 8 to 17 in `data/looks.ts`). They paint themselves in the owner's
  colours (`own`) and keep his hair down or hide it (`shut`). Only ever add to the ends of the lists in looks.ts: saves store numbers.
- A goal: his mates run to spots round him (`mobSpot`), the other lot walk off with their heads down (`trudge` in sim.ts). A goalie who's
  lost his mask is `kit(3).z` = 19 in his row; 20 and up is which of the two painted ones he's got on.
- Bare heads (`tools/blender/heads.py`, `data/looks.ts`): haircuts, beards, caps and shades are meshes; stubble, fades, brows, face paint
  and tattoos are the shader's. The mouth opens and the eyes look about and blink without any bones. Beards come in one cut per face
  (`fit` in `BEARDS`).
- `src/game/stance.ts` is how a right-hander holds himself, as keyframes in seconds; `handed()` turns it over for a lefty. `figure()`
  blends into them through `this.pose[id]`.
- A hit has two sides to it. The man who lands it goes through him for half a second (`through()`, set off by `fx.ram`: shoulder, hands,
  back foot off the floor), and the man who takes it comes off his feet (`fx.fly`: 0.5 just off them, 1 in the air, 2 head over heels),
  turned (`P.way`) so that he goes down the way he was sent. Both are in it the very frame it lands (`snap`), with no easing in.
- Nobody pops up off the floor. The last third of a second he's down (`up` in the `down` branch of `figure()`) he's already on his way: off his
  back he sits up first, off his front he pushes up onto a knee, and the stagger after it (`rose`) carries on from there. A pose made by hand
  with `PS.DOWN` needs `stT: 1`, or it's a man getting up.
- A ground ball is his before he's on top of it, so he has to be down early: `digAt()` starts him sooner the faster the two of them are closing.
- A save's made with the stick: from the moment it's let go `passing()` knows where the shot will come past the goalie, and the head of his
  stick goes there (`incoming()`, the `stop` branch of `figure()`). One that's going in beats it by a hand's width, one that isn't stays in it.
  BARRAGE's goalie uses the same arms (`put`). Online guests aren't told where it's headed (`out` is unset): theirs follows the ball.
- What comes off a goalie (`OUT.REBOUND`) or off the iron is out in front of him, and for `SPILL_T` it's anybody's but his. Without that he has
  it back in the same breath, every time, and nobody ever gets a second go. (Measured: five or six a game, a good third won by the shooters.)
- SHOOT with one loose in front of their net and your man on his way to it (`looseInFront`, within 10 ft) isn't a poke: it's armed for
  `BACK_IN`, and it goes straight back in as he scoops it. A tap up to `BACK_IN_LATE` after he's got it does the same. The shot says ` dug`, never
  ` qs` or ` snap`: nobody passed it to him, so it counts for no one-timer, no style and no assist. The better computer crews do it to you as
  well (`PUT_BACK`, by level): without that the top level's a good deal easier for anybody who lives in front of the net.
- A plan (`tac`: yours from the pause menu, theirs when it's late and they're up or down) changes how it's played, not who wins. PRESS: a second
  man comes for whoever's got it (`TRAP`; you're the second one if you're there already), your own men go for it in earnest, and once it's
  beaten they get better looks (`shotProb`). PACK IT IN: everybody home. CRASH NET: three go to the net once it's let go, where it's two as a
  rule and one with SPREAD. At All-Star every one of them wins between 66% and 76% of 128 games; there are 9.6 goals in one with PRESS, 7.4 as
  a rule and 7.0 with PACK IT IN. CRASH NET and PRESS used to be traps that cost you a goal a game. Touch one and measure it: `PLAN=1,0` (defense,
  offense) in front of `scripts/bot.ts`.
- A loose ball has a white ring on it, drawn on the glass over everybody's backs (`anybodys` in render.ts). Yellow is you, cyan's the man you'd
  pass to, red's theirs with it, orange is your man: white is anybody's. Where there's snow on the floor (`snowy`) the plain ball is the
  orange one (`SNOW_BALL`), here and in BARRAGE: white on white can't be played.
- A dive lands `LEAP_LAND` out from the line, across the front of the goalie. Nearer than that he goes through his legs.
- A word over a man (`popups()`) never stands on him once there's a newer one about him.
- The stride in `figure()` comes from ground speed (`stride()`), so feet never skate; `P.ax / P.ay` lean the body into
  starts, stops and cuts. New poses: set `B` (lower hand), `d` (stick direction), `lean`, `crouch`, `kn` / `k1` (knees).
- See-through bodies: `ghA` per player. In open play a man only fades (to 50% at most) while he's between the lens and something you
  need: the ball, whoever has it, your own man, the one you'd pass to. Replay and goal cams fade only a man standing between the lens
  and the scorer, goalies hardly at all; after a goal any of the beaten lot the lens comes close to (30% of the picture's height) clears
  right out. Under 30% seen a man's shadow goes with him. Never ctrl, carrier, pass target or scorer, and never the goalie in the dive camera.
- One man at a time calls for the ball (`calling`): the one with the most room and a clear lane. Two arms up is a celebration.
- Menu portraits (`portrait()` in render.ts) render the same models through a second, alpha WebGL context and a bare `Scene3`
  (`bare = true` skips the arena; `studio()` frames one player), then `drawImage` into the 2D canvas. Without WebGL or models they
  fall back to the 2D sprite.

## Camera

**Default is the 3D view**: behind the play looking up the floor, your goal to attack at the top of the screen. It closes in round the
ball as far as everybody who matters still fits (`Scene3.keep` from `Match.inShot`, `snug`): nobody level with the ball or ahead of
it may leave the picture, and it eases rather than jumps except at whistles (`recut`). The man you're pointing a pass at gets a place
before any of them, all of him, if standing a bit further back will do it; if he's right behind the lens nobody moves for him and his
name's on the edge of the glass instead (`Renderer.offGlass`, the same for your own man's arrow). A tablet may stand back further. It
leans away from whatever's behind the buttons, too: `Controls.men` thins out a button with somebody worth passing to under it. `Renderer.use3d()`
turns it on (Settings → 3D camera); with no WebGL, or the setting off, the old 2D sideline view below is used.
- GL axes are (sim x, height, sim y). Everything but the men, the crowd and the city is CPU-built triangles: `Geo.tube / ball / box / quad`.
  Static arena batches are built once in `Scene3.build()`.
- Shadows are a shadow map (flat ones squashed on the floor through a stencil in WebGL1). Boards and glass are culled
  from outside so the camera can sit over the end boards when you defend deep.
- The 2D canvas sits on top, transparent, for HUD, labels and touch controls. Anything placed
  on the floor from 2D must go through `Renderer.pt(x, y, z)`.
- **The stick is in screen axes** (`Controls.read`: `my: -1` is up the floor, `mx: 1` is +y) and is turned in `Match.toSim`. The sim
  only ever sees floor directions. Shot aim: `Input.ay / az` from the aim pad (`Controls.aim()`, thumb slid on SHOOT);
  the spot starts on the open side (`Match.aimCur`) and the thumb moves it from there. HUD: `Renderer.shotUI`.
- Camera modes (from `Match.render`, numbers in `Scene3.follow`): 0 attack, 1 defend, 2 replay (`cine.ts`), 3 goal (swings round the
  scorer until the replay at +2.4 s; each replay camera has a few seats, `NETS` and `LOWS`, and takes the first with a clear view), 4 face-off, 5 the dive, 6 one-on-one with your goalie, 7 Rapid Fire, 8 Barrage (from behind your own cage) and Six Down (from out front). `scene.camOverride` puts the
  lens where you like.
- Tips along the bottom: `TIP_ON` in `match.ts` says which only mean something while you (or they) have the ball; they go when it does.
  `WHY` is what a whistle was for, said in the first few games.
- Screen discipline: big banners (`banners`) are compact slanted plates and hide the small pop-ups while up (the front of
  `fx.banners` is the one that's up and counting; one that's waited more than 1.2 s behind it is never shown); controls fade to 30%
  while play is dead, the HUD and minimap hide during replays, the player name hides outside open play and while charging, and
  buttons with an empty label are not drawn (taps still count). Small print over the crowd goes on a plate.

The 2D fallback: the renderer has two projections, switched by `Renderer.persp` (Settings → Broadcast camera, default on).
Broadcast is a real perspective from a sideline camera: use `X(x, y)`, `Y(y, z)` and `S(y)` (pixels per
foot at that depth), never `cam.z` directly for anything on the floor. Flat images go on the floor through
`warp()` (row strips) and circles through `floorArc()`. Constants PD / PHK / PKZ at the top of `render.ts`
set distance, height and how tall things stand. Portraits and the old overhead look use `persp = false`.

## The store film

`scripts/trailer.cjs` films the real game with its own clock, one frame at a time, so it's smooth however slow the machine;
`scripts/trailer-scenes.cjs` is what's in it: each shot is a page or a floor, a camera, and a script of who does what when. `shoot <scenes> <dir> draft`
is a quick look (a third of the frames), `dry` prints what happens without drawing anything, `cut` puts the sound on and makes the file.
Lengths are in beats of the game's own music.

## Gotchas

- `step()` mutates `s.ev` in place; copy events if you keep them (the host does, for snapshots).
- A whistle hands the ball straight to the nearest player of the team getting it (no placed restart).
- Runners are physically kept out of both creases, so "crease violation" never needs a whistle.
- Goals are decided when the shot is released (`b.out`), then played out. Loose balls bounce off the
  goal frame and can't roll in.
- The match loop runs at most 6 sim ticks per rendered frame: on a very slow device the game slows down
  rather than skipping.
- `Match.render` blends players and ball between the last two sim ticks (`prev`, `snap()`), so drawing runs
  up to one tick behind the sim; replays and the online guest skip this.
- `cfg` holds functions in drills and Rapid Fire, so a state can't be `structuredClone`d whole: do everything but `cfg`.
- GitHub Pages is published by `.github/workflows/deploy.yml`, from `main` and nowhere else (Pages turns any other branch down).
