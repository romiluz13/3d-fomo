---
name: build-3d
description: Chooses how to build something in 3D and proves the result. Offers two or three really different ways with cost, licence and weak point, waits for a yes, builds the chosen one and checks it by eye. Use for a 3D website or scene, a 3D game, a film or animation made with code or Blender, a 3D model or product view, or when someone shows a 3D post and asks how it was made or which 3D tools to use.
---

# Build in 3D

This guide helps you choose a way, avoid the known traps and prove the result. The person's own instructions and your safety rules come before anything here.

**Always:** install nothing and spend nothing without a yes to that exact thing. If nobody can answer, use what is installed and the free packages the task needs inside its own folder, write down each choice and its reason, and go on.

Files to open when a step names them:

- `references/recipes-website.md`, `references/recipes-game.md`, `references/recipes-film.md`, `references/recipes-other.md`: posts whose recipe we opened, with tools and what they took
- `references/tools-free.md`, `references/tools-paid.md`: tools with cost, needs and source
- `references/parts.md`: free models, textures, sounds and voices, with their licences
- `references/built.md`: what we built ourselves, with sizes, times and scores
- `references/traps.md`: mistakes to avoid, for each way

## 1. Decide whether there is a choice

- The person already chose the tools, or you are changing 3D work that exists: go to step 3, and keep their tools and their look.
- They show a post or a site and ask how it was made: say what the author named, and link to where. You usually can't open X, so ask the person to paste the post and the author's replies. If the author shared no recipe, say so, and call the ways you offer your own; if there is also a live page that draws with WebGL or WebGPU, offer to measure it with `npx unshade look ADDRESS`. Put the address in single quotes, with any `'` in it written as `%27` and any curly quote percent-encoded too (PowerShell reads those as quotes). It needs Node 22.12+ and Google Chrome. Ask before the download, and call what it reports measurements, not the author’s recipe.
- Otherwise settle four things from the request and the project: the result (page, game, film, single object), where it must run, what it has to connect to, and the one thing people should remember. If there is a picture whose light they love, ask for it. Ask only what you can't settle, in the same message as step 2.

## 2. Offer two or three ways

They must differ in how the picture is made, not only in the library:

| Way | Good at | Weak point |
|---|---|---|
| **Modelled, light baked:** Blender script, light baked in Cycles, GLB, Three.js | rich light on weak phones, objects with character | needs Blender; new light means a new bake; baked shadows turn with an object that spins, so move the camera |
| **Only code:** Three.js, or React Three Fiber with Drei | easy to change, reacts to touch and data, small | looks plain unless you work on shape and light |
| **A film:** Blender, Remotion or HyperFrames, then ffmpeg | any look, plays anywhere | can't be turned or touched; every change is a new render |
| **A game engine:** Godot, Unity, Unreal | large games, physics, an editor to keep working in | a big install, and a heavy first load on the web |

Open the recipes file for this kind of result and name one or two that come close, with their links. For each way give:

- one line on how it will look for this request
- its tools, and which are installed here: check, don't guess
- what it costs and what its licence bars, from the tools files. Open the source again before the person pays
- its weak point, and whether we built with it (`references/built.md`) or not

Say which one you would take and why. **Then stop and wait for their answer.** If nobody can answer, take the one you recommend.

## 3. Build

1. Read `references/traps.md` for the chosen way.
2. Read the current official documentation at the version you install.
3. Write down the look before any code: up to six named colours, where the light comes from, what is near, middle and far, and what moves.
4. Shape first: a small preview, looked at. Then light. Then material. Then motion. Look at a picture after each and fix what is wrong before going on.
5. Spend the effort where the eye lands: silhouette, bevelled edges, varied sizes, things that touch the ground and cast contact shadows, one warm and one cool light, surfaces with some wear.

Signs that give a scene away as unfinished: bare boxes and spheres, default grey, one flat light, everything floating or spinning, bloom over weak light, purple gradients, stretched texture on big surfaces, empty ground up to the horizon, a first screen too dark to show the thing itself.

## 4. Prove

Do this on the finished thing, not on an earlier version.

1. **Compare.** Put your still next to the reference, or next to the look you wrote down. Name the three things that most give yours away, fix them, compare again. Two rounds; more only if the person asks. If you can start a fresh agent, let it score the match from the two pictures alone.
2. **Motion.** A still hides what moves. Look at several neighbouring frames of each movement. For a film also look at one frame of every second.
3. **Pages and games.** Open them on a wide screen, a phone of 375 x 553 and a phone on its side. Check: no errors, nothing covers the words, works by touch and by keyboard, shows touch controls only where there is touch, stops when hidden, moves less when the person asked for less motion, shows a still picture or a clear message when WebGL fails.
4. **Weight.** Measure the download. State a frame rate only from a real graphics card, and name it.
5. **Licences.** List every font, model, texture, sound and voice, with its licence.

Then report: where it is, how to open it, what you checked and on what, what it weighs or how long it took, and **what you did not test**.
