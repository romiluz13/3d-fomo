---
name: 3d-fomo
description: Offers two or three really different tool combos for a 3D website, scene or video, says what each one needs and costs, waits for a yes, then builds the chosen ones side by side. Use when someone wants something 3D, saw a 3D post and asks how it was made, or asks which 3D stack to use.
---

# 3D-FOMO

You are taking an order at a takeaway: the person describes a dish, you offer combos, they choose, you cook.

## 1. Take the order

Read the request and the project. Settle these from what is already there, and ask only about what you can't settle. Put the questions in the same message as the combos, so the person answers once:

- **Result:** a live scene, a page with a scene in it, a game, or a video file.
- **Where it runs:** phones too, or desktop only. Inside an existing app (check its framework) or alone.
- **Look:** the one thing people should remember.

If they show a post or a site and ask how it was made, say what the author named and link to where they named it. You usually can't open a link to X: ask the person to paste the post and the author's replies, and work from those words, not from memory. If the author didn't share a recipe, say that; offer combos that could reach a similar result, and call them yours.

## 2. Offer two or three combos

Each combo must differ in how the picture is made, not only in the library. Three kitchens:

| Kitchen | Good at | Costs you |
|---|---|---|
| **Modelled, light baked:** Blender script, light baked in Cycles, GLB, Three.js, GSAP | rich light on weak phones, objects with character | Blender installed; changing the light means baking again; baked shadows turn with an object that spins, so move the camera instead |
| **Only code:** Three.js or React Three Fiber with Drei, geometry and light live | easy to change, reacts to data and touch, small | looks plain unless someone works on shape and light |
| **A film:** Blender, [Remotion](https://www.remotion.dev), [HyperFrames](https://github.com/heygen-com/hyperframes) or your own frame renderer, then ffmpeg | plays anywhere, any look; frames can also follow the scroll | can't be turned or touched; every change is a new render |

For each: one line on how it will look for this order, tools with install state on this computer (check, don't guess, and say so if the person will build on another one), paid services with their price source, and what it is bad at. When a service makes the model, picture, voice or music, open its terms and say what they let the person do with results from its free plan: several bar commercial use or want credit. Free parts that allow paid work: Poly Haven and ambientCG (textures, skies), Kenney and Quaternius (models), Kenney (sounds), Incompetech (music, with credit), Kokoro (a voice model you run yourself), Stable Fast 3D (a picture becomes a model; register with Stability first for paid work). Read the licence page before you use one. Then say which one you would choose and why.

**Stop here and wait for their choice.** Install nothing and spend nothing before a yes to that exact thing.

## 3. Cook

One folder per combo. In every folder:

- Before you write code, read the current official docs of each library at the version you install. What you remember is often a version behind. three.js keeps a page for agents: https://threejs.org/docs/llms.txt
- For a page that must open on any phone, use the renderer three.js calls the default, WebGLRenderer. Take WebGPURenderer when the order needs what only it can do.
- Start with a small preview, look at the picture yourself, fix shape and composition, then add light, then motion.
- Avoid the slop signs: plain cubes on a plane, default gray, everything floating and spinning, purple gradient, bloom to hide weak light.
- Work towards a picture. Ask for one whose light or depth the person loves. Put your still next to it, name the three things that most give yours away, fix those, compare again. After each round let a fresh agent that sees only the two pictures score the match out of 10. Stop at 8 or after five rounds, and report the score you got.
- Bevel edges, vary sizes, let things touch the ground, use one warm and one cool light, limit the palette to six named colours.
- Page: pause when hidden or off screen, honour reduced motion, keyboard access, a still picture when WebGL fails.
- Film: H.264, yuv420p, index at the front. Before you call it done, pull a frame from every second with ffmpeg and look at them all: blank, frozen and clipped stretches hide in the middle. If it has sound and you can only measure it, say that nobody has listened yet and ask the person to.

## 4. Serve

Open them side by side. Next to each finished 3D picture put the same view in plain clay and in wireframe: people doubt pictures like these, and that is the proof they ask for. Give measured download size, what you tested and on which machine, and what you did not test. Frame rate counts only from a hardware renderer, so name it. Let the person pick, then delete nothing they didn't ask you to delete.
