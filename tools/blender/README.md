# Models

Everything is built procedurally in Blender (no hand-made or third-party assets) into the files in `public/models/`:

| File | What's in it | Made by |
|---|---|---|
| `crew.bin` | the players: bodies, kit, helmets, bare heads, hair, headwear, sticks, with baked fold and stitch detail | `crew.py`, `heads.py` |
| `props.bin` | rinkside props and the cups | `append.py` (`props.py`) |
| `crowd.bin` | the people in the stands | `crowd.py` |
| `set.bin` | what stands round each floor: cars, brick blocks, a crane and a ship, pines, a train, a barn's insides | `street.py` |
| `city.bin` | the city on the Circuit map | `city.py` |
| `bag.bin` | the gear bag and The Drop's crate, fetched only when there's one to open | `append.py` (`bag.py`, `drop.py`) |
| `belt.bin` | the league belt, fetched only when somebody's wearing it | `append.py` (`belt.py`) |
| `season.bin` | what each month puts up round every floor, and the small stuff that falls out of people | `season.py` |

A game never waits for any of them. Until the players arrive (or on a card without WebGL2) they're drawn as simple tube-and-ball
figures; the stands, the scenery and the map each have a plain version too. Behind a page, where a man's close up, nobody's on till
he's himself (`Scene3.hush`). What's in a pack is part of its address (`src/game/packs.ts`), so a new one goes out like new code does:
build it, commit it, nothing else to change.

```sh
python3 -m venv bl && bl/bin/pip install bpy scikit-image pillow   # Blender as a Python module, plus what the sculpts use
```

## The players

```sh
mkdir -p /tmp/crew && cd /tmp/crew
B=/path/to/repo/tools/blender; PY=bl/bin/python
$PY $B/crew.py -- sculpt work sk     # sculpt a runner and drop his jersey and shorts on him with a cloth simulation
$PY $B/crew.py -- sculpt work gk     # the same for a goalie
$PY $B/crew.py -- game work sk       # thin him to three detail levels, unwrap, bake folds and shade, weight to the bones
$PY $B/crew.py -- game work gk
$PY $B/crew.py -- extras work        # sticks
for k in 0 1 2 3; do $PY $B/heads.py -- build work/mesh_h$k.npz $k 4; done     # bare heads, haircuts, beards, caps, shades (four shares, side by side if you like)
$PY $B/hats.py -- build work/mesh_h4.npz     # the ten crews' hats
$PY $B/masks.py -- build work/mesh_h5.npz    # ears, horns, fins and crowns for the painted goalie masks
$PY $B/crew.py -- pack work /path/to/repo/public/models/crew.bin
```

Each step takes about a minute; `sk` and `gk` can run side by side. When only the weights, looseness or paint coordinates
changed, `again work sk` rewrites the meshes from the last bake in a couple of seconds. When only a helmet or the mask was cut again,
`lid work sk` swaps it in the sculpts that are there (then `game`), so the cloth stays as it fell. A new bone (`BONES`, here and in
`src/game/crew3.ts`) is one more column of weights in every mesh, so then all of them have to be made again.

| File | What it makes |
|---|---|
| `shape.py`, `sdf.py` | the toolbox: lofts, rounded boxes, remeshing, thinning, distance-field modelling |
| `skater.py` | rest pose, limbs, gloves, arm pads, shoes, and the cloth simulation for jersey and shorts |
| `goalie.py` | chest and shoulder pads under a big jersey, leg boards that hinge at the break over the knee |
| `lids.py` | helmet and goalie mask shells, liners, wire cages |
| `heads.py`, `hair.py` | bare heads for the street, their haircuts (and what still hangs out from under a hat or a helmet), beards, what gets worn on them |
| `hats.py` | the ten hats the crews give away: a bin lid, dog ears, a hard hat, a hood, horns, a fedora, a head lamp, cans, straw, a top hat |
| `masks.py` | what sticks out of a painted goalie mask |
| `stick.py`, `face.py` | the stick with its strung pocket, the face on the app's icon |
| `crew.py` | light meshes, unwrap, bake, bone weights, and the file format (described at `pack()` and `rec()`) |

