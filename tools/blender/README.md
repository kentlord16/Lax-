# Models

Everything is built procedurally in Blender (no hand-made or third-party assets) into two files the game fetches at
start-up:

- `public/models/crew.bin`: the players (bodies, kit, helmets, sticks, faces, hair) with baked fold and stitch detail.
- `public/models/props.bin`: rinkside props and the crowd.
- `public/models/bag.bin`: the gear bag on its own, fetched only when there's one to open.

Until they arrive (or on a card without WebGL2) the renderer falls back to a simple tube-and-ball figure.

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
$PY $B/crew.py -- extras work        # face, hair, sticks
$PY $B/crew.py -- pack work /path/to/repo/public/models/crew.bin
```

Each step takes about a minute; `sk` and `gk` can run side by side. When only the weights, looseness or paint coordinates
changed, `again work sk` rewrites the meshes from the last bake in a couple of seconds.

| File | What it makes |
|---|---|
| `shape.py`, `sdf.py` | the toolbox: lofts, rounded boxes, remeshing, thinning, distance-field modelling |
| `skater.py` | rest pose, limbs, gloves, shoes, and the cloth simulation for jersey and shorts |
| `goalie.py` | chest and shoulder pads under a big jersey, leg boards |
| `lids.py` | helmet and goalie mask shells, liners, wire cages |
| `face.py`, `hair.py`, `stick.py` | the face behind the cage, flow and beards, the stick with its strung pocket |
| `crew.py` | light meshes, unwrap, bake, bone weights, and the file format (described at `pack()` and `rec()`) |

How a player is drawn (`src/game/crew3.ts`): the meshes stay on the card. Each frame a man is one row of a small float
texture (bones, colours, how his cloth is swinging) and everyone sharing a mesh goes out in one draw. Colours, the jersey
design (`TeamDef.cut`), numbers, names, sock stripes, tattoos and helmet paint are done in the shader from two numbers per
vertex: a zone/part code and a pair of paint coordinates. So a new jersey design is a few lines in `jersey()` there, with no
new model.

Bones follow the same joints the sim's poses compute (`Scene3.figure()`). The jersey has four bones of its own: `cap*`, the
shoulder, turns half as far as the arm, and `slv*`, the sleeve, turns with the arm but not its twist.

## Props and fans

```sh
bl/bin/python tools/blender/append.py -- public/models/props.bin all     # everything, from scratch
bl/bin/python tools/blender/append.py -- public/models/props.bin cup     # adds or replaces prop_cup
```

- `fanA` / `fanB` / `fanC`: crowd fans standing, arms up and clapping (`crowd.py`), baked into the stands at arena build;
  `fanAlo` / `fanBlo` / `fanClo` are lighter cuts for the back rows.
- `prop_bench`, `prop_stool`, `prop_crate`, `prop_table` (`props.py`): rinkside furniture, rigid, painted
  with prop zones (metal, team colour, rubber, white, team trim, wood). Seated subs and a man in the
  box are the player meshes in a sitting pose (`scene3d.ts` `sit()`).
- `prop_lamp` (`props.py`): floodlight mast with footing, ladder, service deck and a bank of eight lamps.
  It is 49 ft tall, past the pack format's 16 ft position range, so it ships at quarter scale and is drawn at 4x.
  Zone 6 (lamp glass) is drawn unlit.
- `prop_goal` (`props.py`): the net frame, posts and crossbar bent from one pipe with welded corners, a swept-back
  base, foot plates and white net hooks. The net itself stays procedural so it can balloon on a goal.
- `prop_bleach` (`props.py`): a 20 ft run of one bleacher row (ribbed planks, painted nosing, seat on brackets,
  riser sheet). `scene3d.ts` stacks runs into stands, stretching each a little along the row to fill the side.
- `prop_sclock` (`props.py`): a shot clock for the end glass: bevelled housing on two brackets, bezel, face and a
  horn. The digits are not in the mesh: `scene3d.ts` draws them each frame as seven-segment bars from the live
  shot clock, unlit, with the dark segments faintly showing, flashing in the last five seconds.
- `prop_glight` (`props.py`): the goal light between the clocks: base, neck, a lens and dome in a wire cage. The lens
  (zone 6) is recoloured every frame, dark red until a goal, then spinning bright red.
- `prop_cup` (`props.py` `cup()`): the Street Cup. A lathed bowl with a rolled lip on a knotted stem, two looping
  handles, an octagonal plinth with a white name band (zone 3) and a team-trim band round the bowl. Hoisted at
  the horn of a won cup final (`scene3d.ts`, `lift`).
- `prop_barrel` (`props.py` `barrel()`): a burn barrel, lathed drum with rolled hoops, a paint band (zone 4), a
  charred bed and logs. Set out past the corner boards in the street arenas; the flames, glow and embers are live.
- `prop_speaker` and `prop_woofer` (`props.py`): a sound-system stack (bass bin, mid-top with a horn, crew-colour
  stripe) behind each end, and its woofer cones as a separate mesh that the game pumps on the beat, harder with the crowd.

## The gear bag

```sh
bl/bin/python tools/blender/append.py -- public/models/bag.bin bag     # about twenty seconds
```

- `prop_bag` / `prop_bago` (`bag.py`): a duffel sewn from a tube of cloth, blown up and dropped on the floor by the cloth
  simulation so it slumps and creases where the straps and the zip hold it. The same points in the same order, zipped and
  open, so the game can pull it from one to the other. Painted with prop zones: body (1), webbing (2), lettering (3),
  trim (4), metal (0) and the light in its mouth (6). `src/game/bagshow.ts` has the colours for each of the four grades
  and moves it: the drop, the squash when it's thumped, and the light coming out of the top.

## The app icon

```sh
bl/bin/python tools/blender/icon.py -- /tmp/icon.png 1024 64        # Cycles, about a minute and a half on four cores
python3 tools/blender/icon_pack.py /tmp/icon.png public store       # needs Pillow and numpy
```

`icon.py` poses the game's own face sculpt (`face.py`) and stick (`stick.py`) in a finer helmet; `icon_pack.py` cuts it out
over the burst and writes every size, pulled back for Android's round mask.
