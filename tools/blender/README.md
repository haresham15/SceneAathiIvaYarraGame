# Character model build

Open `assets/models/inbaraj_rebuilt.blend`, `maya_rebuilt.blend` or
`easwaran_rebuilt.blend` in Blender 5.3 to edit a character. Each file contains a
skinned mesh, packed paint atlas, armature and ten actions. Use Material Preview
and the Action Editor to inspect the results. Save manual edits under a new name
before rebuilding. The builder replaces all three files.

## Rebuild

Run from the repository root with npm dependencies installed and Node on PATH.

```powershell
$blender = 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe'
& $blender -b --factory-startup --python-exit-code 1 -P tools/blender/build_characters.py
& $blender -b --factory-startup --python-exit-code 1 -P tools/blender/render_sprites.py -- --characters
node tools/pipeline/normalize_sprites.mjs --characters
npm run assets:qa
npx vitest run tests/character-models.test.ts
```

The build takes the rig and six original actions from
`assets/models/inbaraj_animated.blend`. It discards the old mesh, fits each
character's joints, generates four additional actions and adjusts grips.
Maya's ponytail uses the spare `breast.R` joint, reparented to the head.
Her run cycle adds two bounces per stride.

- `character_heads.py` sets facial profiles and hair paths. It samples the illustrated
  front views under `assets/concepts` for the face and shirt artwork.
- `character_bodies.py` defines the limb and clothing profiles, accessories,
  joint positions and skin weights. Measurements use thousandths of standing height.
- `character_mesh.py` lays out the 1024 px UV atlas and bakes contact shading.
  The face receives 512 × 256 px. The game shader reads `COLOR_0` as encoded
  Y-up outline normals. A generic glTF viewer may multiply them into the paint.
- `common_pipeline.py` exports Draco geometry and WebP paint to `public/models`.
  Raw exports go to `build/models` and unpacked paint goes to `work/textures`.
- The two sprite steps rebuild the three eight-frame combat strips and the
  97 × 220 rear fallback. They leave non-character strips and the manifest alone.

## Compare revisions

Before a rebuild, copy the three current GLBs into `work/qa/character-baseline`
and render the baseline. Run the last two commands after the rebuild.

```powershell
New-Item -ItemType Directory -Force work/qa/character-baseline
Copy-Item public/models/inbaraj.glb,public/models/maya.glb,public/models/easwaran.glb work/qa/character-baseline
& $blender -b --factory-startup --python-exit-code 1 -P tools/blender/review_characters.py -- baseline
& $blender -b --factory-startup --python-exit-code 1 -P tools/blender/review_characters.py -- final
node tools/blender/review_boards.mjs
```

See [character review](../../docs/character-review/mesh-qa.md) for the recorded results.
