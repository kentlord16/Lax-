# Concrete Lax

Gritty arcade **box lacrosse** for phones. Five runners and a goalie a side, boards all the way round,
chain-link and graffiti instead of luxury boxes. Built to play like the old street-sports games: fast,
loud, and a little mean.

- **Play Now** against the CPU on four difficulties (Rookie, Pro, All-Star, Legend), league or street rules
- **Street Circuit**: beat ten crews on their own floors, unlock venues, poach their players
- **My Crew**: rename and recolour your team, create players, spend winnings on upgrades
- **Online**: find people by name, keep a friends list, challenge them, or get a random opponent
- Six venues, goal replays, a GRIT meter that lets your whole crew go off, daily bounties
- Fights: after a big hit you can drop the gloves for a first-person boxing bout (jab, haymaker, block, slip)
- Every sound and every pixel is generated in code. There are no art or audio files to license.

## Run it

```bash
npm install
npm run dev        # game at http://localhost:5173
npm run server     # online server at ws://localhost:8787 (only needed for Online)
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

Hold SHOOT while a pass is in the air to quick-stick it. The flame button appears when GRIT is full.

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

See [ONLINE.md](ONLINE.md). Short version: host `server/server.mjs` anywhere that runs Node
(a Render blueprint is included), then set the address in the game's Settings or as the
`VITE_SERVER_URL` build variable.

## Real sounds

Everything is synthesised by default. To drop in recordings, see [AUDIO.md](AUDIO.md).

## Phone builds (App Store / Play Store)

The web build wraps cleanly with Capacitor:

```bash
npm i @capacitor/core @capacitor/cli @capacitor/android @capacitor/ios
npm run build
npx cap add android      # and/or: npx cap add ios   (iOS needs a Mac with Xcode)
npx cap sync
npx cap open android
```

Lock the app to landscape in the native project (Android: `android:screenOrientation="sensorLandscape"`
on the activity in `AndroidManifest.xml`; iOS: tick only the two landscape orientations in Xcode).

## Where things are

```
src/sim/      the game itself: pure state + step(), no DOM. Rules, physics, CPU brains.
src/game/     presentation: canvas renderer, effects, synth audio, input, match loop, netcode
src/ui/       menus (plain DOM)
src/data/     the ten crews and the player generator
src/store.ts  save data, economy, bounties
server/       online lobby + relay (Node, ws)
scripts/      balance tools (CPU v CPU stats, scripted-human v CPU)
```

`CLAUDE.md` has notes for whoever (or whatever) works on this next.
