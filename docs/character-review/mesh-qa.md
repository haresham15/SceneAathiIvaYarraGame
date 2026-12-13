# Character art review

[In-game captures](in-game.webp) · [Portraits, comics and unlock art](illustrated-artwork.webp) · [Build instructions](../../tools/blender/README.md)

## Compressed assets

The first link in each row compares the illustration, original GLB, rebuilt GLB and wireframe. The pose sheet shows one frame from each of the ten actions.

| Character | Actions | Triangles | Size in KiB | Original KiB |
| --- | --- | ---: | ---: | ---: |
| [Inbaraj](inbaraj.webp) | [Poses](inbaraj-poses.webp) | 10,340 | 351.1 | 427.8 |
| [Maya](maya.webp) | [Poses](maya-poses.webp) | 10,292 | 356.2 | 398.2 |
| [Easwaran](easwaran.webp) | [Poses](easwaran-poses.webp) | 9,784 | 353.9 | 403.9 |

The shipped files use a single WebP atlas per character, Draco geometry and `COLOR_0` outline normals. All 36 joint names remain. Limb pivots follow each character's measurements. Maya's spare right chest joint drives her ponytail. The hand tracks use a single hinge per hand, so fingers curl together.

## Reference alignment

Each cell shows the illustrated height and the rebuilt height above the soles, as percentages of total height. The illustration measurements are approximate. The shoulder, knee and ankle values come from rest joints in the imported GLB. Eye line and waist use the authored facial and garment landmarks divided by exported height.

| Character | Eye line | Shoulder | Waist | Knee | Ankle |
| --- | ---: | ---: | ---: | ---: | ---: |
| Inbaraj | 85 / 84.0 | 71 / 69.1 | 44 / 45.0 | 24 / 24.7 | 7 / 7.0 |
| Maya | 89 / 88.8 | 77 / 75.3 | 60 / 60.3 | 27 / 27.9 | 9 / 8.9 |
| Easwaran | 89 / 89.3 | 76 / 75.1 | 49 / 49.2 | 26 / 26.2 | 6 / 6.9 |

All five sampled heights fall within three percentage points of the reference. The three-quarter views compare the two models. The refined sheets supply front, back and side views only.

## Review notes

- Blender 5.3 imported the compressed GLBs for mesh checks and rendered four angles with and without wireframes. The review bypasses vertex tint in the imported material because the game uses the color attribute for outlines. The rest meshes sit on the ground. The default animated pose sampled by the asset gate places the lowest point about 7–10 mm below it.
- Game-profile checks found no errors or zero-area UV faces. The rest-pose check reports two hidden back-to-back triangle pairs on Inbaraj. These remain to keep closed surfaces intact. No visible flicker appeared in the reviewed poses. Maya and Easwaran had no rest-pose warnings.
- Tested the locker, character switch, rear rotation, both playable runners, Easwaran in the clash, and bonus stage in Chrome with Playwright and the DevTools Protocol. The browser test set local game state for unlocked Maya and phase entry. It did not exercise progression from a fresh save. It sampled normal chase frames outside the existing damage blink.
- A four-second chase sample averaged 59 requestAnimationFrame callbacks per second in both the 1280 × 840 desktop and 390 × 844 phone viewport. Chrome logged a compute-pressure permissions warning. All three models returned HTTP 200 in both runs. These are desktop browser measurements. Sustained 60 FPS on a physical phone remains unverified.
- Automated gates passed for asset QA, all nine character-model tests, TypeScript, production build and the full 66-test suite. Vite flagged bundles over 500 kB. The asset byte limits were unchanged.
