# Online play

## Phone to phone (the default, no server)

With no server address configured, ONLINE plays phone to phone over WebRTC (`src/game/p2p.ts`, PeerJS).
The free public PeerJS broker (0.peerjs.com) only introduces the two phones; once they're connected it's
dropped and the game runs straight between them, the same host-authoritative stream as below.

- **Quick match**: each searcher claims the lowest free slot id (`concretelax-v4-q0` … `q5`) on the broker.
  A slot that's already taken has somebody waiting in it, so the newcomer calls them. Claiming answers
  at once; dialling an empty id takes the broker ~5 s to refuse, so the search never dials blind.
  While it looks you're out on a floor shooting around (`src/ui/wait.ts`); the pause button offers a game against
  the computer instead. The search keeps running either way, and the game takes over the moment somebody turns up.
- **Play a friend**: MAKE A ROOM gives a four-letter code (`concretelax-v4-f<CODE>`), kept in the corner while you shoot
  around; SEND IT shares `?join=CODE`, which opens the game and dials straight in. Rooms can carry an in-game cash stake and house
  rules (league, 3 ON 3 or shootout), sent with the deal.
- After a game the line stays open for REMATCH. A heartbeat calls the other phone gone after 7 s of silence.
- Bump `P2P_PROTO` and the id prefix together when the wire format changes, so old and new builds
  don't pair.
- Strict networks (some carriers, some office Wi-Fi) may need a TURN relay; PeerJS's default list is used.
  If a pair can't connect, the message suggests Wi-Fi or swapping who hosts.
- Dev: `localStorage['lax.p2p'] = '1'` forces phone-to-phone on localhost, and `lax.p2pBroker` takes JSON
  PeerJS options to use a local broker (`npx peerjs --port 9000`).

## With the lobby server

The server adds names, friends lists, search and the Elo ladder. It needs one small server (`server/server.mjs`). It does not run the game. It keeps names and
friends lists, pairs people up, and passes messages between the two phones in a game. The game is
simulated on the host player's phone and streamed to the other one.

## Host it (about ten minutes, free)

**Render (easiest)**

1. Sign in at render.com with GitHub.
2. New → **Blueprint** → pick this repo. It reads `render.yaml` and creates a web service called `concrete-lax`.
3. When it's live you get an address like `https://concrete-lax.onrender.com`. The game address is the
   same thing with `wss://` in front: `wss://concrete-lax.onrender.com`.

Any other Node host works the same way (Fly.io, Railway, a VPS): run `node server/server.mjs`;
it listens on `$PORT` (default 8787) and answers plain HTTP with "ok" for health checks.

## Tell the game where it is

Pick one:

- **For everybody (recommended):** in the GitHub repo, Settings → Secrets and variables → Actions →
  **Variables** → new variable `VITE_SERVER_URL` = `wss://concrete-lax.onrender.com`. The next deploy
  bakes it in.
- **Just your phone:** in the game, Settings → Online server, paste the address.

Local development needs neither: the game looks for `ws://localhost:8787` when opened from localhost.

## Things to know

- Free hosts sleep when idle. The first connection after a quiet spell can take 30 to 60 seconds.
- Names, friends and win/loss records are saved to `server/data/users.json`. On free hosts that disk
  is wiped on redeploy. Mount a persistent disk and set `DATA_DIR` to keep them, or move to a real
  database later.
- Records and the ladder: a game counts when both phones report the same winner. Walking out (or
  dropping) before the final horn counts as a loss once the other side reports the win. The ladder is
  an Elo rating (start 1000, K 48 for the first ten games, then 32) over those games; the LADDER tab
  shows the top 50. The rank badge next to a name is the REP that player's phone reports.
- Challenges can carry a cash stake (up to $1000 of in-game cash, never real money). Both phones hold
  the stake when the game starts and the winner's phone pays out both. A server from before stakes
  existed simply drops the field and the game is played for nothing.
- Friend links: SHARE (results, title cards) and SEND YOUR LINK (Friends tab) add `?f=<your id>` to the
  game address once you have an online name. Whoever opens it gets you added on their next trip online,
  and a server with this feature adds them to your list too and tells you they joined. An older server
  makes it one-way. After an online game, REMATCH re-challenges the same player at the same stake.
- Identity is a random id + secret saved on the device. Clearing browser data makes a new account.
  There are no passwords or emails.
- Cheating: the host's phone is trusted. That is fine among friends and not fine for ranked play.
  Moving the sim onto the server (it is already a pure module, `src/sim`) is the fix.
