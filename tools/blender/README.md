# Player models

The players are built procedurally in Blender (no hand-made or third-party assets) and packed into
`public/models/player.bin`, which the game fetches at start-up. Until it arrives (or if it fails to load)
the renderer falls back to the old tube-and-ball figure.

```sh
python3 -m venv bl && bl/bin/pip install bpy          # Blender as a Python module
bl/bin/python tools/blender/build_player.py -- /tmp/player   # writes /tmp/player.json (+ .blend)
python3 tools/blender/pack.py /tmp/player.json public/models/player.bin
bl/bin/python tools/blender/preview.py -- /tmp/player.json sk_hi+helm+shoes_sk /tmp/prev   # Cycles previews
```

What's in the file:

- `sk_hi` / `sk_lo`, `gk_hi` / `gk_lo`: one seamless body each (Skin modifier over a joint graph, then
  Subdivision), cut with exact planes so kit seams are crisp, painted with colour zones (skin, jersey,
  trim, shorts, socks, gloves, number panels) and weighted to 13 bones.
- `helm`: shell, visor, stripe, chin cup, ear bolts and a wire cage, rigid on the head bone.
- `shoes_sk` / `shoes_gk`: lofted sneakers with a sole band, side stripe and heel tab, rigid on the foot bones.
- `fanA` / `fanB` / `fanC`: crowd fans standing, arms up and clapping (`crowd.py`), baked into the stands at arena build.
- `stick`: head with sidewalls, scoop, throat and a strung pocket (`stick.py`), placed rigidly on the stick frame.

Bones are posed from the same joints the procedural figure computes (`scene3d.ts` `figure()` / `skin()`),
so the sim, IK and animation code don't change. Number panels carry UVs into the jersey-number atlas and
are painted as a decal by the shader (u >= 2).
