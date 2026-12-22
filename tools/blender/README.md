# Player models

The players are built procedurally in Blender (no hand-made or third-party assets) and packed into
`public/models/player.bin`, which the game fetches at start-up. Until it arrives (or if it fails to load)
the renderer falls back to the old tube-and-ball figure.

```sh
python3 -m venv bl && bl/bin/pip install bpy          # Blender as a Python module
bl/bin/python tools/blender/build_player.py -- /tmp/player   # writes /tmp/player.json (+ .blend)
python3 tools/blender/pack.py /tmp/player.json public/models/player.bin
bl/bin/python tools/blender/append.py -- public/models/player.bin face   # the close-up face
bl/bin/python tools/blender/ao.py -- public/models/player.bin            # bake contact shading into every vertex (last)
bl/bin/python tools/blender/preview.py -- /tmp/player.json sk_hi+helm+shoes_sk /tmp/prev   # Cycles previews
```

A new prop can go straight into the shipped pack without rebuilding the players (it lands at the end of the
mesh list, where `pack.py` puts it too, so a full rebuild gives the same file):

```sh
bl/bin/python tools/blender/append.py -- public/models/player.bin cup     # adds or replaces prop_cup
```

What's in the file:

- `sk_hi` / `sk_lo`, `gk_hi` / `gk_lo`: one seamless body each (Skin modifier over a joint graph, then
  Subdivision), cut with exact planes so kit seams are crisp, painted with colour zones (skin, jersey,
  trim, shorts, socks, gloves, number panels) and weighted to 13 bones.
- `helm`: shell, visor, stripe, chin cup, ear bolts and a wire cage, rigid on the head bone.
- `shoes_sk` / `shoes_gk`: lofted sneakers with a sole band, side stripe and heel tab, rigid on the foot bones.
- `fanA` / `fanB` / `fanC`: crowd fans standing, arms up and clapping (`crowd.py`), baked into the stands at arena build;
  `fanAlo` / `fanBlo` / `fanClo` are lighter cuts for the back rows.
- `helm_lo`, `shoes_sk_lo`, `shoes_gk_lo`: lighter versions for distant players.
- `prop_bench`, `prop_stool`, `prop_crate`, `prop_table` (`props.py`): rinkside furniture, rigid, painted
  with prop zones (metal, team colour, rubber, white, team trim, wood). Benches get seated subs posed
  from the same body meshes (`scene3d.ts` `seated()`), which is also how a player serves time in the box.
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
- `hair_short`, `hair_long`, `hair_beard` (`hair.py`): flow out the back of the helmet (tapered locks fanned
  round the head) and a beard behind the cage, rigid on the head bone, drawn from `look.hair` (1 flow, 2 long, 3 beard).
- `prop_cup` (`props.py` `cup()`): the Street Cup. A lathed bowl with a rolled lip on a knotted stem, two looping
  handles, an octagonal plinth with a white name band (zone 3) and a team-trim band round the bowl. Hoisted at
  the horn of a won cup final (`scene3d.ts`, `lift`).
- `prop_barrel` (`props.py` `barrel()`): a burn barrel, lathed drum with rolled hoops, a paint band (zone 4), a
  charred bed and logs. Set out past the corner boards in the street arenas; the flames, glow and embers are live.
- `prop_speaker` and `prop_woofer` (`props.py`): a sound-system stack (bass bin, mid-top with a horn, crew-colour
  stripe) behind each end, and its woofer cones as a separate mesh that the game pumps on the beat, harder with the crowd.
- `stick`: head with sidewalls, scoop, throat and a strung pocket (`stick.py`), placed rigidly on the stick frame.

Bones are posed from the same joints the procedural figure computes (`scene3d.ts` `figure()` / `skin()`),
so the sim, IK and animation code don't change. Number panels carry UVs into the jersey-number atlas and
are painted as a decal by the shader (u >= 2).

## The app icon

```sh
bl/bin/python tools/blender/icon.py -- /tmp/icon.png 1024 64        # Cycles, about a minute and a half on four cores
python3 tools/blender/icon_pack.py /tmp/icon.png public store       # needs Pillow and numpy
```

`icon.py` poses the game's own face sculpt (`face.py`) and stick (`stick.py`) in a finer helmet; `icon_pack.py` cuts it out
over the burst and writes every size, pulled back for Android's round mask.