How a player is drawn (`src/game/crew3.ts`): the meshes stay on the card. Each frame a man is one row of a small float
texture (bones, colours, how his cloth is swinging) and everyone sharing a mesh goes out in one draw. Colours, the jersey
design (`TeamDef.cut`), numbers, names, sock stripes, tattoos and helmet paint are done in the shader from two numbers per
vertex: a zone/part code and a pair of paint coordinates. So a new jersey design is a few lines in `jersey()` there, with no
new model. Gloves, arm pads and the neckband are painted from where a point sits before the bones move it (`glove()`, `guard()`),
so those numbers have to follow the sculpt: `glove()` and `guard()` in `skater.py`, `NECK` for the slope of the neckline.
Everybody's mesh has arm pads; on a man without any, `seen()` puts them outside the picture.

Things that went wrong once, so they don't again:

- A hand can be turned right round from the way its forearm is (a goalie's always is). A glove's cuff hung on the forearm got wrung like
  a wet cloth, so it has bones of its own (`cufL`, `cufR`): the way the forearm points, but round with the hand.
- Blender paints a part's margin over the edge of whatever lies next to it on the map: black cracks in somebody's sleeve. So `bake()` asks
  for none, and `spread()` fills in the gaps afterwards, when everything's there.
- A hole comes out of thinning as a tear, and out of the bake with ragged edges, because its rays catch the walls. So nobody cuts the vents
  in a helmet: `SLOTS` in `lids.py` says where they go, and `vents()` draws them on the map from their exact shape. A seam through one opens
  up as soon as the mesh is thinned, so `unwrap_lid()` lays the outside of a shell out in one piece.
- A triangle that bridges a gap in the sculpt gets baked from the inside and comes out black in the middle of something light. `nicks()`
  finds those, and they take after what's round them.
- The pose he's modelled in isn't one he plays in: a goalie's boards stand in each other there. They only shade themselves.
- A board is stiff between its breaks and bends at the one over the knee, so the weights (`weights()`) and that break (`board()`) go together.
- Thinning for the meshes further away works to a number of triangles. If there are bits in a part that can't be thinned any more (straps, a
  jagged edge, a map cut into confetti), the big smooth piece pays for them: on slower phones a goalie had no guards on from across the
  floor, and an afro was a few splinters. Boards have a mesh of their own for that (`far_board()`), the afro and the locks a simpler shape.
  `pack` looks for it (`lost()`) and writes nothing if somebody's lost a good part of himself.

Two things that spoil a bake: cloth caught between two surfaces that nearly touch (that's why the shorts hang on `legroom()` and
not on his real thighs), and parts too close together on the map (a card's own smaller copies of it run one into the next, and
every seam gets a dark line down it).

