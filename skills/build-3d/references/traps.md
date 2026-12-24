# Traps, for each way

Checked on 2026-12-25 with three.js 0.188.0, React Three Fiber 9.8.2, Blender 5.3.1 and GSAP 3.15.1. "Ours" means we met it in our own builds; the rest names its source. At another version, trust the official page over this file.

## Three.js

Read first: https://threejs.org/docs/llms.txt, which three.js keeps for agents.

- Old script tags such as `r128/three.min.js` come from memory. Use an import map or a bundler, with `three` and `three/addons/` ([source](https://threejs.org/docs/llms.txt)).
- For a page that must open on any phone, take `WebGLRenderer`, the default. Take `WebGPURenderer` when you need its node materials or compute ([source](https://threejs.org/docs/llms.txt)).
- Limit the pixel ratio (we use at most 2) and stop drawing when the canvas is off screen or the tab is hidden. (Ours)
- Handle `webglcontextlost` as well as a failed start: show the still picture. (Ours)
- A headless browser often draws without a graphics card. Its pictures are fine, its frame rate says nothing. (Ours)

## React Three Fiber

Read first: https://r3f.docs.pmnd.rs/advanced/pitfalls

- Move things by changing the ref inside `useFrame`, with `delta`. Setting React state in a loop or on pointer move sends every frame through React ([source](https://r3f.docs.pmnd.rs/advanced/pitfalls)).
- Don't mount and unmount parts of a scene to show and hide them: buffers and materials are made again ([source](https://r3f.docs.pmnd.rs/advanced/pitfalls)).
- `Environment` presets fetch a file from another server. For a page that must work alone, build the light from `Lightformer`s. (Ours)

## Blender by script

Read first: https://docs.blender.org/api/current/

- Run `blender -b --factory-startup --python-exit-code 1 --python build.py`. Without the exit code a script that failed looks finished ([source](https://docs.blender.org/manual/en/latest/advanced/command_line/arguments.html)).
- Render a small, low-sample still first. Most mistakes in shape and composition show at 480 pixels. (Ours)
- Render a film in short pieces that can be resumed, and join them with ffmpeg. (Ours)
- Through a connector such as MCP for Blender, a running command can't be cancelled, and Blender answers nothing else meanwhile. Split long work into small calls, or run your script with `blender -b` ([its maker](https://github.com/ahujasid/mcp-for-blender/issues/430)). If it is silent after an update of Blender, install its add-on again ([its maker](https://github.com/ahujasid/mcp-for-blender/issues/431)).

## Baked light in Three.js

Read first: https://docs.blender.org/manual/en/latest/render/cycles/baking.html and https://threejs.org/docs/pages/MeshStandardMaterial.html.md

- Leave the lights out of the GLB, and don't add live lights to a baked scene: it is then lit twice. (Ours)
- The baked picture goes in `lightMap`, with `flipY = false`, the colour space it was saved in, and `channel` set to the UV layer you baked to. Expect to raise `lightMapIntensity` by eye. (Ours)
- An environment map also adds soft light. Keep it for gloss, or the bake turns milky. (Ours)
- Moving parts stay separate, named objects. gltfpack drops names unless you pass `-kn` for nodes and `-km` for materials. (Ours)

## Pages that move with the scroll

Read first: https://gsap.com/docs/v3/Plugins/ScrollTrigger/

- Add motion only inside `@media (prefers-reduced-motion: no-preference)`. When we added it everywhere and switched it off for some, a stronger CSS rule switched it back on. (Ours)
- Words over the scene: test phones on their side and a page zoomed to 400%, not only tall phones. (Ours)
- The first picture people see while the scene loads must match the first frame of the scene. (Ours)

## Films made with code

Read first: https://www.remotion.dev/docs/three, or https://github.com/heygen-com/hyperframes

- **Remotion:** every movement comes from `useCurrentFrame()`. Several tabs render at once, so anything with its own clock flickers ([source](https://www.remotion.dev/docs/flickering)). In a Three.js scene, that means no `useFrame` for movement ([source](https://www.remotion.dev/docs/three)). Companies of more than three people need a paid licence ([source](https://www.remotion.dev/docs/license/pricing)).
- **HyperFrames:** its own skill sends its makers a usage note, linked to the account if signed in, unless the person says no. Ask the person first ([source](https://github.com/heygen-com/hyperframes/blob/main/skills/hyperframes/SKILL.md)).
- When time is short, render the whole film once early, small and rough, so a complete one exists. In our test one film missed its last fix and the other had to guess 56 of its 192 frames, both for lack of time. (Ours)
- Water shows the light under its source. In one of our test films the reflection stood beside the sun, and two of three judges saw it. (Ours)
- Encode H.264, `yuv420p`, with `+faststart`, or some phones and browsers show nothing until the end. (Ours)
- Write to a new file name and check the program's own exit code. A pipe can hide a failed render behind an old film. (Ours)
- You can measure sound but not hear it: say that nobody has listened yet. (Ours)

## Game engines

We have not built with one. Read first: https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html, https://docs.unity3d.com/Manual/webgl.html or https://dev.epicgames.com/documentation/unreal-engine/unreal-mcp-in-unreal-editor

- Godot 4 on the web: only the Compatibility renderer, and no C# projects. With thread support on, the server has to send special headers ([source](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html)).
- Unreal's own connector for agents is marked experimental ([source](https://dev.epicgames.com/documentation/unreal-engine/unreal-mcp-in-unreal-editor)).

## Models, pictures, voices and music from a service

- Some free plans bar paid work or ask for credit: `references/tools-paid.md` says which we read. Open the terms before you use a result, and tell the person which rule applies.
- Look at a generated model in wireframe and measure its file before it goes on a page. We have not tested these services.
