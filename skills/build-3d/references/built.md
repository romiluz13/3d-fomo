# What we built ourselves

Built on 2026-12-24 on an Apple M3 Pro. The folders named here are in https://github.com/romiluz13/3d-fomo, with prompts, code and results. Download sizes are compressed.

## One takeaway box, three ways

| | Modelled, light baked | Only code | Film |
|---|---|---|---|
| Tools | Blender, Three.js, GSAP | React Three Fiber, Drei | Blender (EEVEE) |
| Download | 734 kB | 353 kB | 1,072 kB |
| Good at | exact shapes, soft light, plays the same every time | no 3D program; a new colour or size is one line; you can spin it | soft light, blur and steam on any phone |
| Bad at | a new shape means a new model | simpler shapes, stiffer movement | can't be touched; each change renders 210 frames again |
| Source | `combos/box-blender-three-gsap` | `combos/box-r3f-drei` | `combos/box-mp4` |

What decided it: a person has to touch it, take code. It has to look rich and stay the same, bake it. It only has to be seen, film it.

## One paper boat, two ways

| | Remotion, drawn in code | Blender, rendered in Cycles |
|---|---|---|
| Time | 4 minutes, own fixes included | 167 minutes, of which 47 rendering; includes a pause and waiting for other work on the same computer |
| Code | 361 lines | 1,031 lines |
| Look | flat, clean, a drawing | a paper model with depth and real shadows |
| Source | `combos/first-film` | `combos/second-film` |

A fresh agent made the first from one prompt. Another fresh agent made the second from one prompt, a reference picture and a still of the first film, and we asked for a few changes before its last round. After every round another agent scored the match with the reference: 6, 4, 6, 6, 6 out of 10. It never reached the 8 we asked for. The reference changed the look a great deal; rounds three to five did not raise the score. That is why this guide stops at two unless the person asks for more.

## The shop at 3dfomo.pages.dev

A Blender script models the whole place, Cycles bakes its light into one picture, Three.js shows it, and GSAP moves the camera with the scroll. Source: `site/`. The prompt is in `site/shop/recipe.json`.

What cost us the most:

- words covering the scene on short phones and phones on their side
- a card that flashed over the first screen for a quarter of a second
- a recording that failed while the old file made it look finished

## Not built by us

Godot, Unity, Unreal, HyperFrames, and every paid model or picture service. What this guide says about them comes from their own pages and from the recipes we opened.
