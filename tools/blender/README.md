# Character model build

`build_characters.py` rebuilds `public/models/{inbaraj,maya,easwaran}.glb` from
the one rigged, animated source: `assets/models/inbaraj_animated.blend`.

All three characters share the 36-bone rig and its six clips. The script reshapes
each body (limb girth, shoulder span, hair volume, trouser legs), adds Maya's
ponytail, and recolours the shared atlas. The recolour keeps the source shading and
uses palettes taken from the photos in `assets/concepts/actors/`.

```sh
BLENDER="C:/Program Files/Blender Foundation/Blender 5.3/blender.exe"
for c in inbaraj maya easwaran; do
  "$BLENDER" -b assets/models/inbaraj_animated.blend \
    --python tools/blender/build_characters.py -- \
    --character $c --out build/models/$c.glb --preview-dir build/models
  npx gltf-transform optimize build/models/$c.glb public/models/$c.glb \
    --compress draco --texture-compress webp --texture-size 512 --simplify false
done
```

`--preview-dir` also writes each recoloured atlas as a PNG, so you can review it.
`tests/character-models.test.ts` checks the size budget, compression, rig and clip
names of the shipped GLBs.

Face landmarks, palettes and reshape factors are constants at the top of the script.
The face landmarks were measured from a front projection of the head texels.