Bones follow the same joints the sim's poses compute (`Scene3.figure()`). The jersey has four bones of its own: `cap*`, the
shoulder, turns half as far as the arm (and most of the rest of the way once it's over his head), and `slv*`, the sleeve, turns with the
arm but not its twist. The cuff goes all the way with the arm, his chest and his waist don't move, and in between it's spread out evenly
by the shape of the cloth, not by how the mesh happens to run (`evenly()`), giving at the armpit sooner than out by the cuff. Arms go up
in every celebration: a step in it anywhere under there folds the shirt inside out, and wherever it comes to rest at a line rather than
gently, a stripe across that line is torn into teeth. All but the back of the shirt goes with his thighs just as the shorts under it do,
or they stick out through it in the crouch everybody plays in.

What's printed on a shirt is only as straight as the points under it, so the nearest mesh of a jersey gets more of them where it needs them:
`true_up()` puts the edge of each armhole exactly where it's cut, `stiff()` runs a line of points round the cuff where it's stitched, and
`finer()` splits what a raised arm or a bent waist stretches most. A hem has a lip turned in behind it (`hem()`), which hangs on the cloth
it's sewn to (`hung()`), and for the last half foot the paint coordinate is the distance to the hem (`with_hem()`), so the stitching runs true.

### Bare heads

A head is a handful of sculpted faces (`FACES`), and a haircut, a beard or something to wear is one more mesh over the top of
it (`HAIR`, `BEARD`, `WEAR`); which goes with which is `src/data/looks.ts`. There are no bones in a face: every point carries how
far it travels between a shut mouth and a wide open one, and the eyes are painted on by the shader, so he can shout, blink and
look about. Stubble, fades, brows, face paint and tattoos are paint as well. A full beard and a goatee come in one cut for each face
(`full_a`, `goat_c`): thin at the edges, and open all the way in behind his lips (`gap`), or there's hair in his mouth when he shouts.
His neck belongs to the body (`NECKROWS` in `skater.py`) and has to stay clear of the back of his mouth and of his cheeks up in there. To look at one while you're working on it:
`heads.py -- <seconds> <face>+<hair>+<beard>+<wear>` leaves it in the scene.

Hair (`hair.py`) grows on his skull without the ears on: draped over those as well, every short cut had little wings. Long hair has a second
mesh for under a hat (`locks_u`, `flow_u`, `rows_u`), and what may be left of it there is in `under()`: flat where a brim sits, inside the
wall of a helmet all the way down, and over his ears where it goes over them. Cornrows are painted on, and so is the scalp: the two numbers
in `dark` say how much of it there is.

Everything he wears is painted by how far round his head and up it a point is (`round_him()`). The two ends meet at the back, so a print has
to go round whole there (`TURN`, in the shader as well), or it stops short at his nape.

The crews' hats (`hats.py`) are lofts, lathes and tubes round the same skull. A row in `TOPS` (`src/data/looks.ts`) says which parts of
one take the owner's colours and whether hair shows under it. Add new ones to the end.

## The people in the stands

```sh
bl/bin/python tools/blender/crowd.py -- public/models/crowd.bin
```

Half a dozen fans and a flag, each one mesh in two positions: sat down, and up with his arms in the air. The card slides every
one of them between the two (`src/game/crowd3.ts`), so a goal can lift one end of the place while the other sits on its hands.
There's a lighter cut of each for the back rows.

## What stands round the floors

```sh
bl/bin/python tools/blender/street.py -- public/models/set.bin all         # every piece from scratch
bl/bin/python tools/blender/street.py -- public/models/set.bin car pine    # just those
```

Each piece stands on the ground (y = 0), nose or front along +x. The pack holds nothing further than 16 ft from the middle, so a
big piece is stored small with its scale beside it (`k`). Zones say what it's painted with (`SET_MAT` in
`src/game/setdress.ts`); where the pieces go is in there too, and the painted ground, shopfronts, signs and murals are in
`setart.ts`.

## The city

```sh
bl/bin/python tools/blender/city.py -- public/models/city.bin
```

Ten blocks round a harbour, one mesh each, and lists of where the windows, lamps, signs, roads and chimneys are: the game makes
those itself (`src/game/city3.ts`), because whose colours a block's in and which of its lights are on changes as you play.

## Props

```sh
bl/bin/python tools/blender/append.py -- public/models/props.bin all     # everything, from scratch
bl/bin/python tools/blender/append.py -- public/models/props.bin cup     # adds or replaces prop_cup
bl/bin/python tools/blender/append.py -- public/models/props.bin -barrel # takes one out
```

The file (CLX4) is described at the top of `clx.py`.

- `prop_bench`, `prop_stool`, `prop_crate`, `prop_table` (`props.py`): rinkside furniture, rigid, painted
  with prop zones (metal, team colour, rubber, white, team trim, wood). Seated subs and a man in the
  box are the player meshes in a sitting pose (`scene3d.ts` `sit()`).
- `prop_lamp` (`props.py`): floodlight mast with footing, ladder, service deck and a bank of eight lamps.
  It is 49 ft tall, past the pack format's 16 ft position range, so it ships at quarter scale and is drawn at 4x.
  Zone 6 (lamp glass) is drawn unlit.
