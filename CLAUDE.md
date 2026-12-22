# Notes for the next session (Opus or anyone)

Concrete Lax is an arcade box lacrosse game: TypeScript + Vite, a small hand-rolled WebGL layer with a Canvas 2D
HUD on top, no framework. The only assets are the player and prop packs (`public/models/`, built by Blender scripts).
Read `README.md` first for what exists. This file is how to work on it without breaking the feel.

## Ground rules

- **The sim is pure.** `src/sim/*` has no DOM, no audio, no `Math.random` (it uses the seeded `rnd(s)`).
  It talks to the presentation layer only through `s.ev` (events emitted each `step`). Keep it that way:
  the online guest renders from snapshots and never runs the sim, and the balance tools run it headless.
- **Team 0 attacks +x, team 1 attacks -x.** Player ids 0-5 are team 0, 6-11 team 1; index 5 / 11 are goalies.
  The online guest's view is mirrored in `src/game/codec.ts` so every player sees themselves as team 0.
- Units are feet and seconds. The floor is 200 x 85.
- Any new sim state the guest needs to *see* must be added to `pack`/`unpack` in `codec.ts`.
- Everything visual except the Blender packs is drawn in code (`src/game/render.ts`, `scene3d.ts`, `arenas.ts`).
  No images. The packs are rebuilt from `tools/blender/` (see that folder's README).
- The owner asked for: EA NHL/FIFA-style play adapted to box lacrosse, the gritty feel of the old
  street-sports games, mobile first, fun and moreish. Original names and art only: do not copy real
  leagues, teams, players, or another game's characters/branding.

## Commands

```bash
npm run dev                      # vite dev server
npm test                         # rules + codec + balance (CPU v CPU must stay sane)
npx tsc --noEmit                 # types
npx vite-node scripts/probe.ts 8 4 5 2   # CPU v CPU stats: games, teamA, teamB, level
npx vite-node scripts/bot.ts 6           # scripted "human" v CPU at each difficulty
npm run server                   # online server on :8787
```

In dev builds `window.__m` is the running `Match` and `window.__dev` has `play`, `TEAMS`, `ARENAS`, `save`.
Handy for forcing states from the console or Playwright (e.g. `__m.s.grit[0] = 1`).
Chromium + Playwright are preinstalled in Claude cloud sessions: screenshot at 844x390 (a phone in landscape).

## Tuning knobs (where the feel lives)

| What | Where |
|---|---|
| Chance a shot scores | `shotProb` in `src/sim/util.ts` (low base; most of the odds come from how far the shot line misses the goalie) |
| Goal size, aim reach, aim height | `GOAL_HALF`, `GOAL_H`, `AIM_REACH`, `aimHeight` in `src/sim/types.ts` (goals are oversized on purpose; a picked corner beats auto-aim, which only goes 70% as wide) |
| Run feel | `movePlayer` in `src/sim/sim.ts`: cuts against momentum get up to ~1.4x accel, braking 84; charging runs at 0.7 |
| Stick response | `Controls.read` in `src/game/input.ts`: 0.12 dead zone, full jog at 72% travel, sprint past 90% |
| Pass buffer / scoop assist | `s.bufA` (0.22 s, only while a pass is coming to you); steered player scoops from 3.2 ft vs 2.7 |
| Pump fake | `pumpFake` in `src/sim/sim.ts`: human tap under 0.14 charge; goalie lurches 1.7 ft toward aim side and staggers; reuses `cdCheck` as cooldown |
| Camera look-ahead | `lead` in `Match` camera block (±9 ft x, ±5 ft y, eased) |
| Pass target / switching | `s.ptg` sticky target (+0.45/0.6 hysteresis in `passTarget`); `switchCtrl` picks by stick direction when held past 0.55 |
| Defensive assist | `s.idle`: human defender's stick idle 0.7 s → AI mark movement at 60% |
| Lane swing | pick-offs in `ballTick`: a defender mid-CHECK reaches 3.7 ft (vs 2.9) and gets +0.18 |
| Shielding | `resolveCheck`: checker in front of carrier +0.05, behind −0.08 (not while winding up) |
| Input buffers | `humanIntent`: `bufA` 0.25 s for a pass pressed while dodging/staggered, `bufC` 0.2 s for dodge |
| Call for the ball | `it.call` (PASS or SHOOT off the ball): any teammate carrier passes unless mid-shot/move; SHOOT held → one-timer on arrival (needs < 45 ft) |
| See-through bodies | `draw` in `scene3d.ts`: `ghA` per player, follow cams fade big low bodies to 50%, replay/goal cams fade only a man standing between the lens and the scorer (never ctrl, carrier, pass target, scorer) |
| Gait | `figure` in `scene3d.ts`: phase rate = speed / stride, so feet don't slide |
| Accuracy / wide shots, shot speed, outcomes | `doShot` in `src/sim/sim.ts` |
| Check and hit success, penalties | `resolveCheck`, `resolveHit` |
| GRIT gain | `addGrit(...)` calls in `sim.ts` (meter is 0..1; active for 10 s) |
| CPU patience, pass/shoot/dodge rates per level | `LV` table and `carrierAI` in `src/sim/ai.ts` |
| Difficulty handicaps | `cfgForDifficulty` in `sim.ts` |
| Speeds, stamina | `movePlayer` in `sim.ts` |
| Shake, hit-stop, banners, words on screen | `events()` in `src/game/match.ts` |
| Economy | `settle`, `upgradeCost` in `src/store.ts` |

Targets used so far for two-minute quarters, CPU v CPU, mid teams: about 45 shots and 13 goals a game,
30% shooting, 3 GRIT activations a side, 3-5 penalties. Re-run `scripts/probe.ts` after touching anything
in the table above. The numbers were tuned by simulation, **not by a human with a phone in their hands**:
the first thing worth doing is playing ten games on a real device and adjusting.

## Known gaps, roughly in the order I'd do them

1. **Hands-on feel pass.** Shot-meter timing (0.8 s wind-up, green zone is the last 20%), check/hit ranges,
   camera lead, button sizes. Nobody has thumb-tested this yet.
2. **Online hardening.** Host-authoritative with 30 Hz snapshots and dead reckoning on the guest; the guest
   feels its own input one round trip late. Add client-side prediction for the guest's controlled player
   (or run the sim on the server: it is already headless). No reconnect mid-game.
   Face-off reaction is not latency-compensated for the guest. Phone-to-phone (`p2p.ts`) is the default
   when no server is set; see ONLINE.md. Quick match only finds people searching at the same time.
3. **Playoffs** for the weekly league (`src/league.ts`).
4. **Line changes / fatigue / goalie pull**, delayed penalties, majors.
   **Fights exist** (`src/game/fight.ts`, first-person boxing; triggered in `Match.maybeFight` after a big
   hit, max 1 a game (10% after a big boards hit, 2.8% after other big hits, 75 s grace, 70 s after a decline: about one game in three gets an offer), solo games only). The bout runs outside the sim; `fightResult` in `sim.ts` banks it
   (both sit 30 s, winner gets full GRIT and the ball). Not yet online: it would need the bout state
   relayed to the guest. Tuning tables (TELL/GAP/STUN/REACT) are at the top of `fight.ts`; untested by hand.
5. **Set plays and picks** for the CPU offence; man-down defence is just man-to-man minus one.
6. **Teams swap ends** each quarter (they don't now, to keep "you attack right" simple).
7. **Art pass.** Players are procedural stick-and-capsule figures; an illustrator's sprite sheet would lift it.
   Hook: `drawPlayer` in `render.ts` takes position/facing/state and is the only thing to replace.
8. **Audio pass.** Synth is serviceable. Real recordings drop in via `public/audio/manifest.json` (see AUDIO.md).
9. **Native wrappers.** Capacitor config is here but the `android/` and `ios/` projects are not generated. STORE.md has
   the checklist.
10. **Accessibility / options**: colour-blind kit contrast check, button remapping.

## Newer mechanics (where they live)

- **Penalty shots**: a foul from behind on a man in alone (`clearChance`) calls `penalty(..., victim)` →
  `s.ps`; `setupPenaltyShot` / `psTick` in `sim.ts` run the one-on-one, then a draw at centre.
- **Behind the back**: a quick release while running away from the net (`awayFromNet`, `BTB_MAX`) in `doShot`.
- **Lay-out shot blocks**: HIT in a winding-up shooter's lane (`blockLane` in `util.ts`) → `startLay`;
  a `PS.HIT` with `p.lay` set blocks wider in `ballTick` (a shot picked high goes over). CPU rate `LV.layRate`.
- **3 ON 3** (`cfg.three`): best three runners play, the rest sit in the box; `s.gold` makes the next goal count two.
- **Friend challenges**: `Challenge` + `challengeLink` / `takeLinkParam` (`?ch=`) in `store.ts`,
  `challengeModal` / `challengeFor` in `ui/game.ts`.
- **Trophies**: `src/trophies.ts` (pure list + `newTrophies`), tallies in `Match.feats`, paid in `settle`.
- **Lob pass**: `doPass` floats a long feed (slower, higher arc) when `laneBlocked` finds a defender in the
  middle third of the lane; pick-offs only happen below 7.5 ft, so it clears him. Event `pass` with `v: 1`.
- **Shootout** (`cfg.shootout`): `s.so` holds each side's attempts; `nextShooter` / `shootoutNext` in
  `sim.ts` reuse the penalty-shot staging (`psPlace`). HUD tally in `Renderer.hud`; packed in the codec.
  Friend rooms carry house rules (`p2p.rules`, `MatchInfo.rules`).
- **Play of the game**: `Match.potg*` scores each goal in a local game and replays the best after the horn.
- **Goal cellys**: `src/data/cellys.ts`, bought with `buyCelly` (store), posed in `Scene3.figure` (`cel`).
  `free` in `figure` lets the lower hand off the stick. After a goal `mobScorer` (sim) runs the crew in on the net side,
  the scorer turns to the lens (`showS`), and `clearSwing` picks how far the goal camera swings so nobody's in the way.
- **HUD small print** over the crowd goes on a plate: `plate` (under a team) and `under` (under the clock) in `render.ts`.
- **Glossy floors**: `GL3.glossFloor` (floor, mirrored players under it, floor again at 1 - k);
  strength per surface in `GLOSS` (`scene3d.ts`), off when the watchdog cuts resolution hard.
- **RAMPAGE**: the GRIT meter runs to `RAGE_AT` (2) if unspent (`addGrit`, slower past one bar). Going off
  at two sets `s.rage[t]` for `RAGE_TIME`: bigger shot, hit and stick-check edges than GRIT, and a goal on it
  empties their meter (goal event `s` gets ` rage`). CPU at lvl 2+ saves up unless it's late (`aiIntent`).
  `rage` is packed in the codec (a bit field after `gold`).
- **Wall spin**: `startDodge` with the ball within 4.2 ft of the boards and moving rolls off them along the
  wall (`boardNormal` in util), staggers whoever is pinning him, adds grit. Event `dodge` with `s: 'wall'`.
  `Pose.dm` in scene3d stretches the roll animation to the longer dodge.
- **Trait rings**: `traitLive(s, p)` (traits.ts) says when a signature trait is doing something; scene3d draws
  a ring in its colour under the player (not in replays).
- **Cup rules** (`cfg.soTie`): level at the end of Q4 starts `s.so` instead of overtime. Tie-break goals go in
  the shootout tally, not the score (`goal()`); `soTally(s)` reads it, `finish` picks the winner from it.
  `MatchResult.so` carries it to the results. Bracket logic in `src/cup.ts`, screen in `ui/cup.ts`.
- **Cup lift**: `Match.o.trophy` (a cup final). Win it and `Match.hoist` / `Scene3.hoist` is your top scorer:
  he turns to the camera (`liftAt`) and pumps `prop_cup` (a Blender prop) overhead, the rest of team 0 pose
  as celebrating, the camera goes to him (goal-cam mode) and the horn is held 6.2 s.
- **Clutch Moments**: `src/clutch.ts` (chapters, stars, `judge`), staged by `stageMoment` (sim) from a
  `Stage`; the match calls `o.judge` each tick and ends early on a verdict (`Match.callIt`).
- **Street Pass / The Drop**: `src/pass.ts` (tiers, rewards, `xpFor`), `src/drop.ts` (crate clock, `rollDrop`);
  store functions `passXp`, `passFlat`, `openDrop`. Cosmetics (`src/data/gear.ts`) feed `Renderer.trail`
  and `Scene3.head`.
- **Ads**: see `ADS.md`. Never put an interstitial before a live online rematch or during play.
- **Tap to pass**: `Controls.takeTap()` (a floor tap off the buttons, or a quick still touch on the stick side);
  `Match.toSim` picks the teammate nearest it on screen (`Renderer.pt`) and sets `Input.to` for a few frames.
  `humanIntent` passes to `inp.to` when it names a teammate. `to` rides in `packInput` (mirrored for the guest).
- **First launch**: title, then the drills (see School), then a first run. Skipping them goes the same way.
- **Style chain**: `s.sty[t]` is a bit mask of `STY` kinds (types.ts) strung together this possession; `style()` in
  sim adds one (once per kind) from ankles, wall spin, a fake that bit, BTB, quick stick, dime, takeaway.
  `setOwner` clears the other side's; `setupFaceoff` and `goal()` clear both. A goal off x2+ fills extra grit and
  its event `s` gets ` styN`; x3+ is called SHOWTIME!. Codec packs both masks into the rage number (bits 2-17).
  HUD chip beside the score (`Renderer` `styN`/`styAt`/`styGone`).
- **Goal flares**: `Fx.flare(pts, cols)` emits team-colour smoke (particle kind 5, a cached soft sprite per colour)
  and spark fountains. `Match.flarePend` places them 0.4 s after a goal on the wall behind the scorer as the goal
  camera will frame him (`Scene3.viewDir(f, t)`).
- **Final horn**: `finalTick` (sim) runs in `PH.FINAL`: winners converge on the last scorer and go `CELEB`, their
  goalie celebrates, losers coast to their bench.
- **Street props**: `prop_barrel` (live flames/glow/embers in `draw`) and `prop_speaker` + `prop_woofer` (cones
  pumped in the `top` batch with `fx.hype`); positions in `Scene3.barrels` / `speakers`, set in `build`.
- **Shot meter**: `Renderer.shotUI` draws the release bar at the bottom and a second, vertical one beside the shooter.

- **Winner Stays On**: `src/run.ts` (pure: perks, foes by game number, `offer`, `bankGame`, daily seed), `src/ui/run.ts`
  (screens), store functions `runStart` / `runGame` / `runBack` / `runClose`. Perks add up into `Mods` (`src/sim/mods.ts`)
  which the sim reads through `mod(s, team)`; every default means "no change". `cfg.first` ends a game at N goals.
  A perk doing its thing emits `perk`. Tune with `npx vite-node scripts/runbot.ts 200 1 smart` (drafting should beat `none`).
- **School**: `src/school.ts` runs five drills over a real `S` with `cfg.drill` set: the script moves the other men
  (`drill.think`), clocks stop, team 0's shots always go in. Three misses passes a drill anyway. `beginSchool` in ui/game.ts.
- **Dares**: `src/dares.ts` watches `s.ev` after each tick (`Dares.see`), one at a time, 4 a game (2 in a run). Paid in
  `settle`. HUD chip: `Renderer.dareChip`. Not online, in clutch moments or shootouts.
- **Going easy**: `save.skid` (losses in a row) feeds `ease()` in sim.ts: about a goal and a half a game at the very most.
  Never with a bet on, on Legend, in runs, challenges or online.
- **Hero stage**: `MatchOpts.hero` makes a demo `Match` a still life: one player close up, two mates behind (`Match.pose`,
  `heroCam`). `heroStage()` is the home screen; `heroOn(..., 'win' | 'loss', arena)` is the results screen.
- **Results**: `postGame` in ui/game.ts. Personal bests (`save.pb`), the closest bounty (`closest()`), rematch as the main
  button (`play(spec, true)` shortens the versus card).
- **Haptics**: everything goes through `thump()` in `src/game/haptics.ts` (Capacitor plugin if present, else `vibrate`).

## Light and picture

- `src/game/light.ts` holds a rig per arena: key light, two coloured back lights, sky/ground fill, fog, exposure, grade,
  bloom, wetness. Keep the key near white: coloured keys make the kits hard to tell apart; put the colour in `r1c` / `r2c`.
- Vertices are 14 floats (`FL` in gl3.ts: position, normal, uv, colour, material flag, occlusion). Materials are the
  constants LIT / UNLIT / SHINY / METAL / SKIN / CLOTH...; the players' per-zone table is `MAT` in crew3.ts.
  Prop occlusion comes from the pack (`tools/blender/ao.py`); the players' is baked into their map.
- Frame: shadow map, scene into a float target (MSAA), then bloom, depth of field (goal cam, replays, hero stage: `OUTF` keeps
  in-focus pixels out of the blur so nobody gets a halo), then `COMP` (tone map, grade, vignette). `gl.q` is 2 / 1 / 0
  (Settings > Graphics: best / auto steps / smooth): 1 lightens the shadows and drops the close-up blur, 0 drops bloom and
  shrinks the shadow map. That's WebGL2; WebGL1 draws straight to the canvas with flat shadows.
- The sculpted face (`face` mesh) is only drawn at the top detail level. The held ball is oversized and unlit from the stands,
  real size and lit close up (`nearCam`).
- Judging a still: the follow camera is a spring. If you jump the sim ahead, let it settle before you decide it frames badly.

## Camera

**Default is now the 3D view** (`src/game/scene3d.ts` on the tiny WebGL layer in `gl3.ts`, no library):
camera behind the play looking up the floor, your goal to attack at the top of the screen. `Renderer.use3d()`
turns it on (Settings → 3D camera); with no WebGL, or the setting off, the old 2D sideline view below is used.
- GL axes are (sim x, height, sim y). Everything is CPU-built triangles: `Geo.tube / ball / box / quad`.
  Static arena batches are built once in `Scene3.build()`; players are rebuilt every frame in `figure()`
  (joints in local feet, two-bone IK for arms and legs, poses per state at the top of the function).
- Shadows are a shadow map (flat ones squashed on the floor through a stencil in WebGL1). Boards and glass are culled
  from outside so the camera can sit over the end boards when you defend deep.
- The 2D canvas sits on top, transparent, for HUD, particles, labels and touch controls. Anything placed
  on the floor from 2D must go through `Renderer.pt(x, y, z)`.
- In 3D the stick is turned in `Match.toSim` (screen up = +x, screen right = +y). The sim still sees floor
  directions only. Shot aim: `Input.ay / az` from the aim pad (`Controls.aim()`, thumb slid on SHOOT);
  the spot starts on the open side (`Match.aimCur`) and the thumb moves it from there. Picking a corner
  high or low adds up to +0.04 to the odds for humans (`doShot`). HUD: `Renderer.shotUI` (goal picture,
  marker on the real net, release bar).
- Camera numbers (distance 62, height 41, look-ahead 14, FOV 36°) are in `Scene3.follow`; replay cam too.
  Camera modes (from `Match.render`): 0 attack, 1 defend, 2 replay, 3 goal (swings round the scorer until
  the replay at +2.4 s), 4 face-off (low behind the draw).
- Juice that lives in the 3D view: nets rebuilt each frame (`buildNet`, bulge from `fx.net`), goal lights,
  crowd flashbulbs when `fx.hype` is high, hit flash from `fx.hitT`, GRIT floor glow, celebration styles
  in `figure()`. 2D extras in `Renderer`: `streaks`, `ballGlow`, `passLane`, `edgeArrow`, `switchFlash`,
  score pop in `hud`, comet shot trail in `trail3`, wind-up push-in (`Scene3.push`).
- Screen discipline in 3D: big banners (`banners`) are compact slanted plates and hide the small pop-ups
  while up; the goal spot (top corner, five hole...) rides in the banner subline. Controls fade to 30%
  while play is dead, the HUD and minimap hide during replays, the player name hides outside open play
  and while charging, and buttons with an empty label are not drawn (taps still count).

The 2D fallback:

The renderer has two projections, switched by `Renderer.persp` (Settings → Broadcast camera, default on).
Broadcast is a real perspective from a sideline camera: use `X(x, y)`, `Y(y, z)` and `S(y)` (pixels per
foot at that depth), never `cam.z` directly for anything on the floor. Flat images go on the floor through
`warp()` (row strips) and circles through `floorArc()`. Constants PD / PHK / PKZ at the top of `render.ts`
set distance, height and how tall things stand. Portraits and the old overhead look use `persp = false`.

## Gotchas

- `step()` mutates `s.ev` in place; copy events if you keep them (the host does, for snapshots).
- A whistle hands the ball straight to the nearest player of the team getting it (no placed restart).
- Runners are physically kept out of both creases, so "crease violation" never needs a whistle.
- Goals are decided when the shot is released (`b.out`), then played out. Loose balls bounce off the
  goal frame and can't roll in.
- The match loop runs at most 6 sim ticks per rendered frame: on a very slow device the game slows down
  rather than skipping.
- GitHub Pages must be switched on by the repo owner once (Settings → Pages → GitHub Actions).
- Players are drawn on the GPU (`src/game/crew3.ts`, WebGL2): `figure()` works out joints, `bones()` turns them into a row
  of a float texture, `dress()` fills in colours and kit, `wear()` lists his meshes at the right detail level. Without the
  pack or WebGL2 the same joints go to `tubeMan()`. Everything else (props, cup, ball, rings) still goes through `Geo`.
- Jersey and helmet designs are painted by the shader (`CUTS` and `jersey()` in crew3.ts; `cut` / `lid` in `TeamDef`).
- The stride in `figure()` comes from ground speed (`stride()`), so feet never skate; `P.ax / P.ay` lean the body into
  starts, stops and cuts. New poses: set `B` (lower hand), `d` (stick direction), `lean`, `crouch`, `kn` / `k1` (knees).
- `Match.render` blends players and ball between the last two sim ticks (`prev`, `snap()`), so drawing runs
  up to one tick behind the sim; replays and the online guest skip this.
- Menu portraits (`portrait()` in render.ts: crew, circuit, versus, recruit, three stars) render the same models through a
  second, alpha WebGL context and a bare `Scene3` (`bare = true` skips the arena; `studio()` frames one player), then
  `drawImage` into the 2D canvas. Without WebGL or models they fall back to the 2D sprite.