- `prop_goal` (`props.py`): the net frame, posts and crossbar bent from one pipe with welded corners, a swept-back
  base, foot plates, and a thin rail behind the pipe that the net's laced to with cord. The net itself stays procedural so it
  can balloon on a goal.
- `prop_bleach` (`props.py`): a 20 ft run of one bleacher row (ribbed planks, painted nosing, seat on brackets,
  riser sheet). `scene3d.ts` stacks runs into stands, stretching each a little along the row to fill the side.
- `prop_sclock` (`props.py`): a shot clock for the end glass: bevelled housing on two brackets, bezel, face and a
  horn. The digits are not in the mesh: `scene3d.ts` draws them each frame as seven-segment bars from the live
  shot clock, unlit, with the dark segments faintly showing, flashing in the last five seconds.
- `prop_glight` (`props.py`): the goal light between the clocks: base, neck, a lens and dome in a wire cage. The lens
  (zone 6) is recoloured every frame, dark red until a goal, then spinning bright red.
- `prop_cup` (`props.py` `cup()`): the Street Cup, a plated trash can on a lump of kerb: the can, its lid and handles, a shield
  for the holder's colours. The four levels are the same mesh in different metals (`src/game/cupshow.ts`). Hoisted at the horn of a
  won cup final (`scene3d.ts`, `lift`).
- `prop_spool`: a cable drum on its side, which is what the cups stand on.
- `prop_barrel` (`props.py` `barrel()`): a burn barrel, lathed drum with rolled hoops, a paint band (zone 4), a
  charred bed and logs. Set out past the corner boards in the street arenas; the flames, glow and embers are live.
- `prop_speaker` and `prop_woofer` (`props.py`): a sound-system stack (bass bin, mid-top with a horn, crew-colour
  stripe) behind each end, and its woofer cones as a separate mesh that the game pumps on the beat, harder with the crowd.

## What a month puts up

```sh
bl/bin/python tools/blender/season.py -- public/models/season.bin all        # every piece from scratch
bl/bin/python tools/blender/season.py -- public/models/season.bin duck gift  # just those
```

The same helpers, zones and coordinates as `street.py`. Where they go and their colors are in `src/game/monthset.ts`.

## The gear bag, the crate and the belt

```sh
bl/bin/python tools/blender/append.py -- public/models/bag.bin bag     # about twenty seconds
bl/bin/python tools/blender/append.py -- public/models/bag.bin drop    # the same
bl/bin/python tools/blender/append.py -- public/models/belt.bin belt   # the same
```

- `prop_belt` / `prop_beltup` (`belt.py`): built flat, then bent, so it comes out buckled round a man and pulled tight between his
  hands. The game colours the metals by division (`BELT_LOOK` in `src/game/cupshow.ts`) and the medal by whose it is.
- `prop_bag` / `prop_bago` (`bag.py`): a duffel sewn from a tube of cloth, blown up and dropped on the floor by the cloth
  simulation so it slumps and creases where the straps and the zip hold it. The same points in the same order, zipped and
  open, so the game can pull it from one to the other. Painted with prop zones: body (1), webbing (2), lettering (3),
  trim (4), metal (0) and the light in its mouth (6). `src/game/bagshow.ts` has the colours for each of the four grades
  and moves it: the drop, the squash when it's thumped, and the light coming out of the top.
- `prop_drop` / `prop_droplid` (`drop.py`): a plywood crate on skids with steel corners, two straps and the stencil on its front, and its
  lid as a piece of its own so it can be blown off. `DropShow` in the same file lands it, rocks it and throws the lid.

## The app icon

```sh
bl/bin/python tools/blender/icon.py -- /tmp/icon.png 1024 64        # Cycles, about a minute and a half on four cores
python3 tools/blender/icon_pack.py /tmp/icon.png public store       # needs Pillow and numpy
```

`icon.py` poses the game's own face sculpt (`face.py`) and stick (`stick.py`) in a finer helmet; `icon_pack.py` cuts it out
over the burst and writes every size, pulled back for Android's round mask.
